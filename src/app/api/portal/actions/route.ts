import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { PORTAL_ROLES, validateGenerationAssetInput, type Submarket, type UserRole } from "@milet/contracts";
import {
  computeAuditHash,
  parseCookieValue,
  PORTAL_SESSION_COOKIE,
  verifyPortalSession
} from "@/lib/portal-auth";
import { runPostgresQuery } from "@/lib/postgres";

async function appendAuditRecord(params: {
  tenantId: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  payload: Record<string, unknown>;
}): Promise<string> {
  const hash = await computeAuditHash(
    `${params.action}|${params.tenantId}|${params.resourceType}|${params.resourceId}|${Date.now()}`
  );
  await runPostgresQuery(
    `INSERT INTO audit_trail (tenant_id, actor_id, action, resource_type, resource_id, payload, hash)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      params.tenantId,
      params.actorId,
      params.action,
      params.resourceType,
      params.resourceId,
      JSON.stringify(params.payload),
      hash
    ]
  );
  return hash;
}

export async function POST(request: Request) {
  const token = parseCookieValue(request.headers.get("cookie"), PORTAL_SESSION_COOKIE);
  const session = await verifyPortalSession(token);
  if (!session) {
    return NextResponse.json({ message: "Sessão ausente ou expirada." }, { status: 401 });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { message: "Persistência em banco de dados não configurada neste ambiente." },
      { status: 503 }
    );
  }

  let body: { action?: string; payload?: Record<string, unknown> };
  try {
    body = (await request.json()) as { action?: string; payload?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ message: "Payload JSON inválido." }, { status: 400 });
  }

  const action = String(body.action ?? "");
  const payload = body.payload ?? {};

  try {
    if (action === "advance_case_stage" && session.role === "ADMIN") {
      const intakeId = String(payload.intakeId ?? "").trim();
      const nextStage = String(payload.nextStage ?? "").trim();
      if (!intakeId || !nextStage) {
        return NextResponse.json({ message: "Informe intakeId e nextStage." }, { status: 400 });
      }
      await runPostgresQuery(
        "UPDATE public_intakes SET stage = $1, has_blocker = false WHERE id::text = $2",
        [nextStage, intakeId]
      );
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "CASE_STAGE_ADVANCED",
        resourceType: "public_intake",
        resourceId: intakeId,
        payload: { nextStage }
      });
      return NextResponse.json({ ok: true, auditHash: hash });
    }

    if (action === "invite_user" && session.role === "ADMIN") {
      const name = String(payload.name ?? "").trim();
      const email = String(payload.email ?? "").trim().toLowerCase();
      const organization = String(payload.organization ?? "").trim();
      const role = String(payload.role ?? "CONSUMIDOR").toUpperCase() as UserRole;
      if (!name || !email.includes("@") || !organization || !PORTAL_ROLES.includes(role)) {
        return NextResponse.json({ message: "Dados de usuário inválidos para convite." }, { status: 400 });
      }
      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const tenantId = `t-${role.toLowerCase()}-${crypto.randomUUID().slice(0, 6)}`;
      await runPostgresQuery(
        `INSERT INTO portal_users (id, email, display_name, tenant_id, role, organization_name, status)
         VALUES ($1, $2, $3, $4, $5::user_role, $6, 'Pendente KYC')`,
        [id, email, name, tenantId, role, organization]
      );
      const hash = await appendAuditRecord({
        tenantId,
        actorId: session.userId,
        action: "USER_INVITED",
        resourceType: "portal_user",
        resourceId: id,
        payload: { role, email }
      });
      return NextResponse.json({ ok: true, id, tenantId, auditHash: hash }, { status: 201 });
    }

    if (action === "toggle_user_status" && session.role === "ADMIN") {
      const userId = String(payload.userId ?? "").trim();
      const nextStatus = String(payload.nextStatus ?? "").trim();
      if (!userId || !["Ativo", "Pendente KYC", "Suspenso"].includes(nextStatus)) {
        return NextResponse.json({ message: "Parâmetros inválidos para atualização de status." }, { status: 400 });
      }
      await runPostgresQuery("UPDATE portal_users SET status = $1 WHERE id = $2", [nextStatus, userId]);
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "USER_STATUS_UPDATED",
        resourceType: "portal_user",
        resourceId: userId,
        payload: { nextStatus }
      });
      return NextResponse.json({ ok: true, auditHash: hash });
    }

    if (action === "update_user_role" && session.role === "ADMIN") {
      const userId = String(payload.userId ?? "").trim();
      const role = String(payload.role ?? "").toUpperCase() as UserRole;
      if (!userId || !PORTAL_ROLES.includes(role)) {
        return NextResponse.json({ message: "Parâmetros inválidos para alteração de perfil." }, { status: 400 });
      }
      await runPostgresQuery("UPDATE portal_users SET role = $1::user_role WHERE id = $2", [role, userId]);
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "USER_ROLE_UPDATED",
        resourceType: "portal_user",
        resourceId: userId,
        payload: { role }
      });
      return NextResponse.json({ ok: true, auditHash: hash });
    }

    if (action === "homologate_asset" && session.role === "ADMIN") {
      const assetId = String(payload.assetId ?? "").trim();
      const nextStatus = String(payload.nextStatus ?? "ACTIVE").trim();
      if (!assetId || !["ACTIVE", "INACTIVE", "SUSPENDED"].includes(nextStatus)) {
        return NextResponse.json({ message: "Parâmetros inválidos para homologação de ativo." }, { status: 400 });
      }
      await runPostgresQuery("UPDATE generation_assets SET status = $1 WHERE id = $2", [nextStatus, assetId]);
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "ASSET_HOMOLOGATED",
        resourceType: "generation_asset",
        resourceId: assetId,
        payload: { nextStatus }
      });
      return NextResponse.json({ ok: true, auditHash: hash });
    }

    if (action === "register_asset" && session.role === "USINA") {
      const name = String(payload.name ?? "").trim();
      const distributor = String(payload.distributor ?? "").trim();
      const submarket = String(payload.submarket ?? "SE/CO").trim();
      const capacityKw = Number(payload.capacityKw);
      const availableKwhMonth = Number(payload.availableKwhMonth);

      const errors = validateGenerationAssetInput({
        name,
        distributor,
        submarket: submarket as Submarket,
        capacityKw,
        availableKwhMonth
      });
      if (errors.length > 0) {
        return NextResponse.json({ message: errors.join(" "), errors }, { status: 400 });
      }

      const assetId = `asset-${crypto.randomUUID().slice(0, 8)}`;
      await runPostgresQuery(
        `INSERT INTO tenants (id, name, document, role) VALUES ($1, $2, '00.000.000/0001-00', 'USINA')
         ON CONFLICT (id) DO NOTHING`,
        [session.tenantId, session.displayName]
      );
      await runPostgresQuery(
        `INSERT INTO generation_assets (id, tenant_id, name, source_type, modality, capacity_kw, available_kw, distributor, status)
         VALUES ($1, $2, $3, 'SOLAR', 'GD_COMPARTILHADA', $4, $5, $6, 'ACTIVE')`,
        [assetId, session.tenantId, name, capacityKw, availableKwhMonth, distributor]
      );
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "ASSET_REGISTERED",
        resourceType: "generation_asset",
        resourceId: assetId,
        payload: { name, distributor, capacityKw }
      });
      return NextResponse.json({ ok: true, assetId, auditHash: hash }, { status: 201 });
    }

    if (action === "allocate_asset" && session.role === "USINA") {
      const assetId = String(payload.assetId ?? "").trim();
      const amount = Number(payload.amountKwh);
      if (!assetId || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ message: "Informe assetId e quantidade positiva para alocação." }, { status: 400 });
      }
      const updated = await runPostgresQuery<{ available_kw: string }>(
        `UPDATE generation_assets
         SET available_kw = available_kw - $1
         WHERE id = $2 AND tenant_id = $3 AND available_kw >= $1
         RETURNING available_kw::text`,
        [amount, assetId, session.tenantId]
      );
      if (!updated || updated.rows.length === 0) {
        return NextResponse.json({ message: "Saldo insuficiente ou ativo não encontrado." }, { status: 409 });
      }
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "ASSET_ALLOCATED",
        resourceType: "generation_asset",
        resourceId: assetId,
        payload: { amount }
      });
      return NextResponse.json({
        ok: true,
        availableKwhMonth: Number(updated.rows[0]!.available_kw),
        auditHash: hash
      });
    }

    if (action === "submit_proposal" && session.role === "COMERCIALIZADORA") {
      const caseId = String(payload.caseId ?? "").trim();
      const discountPercentage = Number(payload.discountPercentage);
      const contractTermMonths = Number(payload.contractTermMonths || 24);
      if (!caseId || !Number.isFinite(discountPercentage) || discountPercentage <= 0) {
        return NextResponse.json({ message: "Informe caseId e desconto válido." }, { status: 400 });
      }
      const proposalId = `prop-${crypto.randomUUID().slice(0, 8)}`;
      const consumerTenantId = `t-intake-${caseId.slice(0, 8)}`;
      await runPostgresQuery(
        `INSERT INTO tenants (id, name, document, role) VALUES ($1, $2, '00.000.000/0001-00', 'COMERCIALIZADORA')
         ON CONFLICT (id) DO NOTHING`,
        [session.tenantId, session.displayName]
      );
      await runPostgresQuery(
        `INSERT INTO tenants (id, name, document, role) VALUES ($1, 'Consumidor B2B', '00.000.000/0001-00', 'CONSUMIDOR')
         ON CONFLICT (id) DO NOTHING`,
        [consumerTenantId]
      );
      await runPostgresQuery(
        `INSERT INTO energy_cases (id, tenant_id, distributor, submarket, voltage_group, consumption_kwh, contracted_demand_kw)
         VALUES ($1, $2, 'Distribuidora', 'SE/CO', 'A4', 10000, 50)
         ON CONFLICT (id) DO NOTHING`,
        [caseId, consumerTenantId]
      );
      await runPostgresQuery(
        `INSERT INTO energy_proposals (id, case_id, supplier_tenant_id, proposal_type, discount_percentage, contract_term_months, status)
         VALUES ($1, $2, $3, 'ACL_VAREJISTA', $4, $5, 'SUBMITTED')`,
        [proposalId, caseId, session.tenantId, discountPercentage, contractTermMonths]
      );
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "PROPOSAL_SUBMITTED",
        resourceType: "energy_proposal",
        resourceId: proposalId,
        payload: { caseId, discountPercentage, contractTermMonths }
      });
      return NextResponse.json({ ok: true, proposalId, auditHash: hash }, { status: 201 });
    }

    if (action === "toggle_consent" && session.role === "CONSUMIDOR") {
      const optInContact = Boolean(payload.optInContact);
      await runPostgresQuery(
        "UPDATE public_intakes SET opt_in_contact = $1 WHERE LOWER(lead_email) = LOWER($2)",
        [optInContact, session.email]
      );
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "CONSENT_UPDATED",
        resourceType: "public_intake",
        resourceId: session.tenantId,
        payload: { optInContact }
      });
      return NextResponse.json({ ok: true, optInContact, auditHash: hash });
    }

    if (action === "select_proposal" && session.role === "CONSUMIDOR") {
      const proposalId = String(payload.proposalId ?? "").trim();
      const intakeId = String(payload.intakeId ?? "").trim();
      if (!proposalId) {
        return NextResponse.json({ message: "Informe o identificador da proposta." }, { status: 400 });
      }
      await runPostgresQuery("UPDATE energy_proposals SET status = 'ACCEPTED' WHERE id = $1", [proposalId]);
      if (intakeId) {
        await runPostgresQuery(
          "UPDATE public_intakes SET selected_proposal_id = $1 WHERE id::text = $2 AND LOWER(lead_email) = LOWER($3)",
          [proposalId, intakeId, session.email]
        );
      }
      const hash = await appendAuditRecord({
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "PROPOSAL_SELECTED",
        resourceType: "energy_proposal",
        resourceId: proposalId,
        payload: { intakeId: intakeId || null }
      });
      return NextResponse.json({ ok: true, proposalId, auditHash: hash });
    }

    return NextResponse.json({ message: "Ação não permitida para este perfil." }, { status: 403 });
  } catch (err) {
    console.error("[portal/actions] Failed:", err);
    return NextResponse.json({ message: "Não foi possível concluir a ação operacional." }, { status: 500 });
  }
}
