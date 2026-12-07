import { NextResponse } from "next/server";
import { parseCookieValue, PORTAL_SESSION_COOKIE, verifyPortalSession } from "@/lib/portal-auth";
import { runPostgresQuery } from "@/lib/postgres";
import { maskLeadForSupplier, type PortalSubmarket } from "@/domain/matching-engine";

function inferSubmarket(state: string | null): PortalSubmarket {
  const uf = String(state ?? "").toUpperCase();
  if (["RS", "SC", "PR"].includes(uf)) return "S";
  if (["BA", "PE", "CE", "RN", "PB", "AL", "SE", "PI", "MA"].includes(uf)) return "NE";
  if (["PA", "AM", "RO", "AC", "RR", "AP", "TO"].includes(uf)) return "N";
  return "SE/CO";
}

export async function GET(request: Request) {
  const token = parseCookieValue(request.headers.get("cookie"), PORTAL_SESSION_COOKIE);
  const session = await verifyPortalSession(token);
  if (!session) {
    return NextResponse.json({ message: "Sessão ausente ou expirada." }, { status: 401 });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({
      source: "demo_memory",
      role: session.role,
      tenantId: session.tenantId,
      data: null
    });
  }

  try {
    if (session.role === "ADMIN") {
      const [intakesRes, usersRes, assetsRes, auditRes, funnelRes] = await Promise.all([
        runPostgresQuery<{
          id: string;
          protocol_id: string;
          company_name: string | null;
          lead_name: string;
          distributor: string;
          voltage_group: string;
          consumption_kwh: string;
          stage: string;
          owner_name: string;
          has_blocker: boolean;
          pending_action: string | null;
          opt_in_contact: boolean;
          created_at: Date;
        }>(
          `SELECT id::text, protocol_id, company_name, lead_name, distributor, voltage_group,
                  consumption_kwh::text, stage, owner_name, has_blocker, pending_action, opt_in_contact, created_at
           FROM public_intakes ORDER BY created_at DESC LIMIT 30`
        ),
        runPostgresQuery<{
          id: string;
          display_name: string;
          email: string;
          organization_name: string;
          role: string;
          status: string;
          last_access_at: Date | null;
        }>(
          `SELECT id, display_name, email, organization_name, role::text, status, last_access_at
           FROM portal_users ORDER BY created_at DESC LIMIT 50`
        ),
        runPostgresQuery<{
          id: string;
          name: string;
          distributor: string;
          modality: string;
          available_kw: string;
          status: string;
        }>(
          `SELECT id, name, distributor, modality, available_kw::text, status
           FROM generation_assets ORDER BY id DESC LIMIT 30`
        ),
        runPostgresQuery<{
          id: string;
          tenant_id: string;
          action: string;
          resource_type: string;
          resource_id: string;
          payload: unknown;
          hash: string;
          recorded_at: Date;
        }>(
          `SELECT id::text, tenant_id, action, resource_type, resource_id, payload, hash, recorded_at
           FROM audit_trail ORDER BY id DESC LIMIT 30`
        ),
        runPostgresQuery<{ event_name: string; total: string }>(
          `SELECT event_name, COUNT(*)::text AS total FROM funnel_events GROUP BY event_name`
        )
      ]);

      return NextResponse.json({
        source: "postgres",
        role: session.role,
        tenantId: session.tenantId,
        data: {
          intakes: intakesRes?.rows ?? [],
          users: usersRes?.rows ?? [],
          assets: assetsRes?.rows ?? [],
          auditTrail: auditRes?.rows ?? [],
          funnelSummary: (funnelRes?.rows ?? []).map((r) => ({
            event: r.event_name,
            total: Number(r.total)
          }))
        }
      });
    }

    if (session.role === "CONSUMIDOR") {
      const [intakesRes, assetsRes] = await Promise.all([
        runPostgresQuery<{
          id: string;
          protocol_id: string;
          company_name: string | null;
          lead_name: string;
          document_number: string | null;
          distributor: string;
          state: string | null;
          voltage_group: string;
          consumption_kwh: string;
          contracted_demand_kw: string;
          total_brl: string;
          selected_proposal_id: string | null;
          opt_in_contact: boolean;
          stage: string;
        }>(
          `SELECT id::text, protocol_id, company_name, lead_name, document_number, distributor, state,
                  voltage_group, consumption_kwh::text, contracted_demand_kw::text, total_brl::text,
                  selected_proposal_id, opt_in_contact, stage
           FROM public_intakes
           WHERE LOWER(lead_email) = LOWER($1)
           ORDER BY created_at DESC LIMIT 5`,
          [session.email]
        ),
        runPostgresQuery<{
          id: string;
          tenant_id: string;
          name: string;
          modality: string;
          distributor: string;
          capacity_kw: string;
          available_kw: string;
        }>(
          `SELECT id, tenant_id, name, modality, distributor, capacity_kw::text, available_kw::text
           FROM generation_assets WHERE status = 'ACTIVE' LIMIT 10`
        )
      ]);

      const intakeRows = intakesRes?.rows ?? [];
      const caseIds = intakeRows.map((row) => row.id);
      const proposalsRes =
        caseIds.length > 0
          ? await runPostgresQuery<{
              id: string;
              case_id: string;
              supplier_tenant_id: string;
              supplier_name: string | null;
              proposal_type: string;
              discount_percentage: string | null;
              contract_term_months: number;
              status: string;
              created_at: Date;
            }>(
              `SELECT p.id, p.case_id, p.supplier_tenant_id, t.name AS supplier_name,
                      p.proposal_type, p.discount_percentage::text, p.contract_term_months, p.status, p.created_at
               FROM energy_proposals p
               LEFT JOIN tenants t ON t.id = p.supplier_tenant_id
               WHERE p.case_id = ANY($1::text[])
               ORDER BY p.created_at DESC
               LIMIT 20`,
              [caseIds]
            )
          : null;

      return NextResponse.json({
        source: "postgres",
        role: session.role,
        tenantId: session.tenantId,
        data: {
          intakes: intakeRows,
          assets: assetsRes?.rows ?? [],
          proposals: proposalsRes?.rows ?? []
        }
      });
    }

    if (session.role === "COMERCIALIZADORA") {
      const [leadsRes, proposalsRes] = await Promise.all([
        runPostgresQuery<{
          id: string;
          company_name: string | null;
          lead_name: string;
          document_number: string | null;
          distributor: string;
          state: string | null;
          voltage_group: string;
          consumption_kwh: string;
          contracted_demand_kw: string;
          total_brl: string;
          consent_granted: boolean;
          opt_in_contact: boolean;
        }>(
          `SELECT id::text, company_name, lead_name, document_number, distributor, state,
                  voltage_group, consumption_kwh::text, contracted_demand_kw::text, total_brl::text,
                  consent_granted, opt_in_contact
           FROM public_intakes ORDER BY created_at DESC LIMIT 20`
        ),
        runPostgresQuery<{
          id: string;
          case_id: string;
          proposal_type: string;
          discount_percentage: string | null;
          contract_term_months: number;
          status: string;
          created_at: Date;
        }>(
          `SELECT id, case_id, proposal_type, discount_percentage::text, contract_term_months, status, created_at
           FROM energy_proposals WHERE supplier_tenant_id = $1 ORDER BY created_at DESC LIMIT 20`,
          [session.tenantId]
        )
      ]);

      const maskedLeads = (leadsRes?.rows ?? []).map((row) => ({
        ...maskLeadForSupplier(
          {
            id: row.id,
            tenantId: `t-intake-${row.id.slice(0, 8)}`,
            companyName: row.company_name || row.lead_name,
            documentNumber: row.document_number || "Não informado",
            distributor: row.distributor,
            submarket: inferSubmarket(row.state),
            voltageGroup: row.voltage_group,
            consumptionKwh: Number(row.consumption_kwh),
            contractedDemandKw: Number(row.contracted_demand_kw),
            baselineTotalBrl: Number(row.total_brl),
            consentShared: row.consent_granted && row.opt_in_contact
          },
          false
        ),
        baselineTotalBrl: Number(row.total_brl)
      }));

      return NextResponse.json({
        source: "postgres",
        role: session.role,
        tenantId: session.tenantId,
        data: {
          leads: maskedLeads,
          proposals: proposalsRes?.rows ?? []
        }
      });
    }

    // USINA
    const [assetsRes, allocationsRes] = await Promise.all([
      runPostgresQuery<{
        id: string;
        tenant_id: string;
        name: string;
        source_type: string;
        modality: string;
        capacity_kw: string;
        available_kw: string;
        distributor: string;
        status: string;
      }>(
        `SELECT id, tenant_id, name, source_type, modality, capacity_kw::text, available_kw::text, distributor, status
         FROM generation_assets WHERE tenant_id = $1 ORDER BY id DESC LIMIT 20`,
        [session.tenantId]
      ),
      runPostgresQuery<{
        id: string;
        resource_id: string;
        payload: Record<string, unknown>;
        recorded_at: Date;
      }>(
        `SELECT id::text, resource_id, payload, recorded_at
         FROM audit_trail
         WHERE tenant_id = $1 AND action = 'ASSET_ALLOCATED'
         ORDER BY id DESC LIMIT 15`,
        [session.tenantId]
      )
    ]);

    return NextResponse.json({
      source: "postgres",
      role: session.role,
      tenantId: session.tenantId,
      data: {
        assets: assetsRes?.rows ?? [],
        allocations: allocationsRes?.rows ?? []
      }
    });
  } catch (err) {
    console.error("[portal/data] Error querying PostgreSQL:", err);
    return NextResponse.json({ message: "Erro ao carregar dados do portal." }, { status: 500 });
  }
}
