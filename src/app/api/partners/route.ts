import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { computeAuditHash } from "@/lib/portal-auth";
import { runPostgresQuery } from "@/lib/postgres";
import { sendPartnerApplicationEmail } from "@/lib/resend-mailer";

const PARTNER_ROLES = new Set<"COMERCIALIZADORA" | "USINA">(["COMERCIALIZADORA", "USINA"]);

function cleanStr(value: unknown, max = 160): string {
  return String(value ?? "").trim().slice(0, max);
}

export async function POST(request: Request) {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { message: "Persistência em banco de dados não configurada neste ambiente." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ message: "Payload JSON inválido." }, { status: 400 });
  }

  const companyName = cleanStr(body.companyName, 200);
  const contactName = cleanStr(body.contactName, 160);
  const email = cleanStr(body.email, 200).toLowerCase();
  const phone = cleanStr(body.phone, 40);
  const documentNumber = cleanStr(body.documentNumber, 32);
  const distributor = cleanStr(body.distributor, 120);
  const roleRaw = cleanStr(body.role, 32).toUpperCase();
  const availableKwhMonth = Number(body.availableKwhMonth ?? 0);
  const capacityKw = Number(body.capacityKw ?? 0);

  if (
    companyName.length < 2 ||
    contactName.length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !PARTNER_ROLES.has(roleRaw as "COMERCIALIZADORA" | "USINA")
  ) {
    return NextResponse.json(
      { message: "Informe razão social, nome do responsável, e-mail válido e tipo de parceiro." },
      { status: 400 }
    );
  }

  const role = roleRaw as "COMERCIALIZADORA" | "USINA";

  try {
    const existing = await runPostgresQuery<{ id: string }>(
      "SELECT id FROM portal_users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email]
    );
    if (existing && existing.rows.length > 0) {
      return NextResponse.json(
        { message: "Já existe um cadastro com este e-mail nos Portais Milet. Utilize /login para acessar." },
        { status: 409 }
      );
    }

    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const tenantId = `t-${role.toLowerCase()}-${crypto.randomUUID().slice(0, 6)}`;
    const protocolId = `PAR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    await runPostgresQuery(
      `INSERT INTO tenants (id, name, document, role)
       VALUES ($1, $2, $3, $4::user_role)
       ON CONFLICT (id) DO NOTHING`,
      [tenantId, companyName, documentNumber || "00.000.000/0001-00", role]
    );

    await runPostgresQuery(
      `INSERT INTO portal_users (id, email, display_name, tenant_id, role, organization_name, status)
       VALUES ($1, $2, $3, $4, $5::user_role, $6, 'Pendente KYC')`,
      [userId, email, contactName, tenantId, role, companyName]
    );

    if (role === "USINA" && distributor && Number.isFinite(availableKwhMonth) && availableKwhMonth > 0) {
      const assetId = `asset-${crypto.randomUUID().slice(0, 8)}`;
      const safeCap = Number.isFinite(capacityKw) && capacityKw > 0 ? capacityKw : Math.max(10, Math.round(availableKwhMonth / 130));
      await runPostgresQuery(
        `INSERT INTO generation_assets (id, tenant_id, name, source_type, modality, capacity_kw, available_kw, distributor, status)
         VALUES ($1, $2, $3, 'SOLAR', 'GD_COMPARTILHADA', $4, $5, $6, 'PENDING_KYC')`,
        [assetId, tenantId, `${companyName} — Ativo GD`, safeCap, availableKwhMonth, distributor]
      );
    }

    const auditHash = await computeAuditHash(`PARTNER_APPLICATION|${tenantId}|${email}|${Date.now()}`);
    await runPostgresQuery(
      `INSERT INTO audit_trail (tenant_id, actor_id, action, resource_type, resource_id, payload, hash)
       VALUES ($1, $2, 'PARTNER_APPLICATION', 'portal_user', $3, $4::jsonb, $5)`,
      [
        tenantId,
        userId,
        userId,
        JSON.stringify({ protocolId, role, companyName, distributor, phone }),
        auditHash
      ]
    );

    const notified = await sendPartnerApplicationEmail({
      protocolId,
      role,
      companyName,
      contactName,
      email,
      phone,
      documentNumber,
      distributor
    });

    return NextResponse.json(
      {
        ok: true,
        protocolId,
        tenantId,
        status: "Pendente KYC",
        notified
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[partners] Failed to register partner:", err);
    return NextResponse.json({ message: "Erro ao registrar solicitação de parceria." }, { status: 500 });
  }
}
