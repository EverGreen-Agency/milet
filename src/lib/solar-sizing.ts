export interface SolarGeocodeResult {
  lat: number;
  lon: number;
  city?: string;
  state?: string;
  geocodeSource: "brasilapi" | "nominatim" | "regional_fallback";
}

export interface PvgisYieldResult {
  source: "pvgis_satellite" | "irradiance_fallback";
  annualKwhPerKwp: number;
  monthlyKwhPerKwp: number;
  dailyYieldKwhPerKwp: number;
  optimalTiltDeg: number;
}

export interface SolarSystemSizing {
  geocode: SolarGeocodeResult;
  irradiance: PvgisYieldResult;
  consumptionKwh: number;
  recommendedKwp: number;
  estimatedMonthlyGenKwh: number;
  estimatedRoofAreaM2: number;
  estimatedCapexBrl: number;
}

const DEFAULT_COORDS: Record<string, { lat: number; lon: number; city: string; state: string }> = {
  MG: { lat: -19.9167, lon: -43.9345, city: "Belo Horizonte", state: "MG" },
  SP: { lat: -23.5505, lon: -46.6333, city: "São Paulo", state: "SP" },
  RJ: { lat: -22.9068, lon: -43.1729, city: "Rio de Janeiro", state: "RJ" },
  PR: { lat: -25.4284, lon: -49.2733, city: "Curitiba", state: "PR" },
  SC: { lat: -27.5954, lon: -48.548, city: "Florianópolis", state: "SC" },
  BA: { lat: -12.9714, lon: -38.5014, city: "Salvador", state: "BA" },
  PE: { lat: -8.0476, lon: -34.877, city: "Recife", state: "PE" }
};

function inferStateFromDistributor(distributor?: string): string {
  const norm = String(distributor ?? "").toLowerCase();
  if (norm.includes("light")) return "RJ";
  if (norm.includes("copel")) return "PR";
  if (norm.includes("celesc")) return "SC";
  if (norm.includes("coelba")) return "BA";
  if (norm.includes("pernambuco") || norm.includes("neoenergia pe")) return "PE";
  if (norm.includes("cpfl") || norm.includes("enel sp") || norm.includes("eletropaulo") || norm.includes("edp sp") || norm.includes("elektro")) {
    return "SP";
  }
  return "MG";
}

export async function resolveSolarCoordinates(
  params: { postalCode?: string; city?: string; state?: string; distributor?: string },
  httpFetch: typeof fetch = fetch
): Promise<SolarGeocodeResult> {
  const cepDigits = String(params.postalCode ?? "").replace(/\D/g, "");
  let city = String(params.city ?? "").trim();
  let state = String(params.state ?? "").trim().toUpperCase();

  if (cepDigits.length === 8) {
    try {
      const cepRes = await httpFetch(`https://brasilapi.com.br/api/cep/v2/${cepDigits}`);
      if (cepRes.ok) {
        const cepJson = (await cepRes.json()) as {
          city?: string;
          state?: string;
          location?: { coordinates?: { latitude?: string; longitude?: string } };
        };
        if (cepJson.city) city = cepJson.city;
        if (cepJson.state) state = cepJson.state.toUpperCase();
        const lat = Number(cepJson.location?.coordinates?.latitude);
        const lon = Number(cepJson.location?.coordinates?.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon) && lat !== 0 && lon !== 0) {
          return { lat, lon, city, state, geocodeSource: "brasilapi" };
        }
      }
    } catch {
      // Fall through to Nominatim or regional centroid
    }
  }

  if (city) {
    const query = [city, state, "Brasil"].filter(Boolean).join(", ");
    try {
      const nomRes = await httpFetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=br&limit=1&q=${encodeURIComponent(query)}`,
        { headers: { "User-Agent": "MiletEnergia/1.0 (https://www.usemilet.com.br)" } }
      );
      if (nomRes.ok) {
        const rows = (await nomRes.json()) as Array<{ lat?: string; lon?: string }>;
        const first = rows[0];
        if (first) {
          const lat = Number(first.lat);
          const lon = Number(first.lon);
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            return { lat, lon, city, state: state || undefined, geocodeSource: "nominatim" };
          }
        }
      }
    } catch {
      // Fall through to regional centroid
    }
  }

  const uf = state && DEFAULT_COORDS[state] ? state : inferStateFromDistributor(params.distributor);
  const fallback = DEFAULT_COORDS[uf]!;
  return {
    lat: fallback.lat,
    lon: fallback.lon,
    city: city || fallback.city,
    state: state || fallback.state,
    geocodeSource: "regional_fallback"
  };
}

export async function fetchPvgisYield(
  lat: number,
  lon: number,
  httpFetch: typeof fetch = fetch
): Promise<PvgisYieldResult> {
  try {
    const url = `https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=${lat}&lon=${lon}&peakpower=1&loss=14&outputformat=json&optimalangles=1`;
    const res = await httpFetch(url);
    if (res.ok) {
      const json = (await res.json()) as {
        inputs?: { mounting_system?: { fixed?: { slope?: { value?: number } } } };
        outputs?: { totals?: { fixed?: { E_y?: number } } };
      };
      const annual = Number(json.outputs?.totals?.fixed?.E_y);
      const tilt = Number(json.inputs?.mounting_system?.fixed?.slope?.value);
      if (Number.isFinite(annual) && annual > 0) {
        return {
          source: "pvgis_satellite",
          annualKwhPerKwp: Math.round(annual),
          monthlyKwhPerKwp: Math.round((annual / 12) * 10) / 10,
          dailyYieldKwhPerKwp: Math.round((annual / 365) * 100) / 100,
          optimalTiltDeg: Number.isFinite(tilt) && tilt > 0 ? Math.round(tilt) : 20
        };
      }
    }
  } catch {
    // Fall through to deterministic irradiance fallback
  }

  return {
    source: "irradiance_fallback",
    annualKwhPerKwp: 1510,
    monthlyKwhPerKwp: 125.8,
    dailyYieldKwhPerKwp: 4.14,
    optimalTiltDeg: 20
  };
}

export async function estimateOwnSolarFromSatellite(
  params: {
    consumptionKwh: number;
    postalCode?: string;
    city?: string;
    state?: string;
    distributor?: string;
  },
  httpFetch: typeof fetch = fetch
): Promise<SolarSystemSizing> {
  const safeKwh = Math.max(100, params.consumptionKwh);
  const geocode = await resolveSolarCoordinates(params, httpFetch);
  const irradiance = await fetchPvgisYield(geocode.lat, geocode.lon, httpFetch);
  const recommendedKwp = Math.round((safeKwh / irradiance.monthlyKwhPerKwp) * 10) / 10;

  return {
    geocode,
    irradiance,
    consumptionKwh: safeKwh,
    recommendedKwp,
    estimatedMonthlyGenKwh: Math.round(recommendedKwp * irradiance.monthlyKwhPerKwp),
    estimatedRoofAreaM2: Math.round(recommendedKwp * 5.2),
    estimatedCapexBrl: Math.round(recommendedKwp * 3150)
  };
}
