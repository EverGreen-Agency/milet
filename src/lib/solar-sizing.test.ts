import { describe, expect, it, vi } from "vitest";
import {
  estimateOwnSolarFromSatellite,
  fetchPvgisYield,
  resolveSolarCoordinates
} from "./solar-sizing";

describe("Solar Sizing & Satellite PVGIS Helper", () => {
  it("resolves coordinates via BrasilAPI CEP first, then Nominatim, then regional fallback", async () => {
    const brasilApiFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        city: "Belo Horizonte",
        state: "MG",
        location: { coordinates: { latitude: "-19.92", longitude: "-43.94" } }
      })
    });
    const res1 = await resolveSolarCoordinates({ postalCode: "30140-071" }, brasilApiFetch as unknown as typeof fetch);
    expect(res1.geocodeSource).toBe("brasilapi");
    expect(res1.lat).toBeCloseTo(-19.92);

    const mixedFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ city: "Campinas", state: "SP" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [{ lat: "-22.9", lon: "-47.06" }] });
    const res2 = await resolveSolarCoordinates({ postalCode: "13010000" }, mixedFetch as unknown as typeof fetch);
    expect(res2.geocodeSource).toBe("nominatim");
    expect(res2.city).toBe("Campinas");

    const cepThrowFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("cep down"))
      .mockResolvedValueOnce({ ok: true, json: async () => [] });
    const res3 = await resolveSolarCoordinates(
      { postalCode: "20010000", city: "Rio de Janeiro", distributor: "Light" },
      cepThrowFetch as unknown as typeof fetch
    );
    expect(res3.geocodeSource).toBe("regional_fallback");
    expect(res3.state).toBe("RJ");

    // BrasilAPI ok=false, empty city/state in ok JSON, and Nominatim ok without state + ok=false
    const cepNotOkFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, json: async () => [{ lat: "-22.90", lon: "-47.06" }] });
    const resCepFalse = await resolveSolarCoordinates(
      { postalCode: "13010000", city: "Campinas" },
      cepNotOkFetch as unknown as typeof fetch
    );
    expect(resCepFalse.geocodeSource).toBe("nominatim");
    expect(resCepFalse.state).toBeUndefined();

    const cepEmptyNomFail = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: false });
    const resNomFalse = await resolveSolarCoordinates(
      { postalCode: "30140071", city: "Belo Horizonte" },
      cepEmptyNomFail as unknown as typeof fetch
    );
    expect(resNomFalse.geocodeSource).toBe("regional_fallback");

    const nomThrowFetch = vi.fn().mockRejectedValue(new Error("nom down"));
    const res4 = await resolveSolarCoordinates(
      { city: "Curitiba", distributor: "Copel" },
      nomThrowFetch as unknown as typeof fetch
    );
    expect(res4.geocodeSource).toBe("regional_fallback");
    expect(res4.state).toBe("PR");

    const emptyRowsFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [{}] });
    expect((await resolveSolarCoordinates({ city: "Floripa", distributor: "Celesc" }, emptyRowsFetch as unknown as typeof fetch)).state).toBe("SC");
    expect((await resolveSolarCoordinates({ distributor: "Coelba" })).state).toBe("BA");
    expect((await resolveSolarCoordinates({ distributor: "Neoenergia PE" })).state).toBe("PE");
    expect((await resolveSolarCoordinates({ distributor: "CPFL Paulista" })).state).toBe("SP");
    expect((await resolveSolarCoordinates({ state: "BA" })).state).toBe("BA");
    expect((await resolveSolarCoordinates({})).state).toBe("MG");
  });

  it("queries PVGIS satellite yield and falls back cleanly on failures", async () => {
    const pvgisFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        inputs: { mounting_system: { fixed: { slope: { value: 22 } } } },
        outputs: { totals: { fixed: { E_y: 1620 } } }
      })
    });
    const y1 = await fetchPvgisYield(-19.9, -43.9, pvgisFetch as unknown as typeof fetch);
    expect(y1.source).toBe("pvgis_satellite");
    expect(y1.annualKwhPerKwp).toBe(1620);
    expect(y1.optimalTiltDeg).toBe(22);

    const noTiltFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ outputs: { totals: { fixed: { E_y: 1500 } } } })
    });
    const y2 = await fetchPvgisYield(-19.9, -43.9, noTiltFetch as unknown as typeof fetch);
    expect(y2.optimalTiltDeg).toBe(20);

    const badFetch = vi.fn().mockResolvedValue({ ok: false });
    const y3 = await fetchPvgisYield(-19.9, -43.9, badFetch as unknown as typeof fetch);
    expect(y3.source).toBe("irradiance_fallback");

    const errFetch = vi.fn().mockRejectedValue(new Error("timeout"));
    const y4 = await fetchPvgisYield(-19.9, -43.9, errFetch as unknown as typeof fetch);
    expect(y4.source).toBe("irradiance_fallback");

    const zeroYieldFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ outputs: { totals: { fixed: { E_y: 0 } } } })
    });
    const y5 = await fetchPvgisYield(-19.9, -43.9, zeroYieldFetch as unknown as typeof fetch);
    expect(y5.source).toBe("irradiance_fallback");
  });

  it("sizes full solar system from consumption and irradiance", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          city: "São Paulo",
          state: "SP",
          location: { coordinates: { latitude: "-23.55", longitude: "-46.63" } }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          inputs: { mounting_system: { fixed: { slope: { value: 24 } } } },
          outputs: { totals: { fixed: { E_y: 1440 } } }
        })
      });

    const sizing = await estimateOwnSolarFromSatellite(
      { consumptionKwh: 1440, postalCode: "01310100" },
      mockFetch as unknown as typeof fetch
    );
    expect(sizing.recommendedKwp).toBe(12);
    expect(sizing.estimatedMonthlyGenKwh).toBe(1440);
    expect(sizing.estimatedRoofAreaM2).toBe(62);
    expect(sizing.irradiance.source).toBe("pvgis_satellite");
  });
});
