import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as postgresLib from "@/lib/postgres";
import * as mailerLib from "@/lib/resend-mailer";
import * as solarLib from "@/lib/solar-sizing";
import { GET as solarGet } from "./solar/route";
import { POST as partnersPost } from "./partners/route";

describe("Solar Sizing & Public Partner Onboarding Routes", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("validates and executes GET /api/solar", async () => {
    const bad = await solarGet(new Request("http://localhost/api/solar?consumptionKwh=0"));
    expect(bad.status).toBe(400);

    const spy = vi.spyOn(solarLib, "estimateOwnSolarFromSatellite").mockResolvedValue({
      geocode: { lat: -19.9, lon: -43.9, city: "BH", state: "MG", geocodeSource: "regional_fallback" },
      irradiance: {
        source: "pvgis_satellite",
        annualKwhPerKwp: 1620,
        monthlyKwhPerKwp: 135,
        dailyYieldKwhPerKwp: 4.44,
        optimalTiltDeg: 20
      },
      consumptionKwh: 1350,
      recommendedKwp: 10,
      estimatedMonthlyGenKwh: 1350,
      estimatedRoofAreaM2: 52,
      estimatedCapexBrl: 31500
    });

    const ok = await solarGet(
      new Request("http://localhost/api/solar?consumptionKwh=1350&postalCode=30140071&city=BH&state=MG&distributor=Cemig")
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).recommendedKwp).toBe(10);

    const okMin = await solarGet(new Request("http://localhost/api/solar?consumptionKwh=1350"));
    expect(okMin.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("handles POST /api/partners validations, duplicates, COMERCIALIZADORA, USINA and DB failures", async () => {
    expect(
      (
        await partnersPost(
          new Request("http://localhost/api/partners", {
            method: "POST",
            body: "{}"
          })
        )
      ).status
    ).toBe(503);

    process.env.DATABASE_URL = "postgresql://local:5432/milet";

    const badJson = await partnersPost({
      json: vi.fn().mockRejectedValue(new Error("bad"))
    } as unknown as Request);
    expect(badJson.status).toBe(400);

    const badFields = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "ADMIN" })
      })
    );
    expect(badFields.status).toBe(400);

    const querySpy = vi.spyOn(postgresLib, "runPostgresQuery");
    vi.spyOn(mailerLib, "sendPartnerApplicationEmail").mockResolvedValue(true);

    // Duplicate email -> 409
    querySpy.mockResolvedValueOnce({ rows: [{ id: "usr-1" }], rowCount: 1 } as never);
    const dup = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Alvorada Energia",
          contactName: "Marina",
          email: "marina@alvorada.com.br",
          role: "COMERCIALIZADORA"
        })
      })
    );
    expect(dup.status).toBe(409);

    // COMERCIALIZADORA success -> 201
    querySpy
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never)
      .mockResolvedValue({ rows: [], rowCount: 1 } as never);
    const comOk = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Alvorada Energia",
          contactName: "Marina",
          email: "marina@alvorada.com.br",
          role: "COMERCIALIZADORA"
        })
      })
    );
    expect(comOk.status).toBe(201);

    // USINA success with asset insertion & inferred capacity
    querySpy
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ rows: [], rowCount: 1 } as never);
    const usinaOk = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Consórcio Solar Cerrado",
          documentNumber: "12345678000190",
          contactName: "Roberto",
          email: "roberto@cerrado.com.br",
          distributor: "Cemig",
          availableKwhMonth: 50000,
          role: "USINA"
        })
      })
    );
    expect(usinaOk.status).toBe(201);

    // USINA with explicit capacityKw
    querySpy
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never)
      .mockResolvedValue({ rows: [], rowCount: 1 } as never);
    const usinaCapOk = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Solar Sul",
          contactName: "Clara",
          email: "clara@solarsul.com.br",
          distributor: "Copel",
          capacityKw: 300,
          availableKwhMonth: 38000,
          role: "USINA"
        })
      })
    );
    expect(usinaCapOk.status).toBe(201);

    // DB error -> 500
    querySpy.mockRejectedValueOnce(new Error("db fail"));
    const dbErr = await partnersPost(
      new Request("http://localhost/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Erro Solar",
          contactName: "Ana",
          email: "ana@erro.com.br",
          role: "COMERCIALIZADORA"
        })
      })
    );
    expect(dbErr.status).toBe(500);
  });
});
