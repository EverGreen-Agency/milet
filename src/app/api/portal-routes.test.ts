import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as postgresLib from "@/lib/postgres";
import * as mailerLib from "@/lib/resend-mailer";
import { signPortalSession, PORTAL_SESSION_COOKIE } from "@/lib/portal-auth";
import type { PortalSession } from "@milet/contracts";
import { GET as tariffsGet } from "./tariffs/route";
import { GET as portalDataGet } from "./portal/data/route";
import { POST as portalActionsPost } from "./portal/actions/route";
import { GET as sessionGet, POST as sessionPost } from "./portal/session/route";

async function makeCookie(role: PortalSession["role"]): Promise<string> {
  const now = Date.now();
  const token = await signPortalSession({
    userId: `usr-${role.toLowerCase()}`,
    tenantId: `t-${role.toLowerCase()}-1`,
    role,
    displayName: `Test ${role}`,
    email: `${role.toLowerCase()}@milet.com.br`,
    issuedAt: now,
    expiresAt: now + 3_600_000
  });
  return `${PORTAL_SESSION_COOKIE}=${token}`;
}

describe("Portal Real Data, Actions, Magic Link & ANEEL Tariffs Routes", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.DATABASE_URL;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM;
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("serves ANEEL tariffs endpoint with validation", async () => {
    const bad = await tariffsGet(new Request("http://localhost/api/tariffs"));
    expect(bad.status).toBe(400);

    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch;
    const ok = await tariffsGet(new Request("http://localhost/api/tariffs?distributor=Cemig&voltageGroup=A4"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).sigAgente).toBe("CEMIG-D");
  });

  it("handles Magic Link request_link and verify_token flows in /api/portal/session", async () => {
    const badEmail = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link" })
      })
    );
    expect(badEmail.status).toBe(400);

    const invalidEmailFormat = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link", email: "invalid" })
      })
    );
    expect(invalidEmailFormat.status).toBe(400);

    const noDb = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link", email: "user@empresa.com.br" })
      })
    );
    expect(noDb.status).toBe(503);

    process.env.DATABASE_URL = "postgresql://local:5432/milet";
    process.env.RESEND_API_KEY = "re_123";
    process.env.RESEND_FROM = "contato@milet.com.br";

    const getWithMagic = await sessionGet(new Request("http://localhost/api/portal/session"));
    expect((await getWithMagic.json()).magicLinkEnabled).toBe(true);

    const querySpy = vi.spyOn(postgresLib, "runPostgresQuery");
    // Not found in portal_users nor public_intakes -> 404
    querySpy.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never).mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    const notFound = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link", email: "nobody@empresa.com.br" })
      })
    );
    expect(notFound.status).toBe(404);

    // Found via public_intakes -> auto-provision CONSUMIDOR & send email (and test email failure 502)
    querySpy
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never)
      .mockResolvedValueOnce({ rows: [{ lead_name: "Ana", company_name: null }], rowCount: 1 } as never)
      .mockResolvedValue({ rows: [], rowCount: 1 } as never);
    vi.spyOn(mailerLib, "sendPortalMagicLinkEmail").mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    const emailFail = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link", email: "ana@empresa.com.br" })
      })
    );
    expect(emailFail.status).toBe(502);

    // Found in portal_users -> 200
    querySpy.mockResolvedValueOnce({
      rows: [{ id: "u1", email: "admin@milet.com.br", display_name: "Admin", tenant_id: "t-admin", role: "ADMIN" }],
      rowCount: 1
    } as never);
    const emailOk = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request_link", email: "admin@milet.com.br" })
      })
    );
    expect(emailOk.status).toBe(200);

    // verify_token errors and success
    const badToken = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "verify_token", token: "" })
      })
    );
    expect(badToken.status).toBe(400);

    querySpy.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    const expired = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "verify_token", token: "abc123" })
      })
    );
    expect(expired.status).toBe(401);

    querySpy
      .mockResolvedValueOnce({
        rows: [{ email: "admin@milet.com.br", role: "ADMIN", tenant_id: "t-admin", display_name: "Admin" }],
        rowCount: 1
      } as never)
      .mockRejectedValueOnce(new Error("last_access fail"))
      .mockRejectedValueOnce(new Error("audit fail"));

    const verified = await sessionPost(
      new Request("http://localhost/api/portal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "verify_token", token: "valid-token" })
      })
    );
    expect(verified.status).toBe(201);
    expect((await verified.json()).redirectTo).toBe("/portal/admin");
  });

  it("loads portal data across all 4 roles and handles demo/unauth/db error", async () => {
    expect((await portalDataGet(new Request("http://localhost/api/portal/data"))).status).toBe(401);

    const adminCookie = await makeCookie("ADMIN");
    const demoRes = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: adminCookie } })
    );
    expect(demoRes.status).toBe(200);
    expect((await demoRes.json()).source).toBe("demo_memory");

    process.env.DATABASE_URL = "postgresql://local:5432/milet";
    const querySpy = vi.spyOn(postgresLib, "runPostgresQuery");

    // ADMIN
    querySpy.mockResolvedValue({ rows: [{ event_name: "pme_landing_view", total: "3" }], rowCount: 1 } as never);
    const adminPg = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: adminCookie } })
    );
    expect((await adminPg.json()).source).toBe("postgres");

    // ADMIN null fallback rows
    querySpy.mockResolvedValue(null);
    const adminNull = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: adminCookie } })
    );
    expect((await adminNull.json()).data.intakes).toEqual([]);

    // CONSUMIDOR (populated intakes + proposals, null proposals fallback, and null intakes fallback)
    querySpy
      .mockResolvedValueOnce({ rows: [{ id: "i1" }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [{ id: "a1" }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [{ id: "prop-1", supplier_name: "Alvorada" }], rowCount: 1 } as never);
    const consRes = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("CONSUMIDOR") } })
    );
    expect(consRes.status).toBe(200);
    expect((await consRes.json()).data.proposals).toHaveLength(1);

    querySpy
      .mockResolvedValueOnce({ rows: [{ id: "i2" }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never)
      .mockResolvedValueOnce(null);
    const consNoProps = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("CONSUMIDOR") } })
    );
    expect((await consNoProps.json()).data.proposals).toEqual([]);

    querySpy.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const consNull = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("CONSUMIDOR") } })
    );
    expect((await consNull.json()).data.intakes).toEqual([]);

    // COMERCIALIZADORA across submarkets S, NE, N, SE/CO
    querySpy
      .mockResolvedValueOnce({
        rows: [
          {
            id: "11111111-1111-1111-1111-111111111111",
            company_name: null,
            lead_name: "Sul Ltda",
            document_number: null,
            distributor: "Copel",
            state: "PR",
            voltage_group: "A4",
            consumption_kwh: "12000",
            contracted_demand_kw: "50",
            total_brl: "9800",
            consent_granted: true,
            opt_in_contact: true
          },
          {
            id: "22222222-2222-2222-2222-222222222222",
            company_name: "NE Co",
            lead_name: "NE",
            document_number: "123",
            distributor: "Coelba",
            state: "BA",
            voltage_group: "A4",
            consumption_kwh: "15000",
            contracted_demand_kw: "60",
            total_brl: "12000",
            consent_granted: false,
            opt_in_contact: false
          },
          {
            id: "33333333-3333-3333-3333-333333333333",
            company_name: "N Co",
            lead_name: "N",
            document_number: "456",
            distributor: "Equatorial",
            state: "PA",
            voltage_group: "A4",
            consumption_kwh: "10000",
            contracted_demand_kw: "40",
            total_brl: "8500",
            consent_granted: true,
            opt_in_contact: true
          },
          {
            id: "44444444-4444-4444-4444-444444444444",
            company_name: "SP Co",
            lead_name: "SP",
            document_number: "789",
            distributor: "Enel",
            state: null,
            voltage_group: "A4",
            consumption_kwh: "11000",
            contracted_demand_kw: "45",
            total_brl: "9100",
            consent_granted: true,
            opt_in_contact: true
          }
        ],
        rowCount: 4
      } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    const comRes = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("COMERCIALIZADORA") } })
    );
    expect((await comRes.json()).data.leads).toHaveLength(4);

    querySpy.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const comNull = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("COMERCIALIZADORA") } })
    );
    expect((await comNull.json()).data.leads).toEqual([]);

    // USINA (null + rows)
    querySpy.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const usinaNull = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("USINA") } })
    );
    expect((await usinaNull.json()).data.assets).toEqual([]);

    querySpy
      .mockResolvedValueOnce({ rows: [{ id: "a1" }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [{ id: "1", resource_id: "a1", payload: { amount: 5000 } }], rowCount: 1 } as never);
    const usinaRes = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("USINA") } })
    );
    expect(usinaRes.status).toBe(200);

    // DB Error -> 500
    querySpy.mockRejectedValueOnce(new Error("boom"));
    const errRes = await portalDataGet(
      new Request("http://localhost/api/portal/data", { headers: { cookie: await makeCookie("USINA") } })
    );
    expect(errRes.status).toBe(500);
  });

  it("executes RBAC-enforced portal mutations and writes audit trail", async () => {
    expect((await portalActionsPost(new Request("http://localhost/api/portal/actions", { method: "POST" }))).status).toBe(401);

    const adminCookie = await makeCookie("ADMIN");
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie },
            body: "{}"
          })
        )
      ).status
    ).toBe(503);

    process.env.DATABASE_URL = "postgresql://local:5432/milet";
    const badJson = await portalActionsPost({
      headers: new Headers({ cookie: adminCookie }),
      json: vi.fn().mockRejectedValue(new Error("bad"))
    } as unknown as Request);
    expect(badJson.status).toBe(400);

    const querySpy = vi.spyOn(postgresLib, "runPostgresQuery").mockResolvedValue({ rows: [], rowCount: 1 } as never);

    // Admin actions
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "advance_case_stage", payload: {} })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "advance_case_stage", payload: { intakeId: "1", nextStage: "OCR Validado" } })
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({})
          })
        )
      ).status
    ).toBe(403);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "invite_user" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "invite_user",
              payload: { name: "Ana", email: "ana@co.com", organization: "Co" }
            })
          })
        )
      ).status
    ).toBe(201);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_user_status" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_user_status", payload: { userId: "u1", nextStatus: "X" } })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_user_status", payload: { userId: "u1", nextStatus: "Ativo" } })
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "update_user_role" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "update_user_role", payload: { userId: "u1", role: "NOPE" } })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "update_user_role", payload: { userId: "u1", role: "USINA" } })
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "homologate_asset" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "homologate_asset", payload: { assetId: "a1", nextStatus: "INVALID" } })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: adminCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "homologate_asset", payload: { assetId: "a1", nextStatus: "ACTIVE" } })
          })
        )
      ).status
    ).toBe(200);

    // Usina actions
    const usinaCookie = await makeCookie("USINA");
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: usinaCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "register_asset" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: usinaCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "register_asset",
              payload: { name: "UFV Norte", distributor: "Cemig", capacityKw: 500, availableKwhMonth: 60000 }
            })
          })
        )
      ).status
    ).toBe(201);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: usinaCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "allocate_asset" })
          })
        )
      ).status
    ).toBe(400);

    querySpy.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: usinaCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "allocate_asset", payload: { assetId: "a1", amountKwh: 5000 } })
          })
        )
      ).status
    ).toBe(409);

    querySpy.mockResolvedValueOnce({ rows: [{ available_kw: "45000" }], rowCount: 1 } as never);
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: usinaCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "allocate_asset", payload: { assetId: "a1", amountKwh: 5000 } })
          })
        )
      ).status
    ).toBe(200);

    // Comercializadora actions
    const comCookie = await makeCookie("COMERCIALIZADORA");
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: comCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "submit_proposal" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: comCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "submit_proposal",
              payload: { caseId: "case-12345678", discountPercentage: 15 }
            })
          })
        )
      ).status
    ).toBe(201);

    // Consumidor actions
    const consCookie = await makeCookie("CONSUMIDOR");
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_consent", payload: { optInContact: false } })
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "select_proposal" })
          })
        )
      ).status
    ).toBe(400);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "select_proposal", payload: { proposalId: "prop-1", intakeId: "i1" } })
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "select_proposal", payload: { proposalId: "prop-2" } })
          })
        )
      ).status
    ).toBe(200);

    // Forbidden cross-role action -> 403
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "advance_case_stage", payload: { intakeId: "1", nextStage: "X" } })
          })
        )
      ).status
    ).toBe(403);

    // DB error -> 500
    querySpy.mockRejectedValueOnce(new Error("write fail"));
    expect(
      (
        await portalActionsPost(
          new Request("http://localhost/api/portal/actions", {
            method: "POST",
            headers: { cookie: consCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_consent", payload: { optInContact: true } })
          })
        )
      ).status
    ).toBe(500);
  });
});
