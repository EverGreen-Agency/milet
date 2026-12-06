import { NextResponse } from "next/server";
import crypto from "node:crypto";
import type { PortalSession, UserRole } from "@milet/contracts";
import {
  authenticateDemoAccount,
  computeAuditHash,
  getDefaultPortalPath,
  isDemoPortalAuthEnabled,
  parseCookieValue,
  PORTAL_SESSION_COOKIE,
  signPortalSession,
  verifyPortalSession
} from "@/lib/portal-auth";
import { runPostgresQuery } from "@/lib/postgres";
import { sendPortalMagicLinkEmail } from "@/lib/resend-mailer";

const SESSION_TTL_SECONDS = 8 * 60 * 60;
const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;

function isMagicLinkEnabled(): boolean {
  return Boolean(
    process.env.DATABASE_URL?.trim() &&
      process.env.RESEND_API_KEY?.trim() &&
      process.env.RESEND_FROM?.trim()
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function attachSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(PORTAL_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });
}

export async function GET(request: Request) {
  const token = parseCookieValue(request.headers.get("cookie"), PORTAL_SESSION_COOKIE);
  const session = await verifyPortalSession(token);
  const demoAuthEnabled = isDemoPortalAuthEnabled();
  const magicLinkEnabled = isMagicLinkEnabled();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, session: null, demoAuthEnabled, magicLinkEnabled },
      { status: 401 }
    );
  }
  return NextResponse.json(
    { authenticated: true, session, demoAuthEnabled, magicLinkEnabled },
    { status: 200 }
  );
}

export async function POST(request: Request) {
  let body: { mode?: string; email?: string; role?: string; token?: string };
  try {
    body = (await request.json()) as { mode?: string; email?: string; role?: string; token?: string };
  } catch {
    return NextResponse.json({ message: "Payload JSON inválido." }, { status: 400 });
  }

  if (body.mode === "request_link") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ message: "Informe um e-mail corporativo válido." }, { status: 400 });
    }
    if (!process.env.DATABASE_URL?.trim()) {
      return NextResponse.json({ message: "Banco de dados não configurado para Magic Link." }, { status: 503 });
    }

    let userRow: { id: string; email: string; display_name: string; tenant_id: string; role: UserRole } | undefined;
    const found = await runPostgresQuery<{
      id: string;
      email: string;
      display_name: string;
      tenant_id: string;
      role: UserRole;
    }>(
      "SELECT id, email, display_name, tenant_id, role FROM portal_users WHERE LOWER(email) = $1 AND status = 'Ativo' LIMIT 1",
      [email]
    );
    userRow = found?.rows[0];

    if (!userRow) {
      const intakeMatch = await runPostgresQuery<{
        lead_name: string;
        company_name: string | null;
      }>(
        "SELECT lead_name, company_name FROM public_intakes WHERE LOWER(lead_email) = $1 ORDER BY created_at DESC LIMIT 1",
        [email]
      );
      const intake = intakeMatch?.rows[0];
      if (intake) {
        const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
        const tenantId = `t-${crypto.randomUUID().slice(0, 8)}`;
        const displayName = intake.company_name || intake.lead_name;
        await runPostgresQuery(
          `INSERT INTO portal_users (id, email, display_name, tenant_id, role, organization_name, status)
           VALUES ($1, $2, $3, $4, 'CONSUMIDOR', $5, 'Ativo')
           ON CONFLICT (email) DO NOTHING`,
          [userId, email, displayName, tenantId, displayName]
        );
        userRow = { id: userId, email, display_name: displayName, tenant_id: tenantId, role: "CONSUMIDOR" };
      }
    }

    if (!userRow) {
      return NextResponse.json(
        { message: "E-mail não cadastrado nos portais. Envie um diagnóstico ou peça convite ao administrador." },
        { status: 404 }
      );
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_MS).toISOString();

    await runPostgresQuery(
      `INSERT INTO portal_magic_links (token_hash, email, role, tenant_id, display_name, expires_at)
       VALUES ($1, $2, $3::user_role, $4, $5, $6::timestamptz)`,
      [tokenHash, userRow.email, userRow.role, userRow.tenant_id, userRow.display_name, expiresAt]
    );

    const requestOrigin = new URL(request.url).origin;
    const loginUrl = `${requestOrigin}/login?token=${encodeURIComponent(rawToken)}`;
    const emailDelivered = await sendPortalMagicLinkEmail({
      email: userRow.email,
      displayName: userRow.display_name,
      loginUrl
    });

    if (!emailDelivered) {
      return NextResponse.json(
        { message: "Não foi possível enviar o e-mail de acesso no momento." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, mode: "magic_link_sent", emailDelivered: true }, { status: 200 });
  }

  if (body.mode === "verify_token") {
    const rawToken = String(body.token || "").trim();
    if (!rawToken || !process.env.DATABASE_URL?.trim()) {
      return NextResponse.json({ message: "Token de acesso inválido ou indisponível." }, { status: 400 });
    }

    const tokenHash = sha256Hex(rawToken);
    const verified = await runPostgresQuery<{
      email: string;
      role: UserRole;
      tenant_id: string;
      display_name: string;
    }>(
      `UPDATE portal_magic_links
       SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING email, role, tenant_id, display_name`,
      [tokenHash]
    );

    const row = verified?.rows[0];
    if (!row) {
      return NextResponse.json({ message: "Link de acesso inválido ou expirado." }, { status: 401 });
    }

    await runPostgresQuery(
      "UPDATE portal_users SET last_access_at = now() WHERE LOWER(email) = $1",
      [row.email.toLowerCase()]
    ).catch(() => {});

    const now = Date.now();
    const session: PortalSession = {
      userId: `usr-${sha256Hex(row.email).slice(0, 12)}`,
      tenantId: row.tenant_id,
      role: row.role,
      displayName: row.display_name,
      email: row.email,
      issuedAt: now,
      expiresAt: now + SESSION_TTL_SECONDS * 1000
    };
    const signedToken = await signPortalSession(session);
    const redirectTo = getDefaultPortalPath(session.role);
    const auditHash = await computeAuditHash(`PORTAL_MAGIC_LOGIN|${session.tenantId}|${session.role}|${now}`);

    await runPostgresQuery(
      `INSERT INTO audit_trail (tenant_id, actor_id, action, resource_type, resource_id, payload, hash)
       VALUES ($1, $2, 'PORTAL_MAGIC_LOGIN', 'session', $3, $4::jsonb, $5)`,
      [session.tenantId, session.userId, session.userId, JSON.stringify({ role: session.role }), auditHash]
    ).catch(() => {});

    const response = NextResponse.json({ ok: true, session, redirectTo, auditHash }, { status: 201 });
    attachSessionCookie(response, signedToken);
    return response;
  }

  if (!isDemoPortalAuthEnabled()) {
    return NextResponse.json(
      { message: "Login demonstrativo sem senha desabilitado neste ambiente." },
      { status: 403 }
    );
  }

  const identifier = String(body.email || body.role || "");
  const account = authenticateDemoAccount(identifier);
  if (!account) {
    return NextResponse.json(
      { message: "Perfil de acesso não reconhecido para ambiente de demonstração." },
      { status: 400 }
    );
  }

  const now = Date.now();
  const session: PortalSession = {
    ...account,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_SECONDS * 1000
  };
  const token = await signPortalSession(session);
  const redirectTo = getDefaultPortalPath(session.role);
  const auditHash = await computeAuditHash(`PORTAL_LOGIN|${session.tenantId}|${session.role}|${now}`);

  const response = NextResponse.json(
    { ok: true, session, redirectTo, auditHash },
    { status: 201 }
  );
  attachSessionCookie(response, token);
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(PORTAL_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  return response;
}
