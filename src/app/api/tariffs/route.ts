import { NextResponse } from "next/server";
import { lookupAneelTariffs } from "@/lib/aneel-tariffs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const distributor = (searchParams.get("distributor") ?? "").trim();
  const voltageGroup = (searchParams.get("voltageGroup") ?? "A4").trim();

  if (!distributor) {
    return NextResponse.json(
      { message: "Informe o parâmetro distributor (ex: Cemig, Enel SP, CPFL Paulista)." },
      { status: 400 }
    );
  }

  const result = await lookupAneelTariffs({ distributor, voltageGroup });
  return NextResponse.json(result, { status: 200 });
}
