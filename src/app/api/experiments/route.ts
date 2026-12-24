import { NextResponse } from "next/server";
import {
  summarizePmeExperiment,
  validateTelemetryEvent,
  type PmeVariant,
  type TelemetryEvent,
  type TelemetryEventName
} from "@/domain/experiments";
import { getExperimentEvents, recordExperimentEvent } from "@/lib/experiment-event-store";
import { runPostgresQuery } from "@/lib/postgres";

function sanitizeMetadata(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      out[key.slice(0, 48)] = typeof value === "string" ? value.slice(0, 120) : value;
    }
  }
  return out;
}

export async function GET() {
  if (process.env.DATABASE_URL) {
    try {
      const result = await runPostgresQuery<{
        event_name: TelemetryEventName;
        visitor_id: string;
        variant: PmeVariant | null;
        occurred_at: Date;
        first_source: string | null;
      }>(
        "SELECT event_name, visitor_id, variant, occurred_at, metadata_json->>'first_source' AS first_source FROM funnel_events ORDER BY occurred_at DESC LIMIT 2000"
      );

      if (result) {
        const events: TelemetryEvent[] = result.rows.map((row) => ({
          event: row.event_name,
          visitorId: row.visitor_id,
          variant: row.variant ?? undefined,
          occurredAt: new Date(row.occurred_at).toISOString()
        }));

        const funnelCounts: Record<string, number> = {};
        for (const ev of events) {
          funnelCounts[ev.event] = (funnelCounts[ev.event] ?? 0) + 1;
        }

        // Mesmo funil, separado pela origem da primeira visita (campanha ou rede social).
        const funnelBySource: Record<string, Record<string, number>> = {};
        for (const row of result.rows) {
          const source = row.first_source || "sem-origem";
          const counts = (funnelBySource[source] ??= {});
          counts[row.event_name] = (counts[row.event_name] ?? 0) + 1;
        }

        return NextResponse.json({
          storage: "postgres",
          message: "Eventos persistidos no PostgreSQL (janela dos últimos 2.000 eventos).",
          pme: summarizePmeExperiment(events),
          funnelCounts,
          funnelBySource,
          totalEvents: events.length
        });
      }
    } catch (err) {
      console.error("[experiments] PostgreSQL read failed, falling back to memory:", err);
    }
  }

  const events = getExperimentEvents();
  return NextResponse.json({
    storage: "memory_per_instance",
    message: "Métricas ainda estão em coleta. Nenhum resultado de experimento foi declarado.",
    pme: summarizePmeExperiment(events),
    totalEvents: events.length
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const candidate = {
      event: body?.event,
      visitorId: body?.visitorId,
      variant: body?.variant,
      metadata: sanitizeMetadata(body?.metadata),
      occurredAt: new Date().toISOString()
    } satisfies Partial<TelemetryEvent>;
    const errors = validateTelemetryEvent(candidate);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json({ message: "Evento de validação inválido.", errors }, { status: 400 });
    }

    if (process.env.DATABASE_URL) {
      try {
        await runPostgresQuery(
          "INSERT INTO funnel_events (event_name, visitor_id, variant, metadata_json, occurred_at) VALUES ($1, $2, $3, $4::jsonb, $5)",
          [
            candidate.event,
            candidate.visitorId,
            candidate.variant ?? null,
            JSON.stringify(candidate.metadata),
            candidate.occurredAt
          ]
        );
        return NextResponse.json({ status: "recorded", storage: "postgres" }, { status: 201 });
      } catch (err) {
        console.error("[experiments] PostgreSQL insert failed:", err);
      }
    }

    recordExperimentEvent(candidate as TelemetryEvent);
    return NextResponse.json({ status: "recorded", storage: "memory_per_instance" }, { status: 201 });
  } catch {
    return NextResponse.json({ message: "Não foi possível registrar o evento de validação." }, { status: 400 });
  }
}
