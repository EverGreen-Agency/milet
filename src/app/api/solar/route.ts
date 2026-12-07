import { NextResponse } from "next/server";
import { estimateOwnSolarFromSatellite } from "@/lib/solar-sizing";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const consumptionKwh = Number(searchParams.get("consumptionKwh"));
  if (!Number.isFinite(consumptionKwh) || consumptionKwh <= 0) {
    return NextResponse.json(
      { message: "Informe consumptionKwh positivo para dimensionamento solar." },
      { status: 400 }
    );
  }

  const sizing = await estimateOwnSolarFromSatellite({
    consumptionKwh,
    postalCode: searchParams.get("postalCode") || undefined,
    city: searchParams.get("city") || undefined,
    state: searchParams.get("state") || undefined,
    distributor: searchParams.get("distributor") || undefined
  });

  return NextResponse.json(sizing, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" }
  });
}
