import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { describeAttribution, sanitizeAttribution } from "@/domain/attribution";
import { validateInvoice, type InvoiceInput } from "@/domain/energy-engine";
import { runPostgresQuery } from "@/lib/postgres";
import { dispatchIntakeEmails, escapeHtml } from "@/lib/resend-mailer";

export { escapeHtml };

const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const intakeAttempts = new Map<string, number[]>();

export function resetIntakeRateLimitForTest() {
  intakeAttempts.clear();
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const recent = (intakeAttempts.get(clientKey) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) return false;
  recent.push(now);
  intakeAttempts.set(clientKey, recent);
  return true;
}

function cleanText(value: unknown, maxLength: number): string {
  if (value === undefined || value === null) return "";
  return escapeHtml(String(value).trim().slice(0, maxLength));
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const realIntakeMode =
      process.env.INTAKE_ENABLED === "true" && process.env.DEMO_DATA_ONLY === "false";

    if (realIntakeMode) {
      const forwardedFor = request.headers.get("x-forwarded-for") || "unknown";
      const clientKey = forwardedFor.split(",")[0]!.trim();
      if (!checkRateLimit(clientKey)) {
        return NextResponse.json(
          { message: "Muitas tentativas. Tente novamente em alguns minutos." },
          { status: 429 }
        );
      }
      if (body.consentGranted !== true || body.optInContact !== true) {
        return NextResponse.json(
          { message: "Consentimento LGPD e autorização de contato são obrigatórios." },
          { status: 400 }
        );
      }
    } else if (body.consentGranted === false) {
      return NextResponse.json(
        { message: "Consentimento LGPD é obrigatório." },
        { status: 400 }
      );
    }

    // Faturas de exemplo servem só para conhecer o fluxo: nunca viram protocolo real.
    if (String(body.extractionSource ?? "").startsWith("fixture")) {
      return NextResponse.json(
        {
          code: "SAMPLE_INVOICE",
          message: "Esta é uma fatura de exemplo. Envie a sua conta de luz para receber o diagnóstico."
        },
        { status: 400 }
      );
    }

    const invoice: InvoiceInput = {
      consumptionKwh: Number(body.consumptionKwh || body.kwh),
      total: Number(body.total),
      period: cleanText(body.period, 16),
      distributor: body.distributor ? cleanText(body.distributor, 120) : undefined,
      contractedDemandKw: Number(body.contractedDemandKw || 0),
      voltageGroup: body.voltageGroup ? cleanText(body.voltageGroup, 16) : "A4",
      tariffFlag: body.tariffFlag ? cleanText(body.tariffFlag, 32) : undefined,
      tariffModality: body.tariffModality ? cleanText(body.tariffModality, 64) : undefined
    };

    const errors = validateInvoice(invoice);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json({ message: "Dados de fatura inválidos.", errors }, { status: 400 });
    }

    const uuid = crypto.randomUUID();
    const protocolId = `INT-${uuid}`;
    const leadName = cleanText(body.name, 160);
    const leadEmail = cleanText(body.email, 200).toLowerCase();
    const leadPhone = cleanText(body.phone, 40);
    const companyName = cleanText(body.companyName, 200);
    const documentNumber = cleanText(body.documentNumber, 32);
    const city = cleanText(body.city, 120);
    const state = cleanText(body.state, 8).toUpperCase();
    const profile = cleanText(body.profile || "company", 32);
    const fileKey = body.fileKey ? String(body.fileKey).slice(0, 300) : null;
    const selectedProposalId = body.selectedProposalId ? cleanText(body.selectedProposalId, 64) : undefined;
    const proposalSnapshot = body.selectedProposal && typeof body.selectedProposal === "object"
      ? body.selectedProposal
      : null;
    const attribution = sanitizeAttribution(body.attribution);

    let persisted = false;
    if (process.env.DATABASE_URL) {
      try {
        const dbRes = await runPostgresQuery(
          `INSERT INTO public_intakes (
            id, protocol_id, profile, lead_name, lead_email, lead_phone,
            company_name, document_number, city, state, distributor,
            consumption_kwh, total_brl, contracted_demand_kw, voltage_group,
            period, tariff_flag, tariff_modality, file_key, selected_proposal_id,
            proposal_snapshot_json, consent_granted, opt_in_contact, status, attribution_json
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11,
            $12, $13, $14, $15,
            $16, $17, $18, $19, $20,
            $21::jsonb, $22, $23, 'received', $24::jsonb
          )`,
          [
            uuid,
            protocolId,
            profile,
            leadName || "Não informado",
            leadEmail || "nao-informado@local",
            leadPhone || null,
            companyName || null,
            documentNumber || null,
            city || null,
            state || null,
            invoice.distributor || "Não informada",
            invoice.consumptionKwh,
            invoice.total,
            invoice.contractedDemandKw,
            invoice.voltageGroup,
            invoice.period,
            invoice.tariffFlag || null,
            invoice.tariffModality || null,
            fileKey,
            selectedProposalId || null,
            proposalSnapshot ? JSON.stringify(proposalSnapshot) : null,
            Boolean(body.consentGranted),
            Boolean(body.optInContact),
            attribution ? JSON.stringify(attribution) : null
          ]
        );
        persisted = dbRes !== null;
      } catch (dbErr) {
        console.error("[intakes] PostgreSQL insert failed:", dbErr);
        if (realIntakeMode) {
          return NextResponse.json(
            { message: "Não foi possível gravar seu diagnóstico no banco de dados agora. Tente novamente." },
            { status: 503 }
          );
        }
      }
    }

    const emailResult = await dispatchIntakeEmails({
      protocolId,
      profile,
      name: leadName,
      email: leadEmail,
      phone: leadPhone,
      companyName,
      documentNumber,
      city,
      state,
      distributor: invoice.distributor || "Não informada",
      consumptionKwh: invoice.consumptionKwh,
      total: invoice.total,
      contractedDemandKw: Number(invoice.contractedDemandKw),
      voltageGroup: String(invoice.voltageGroup),
      period: invoice.period,
      selectedProposalId,
      fileKey,
      origin: describeAttribution(attribution),
      portalUrl: leadEmail
        ? `${new URL(request.url).origin}/login?email=${encodeURIComponent(leadEmail)}`
        : undefined
    });

    if (persisted && (emailResult.teamNotified || emailResult.acknowledgementSent)) {
      await runPostgresQuery(
        "UPDATE public_intakes SET email_notified = true WHERE id = $1",
        [uuid]
      ).catch(() => {});
    }

    const intakeRecord = {
      id: protocolId,
      createdAt: new Date().toISOString(),
      invoice,
      consentGranted: Boolean(body.consentGranted),
      optInContact: Boolean(body.optInContact),
      persisted,
      emailDelivered: emailResult.acknowledgementSent,
      teamNotified: emailResult.teamNotified,
      status: "received"
    };

    return NextResponse.json(intakeRecord, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error && error.message ? error.message : "Erro interno ao processar intake.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
