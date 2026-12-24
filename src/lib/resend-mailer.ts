export interface ResendConfig {
  apiKey: string;
  from: string;
  replyTo?: string;
  notificationTo: string;
}

export interface IntakeNotificationPayload {
  protocolId: string;
  profile: string;
  name: string;
  email: string;
  phone?: string;
  companyName?: string;
  documentNumber?: string;
  city?: string;
  state?: string;
  distributor: string;
  consumptionKwh: number;
  total: number;
  contractedDemandKw: number;
  voltageGroup: string;
  period: string;
  selectedProposalId?: string;
  fileKey?: string | null;
  /** De onde veio a visita (campanha, rede social ou acesso direto). */
  origin?: string;
  /** Página de login com o e-mail preenchido, para o cliente acompanhar o caso no portal. */
  portalUrl?: string;
}

export interface EmailDispatchResult {
  teamNotified: boolean;
  acknowledgementSent: boolean;
  reason?: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return entities[char]!;
  });
}

function clean(value: string | undefined): string {
  return String(value ?? "").trim();
}

export function loadResendConfig(
  env: Record<string, string | undefined> = process.env
): ResendConfig | null {
  const apiKey = clean(env.RESEND_API_KEY);
  const from = clean(env.RESEND_FROM);
  const notificationTo = clean(env.INTAKE_NOTIFICATION_TO);
  const replyTo = clean(env.RESEND_REPLY_TO);

  if (!apiKey || !from || !notificationTo) {
    return null;
  }

  return {
    apiKey,
    from,
    replyTo: replyTo || undefined,
    notificationTo
  };
}

async function sendResendEmail(
  config: ResendConfig,
  params: {
    idempotencyKey: string;
    to: string[];
    replyTo?: string;
    subject: string;
    html: string;
  },
  httpFetch: typeof fetch
): Promise<boolean> {
  const response = await httpFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
      "idempotency-key": params.idempotencyKey
    },
    body: JSON.stringify({
      from: config.from,
      to: params.to,
      reply_to: params.replyTo,
      subject: params.subject,
      html: params.html
    })
  });
  return response.ok;
}

function buildTeamHtml(input: IntakeNotificationPayload): string {
  const row = (label: string, val?: string | number | null) =>
    val !== undefined && val !== null && String(val).trim() !== ""
      ? `<tr><th style="text-align:left;padding:4px 8px;">${escapeHtml(label)}</th><td style="padding:4px 8px;">${escapeHtml(String(val))}</td></tr>`
      : "";

  return `
    <h2>Novo Diagnóstico Milet (${escapeHtml(input.protocolId)})</h2>
    <table border="1" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
      ${row("Protocolo", input.protocolId)}
      ${row("Perfil", input.profile)}
      ${row("Empresa", input.companyName)}
      ${row("CNPJ/CPF", input.documentNumber)}
      ${row("Responsável", input.name)}
      ${row("E-mail", input.email)}
      ${row("WhatsApp/Tel", input.phone)}
      ${row("Cidade/UF", input.city && input.state ? `${input.city}/${input.state}` : input.city || input.state)}
      ${row("Distribuidora", input.distributor)}
      ${row("Grupo Tarifário", input.voltageGroup)}
      ${row("Consumo (kWh)", input.consumptionKwh)}
      ${row("Demanda (kW)", input.contractedDemandKw)}
      ${row("Valor Fatura (R$)", input.total)}
      ${row("Período", input.period)}
      ${row("Cenário Selecionado", input.selectedProposalId)}
      ${row("Chave S3", input.fileKey)}
      ${row("Origem", input.origin)}
    </table>
  `;
}

function buildClientAckHtml(input: IntakeNotificationPayload): string {
  const greeting = input.name ? escapeHtml(input.name) : "olá";
  return `
    <h2>Recebemos seu diagnóstico energético na Milet</h2>
    <p>Olá, ${greeting}.</p>
    <p>Seu protocolo oficial é <strong>${escapeHtml(input.protocolId)}</strong> para a unidade na concessionária <strong>${escapeHtml(input.distributor)}</strong> (${escapeHtml(String(input.consumptionKwh))} kWh/mês).</p>
    <p>Nossa equipe técnica independente analisará os dados e entrará em contato para apresentar os próximos passos sem compromisso nem spread oculto.</p>
    ${
      input.portalUrl
        ? `<p>Você pode acompanhar o andamento e comparar as propostas no portal Milet. Use este mesmo e-mail para receber o link de acesso:</p>
    <p><a href="${escapeHtml(input.portalUrl)}">Acompanhar meu diagnóstico</a></p>`
        : ""
    }
    <p style="font-size:12px;color:#666;">Este e-mail confirma o recebimento da sua solicitação e não constitui proposta comercial vinculante.</p>
  `;
}

export async function dispatchIntakeEmails(
  input: IntakeNotificationPayload,
  config: ResendConfig | null = loadResendConfig(),
  httpFetch: typeof fetch = fetch
): Promise<EmailDispatchResult> {
  if (!config) {
    return { teamNotified: false, acknowledgementSent: false, reason: "resend_unconfigured" };
  }

  try {
    const teamNotified = await sendResendEmail(
      config,
      {
        idempotencyKey: `milet-intake-team/${input.protocolId}`,
        to: [config.notificationTo],
        replyTo: input.email || config.replyTo,
        subject: `[Milet] Novo Diagnóstico ${input.companyName || input.name} (${input.distributor})`,
        html: buildTeamHtml(input)
      },
      httpFetch
    );

    let acknowledgementSent = false;
    if (input.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
      acknowledgementSent = await sendResendEmail(
        config,
        {
          idempotencyKey: `milet-intake-ack/${input.protocolId}`,
          to: [input.email],
          replyTo: config.replyTo || config.notificationTo,
          subject: `Recebemos seu diagnóstico na Milet · ${input.protocolId}`,
          html: buildClientAckHtml(input)
        },
        httpFetch
      );
    }

    return { teamNotified, acknowledgementSent };
  } catch {
    return { teamNotified: false, acknowledgementSent: false, reason: "resend_network_error" };
  }
}

export async function sendPortalMagicLinkEmail(
  params: { email: string; displayName: string; loginUrl: string },
  env: Record<string, string | undefined> = process.env,
  httpFetch: typeof fetch = fetch
): Promise<boolean> {
  const apiKey = clean(env.RESEND_API_KEY);
  const from = clean(env.RESEND_FROM);
  if (!apiKey || !from || !params.email) {
    return false;
  }

  try {
    const res = await httpFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: [params.email],
        subject: "Seu link de acesso aos Portais Milet",
        html: `
          <h2>Acesso aos Portais Milet</h2>
          <p>Olá, ${escapeHtml(params.displayName)}.</p>
          <p>Clique no link abaixo para entrar na sua área logada (válido por 15 minutos e uso único):</p>
          <p><a href="${escapeHtml(params.loginUrl)}">${escapeHtml(params.loginUrl)}</a></p>
          <p style="font-size:12px;color:#666;">Se você não solicitou este acesso, ignore este e-mail.</p>
        `
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendPartnerApplicationEmail(
  params: {
    protocolId: string;
    role: "COMERCIALIZADORA" | "USINA";
    companyName: string;
    contactName: string;
    email: string;
    phone?: string;
    documentNumber?: string;
    distributor?: string;
  },
  config: ResendConfig | null = loadResendConfig(),
  httpFetch: typeof fetch = fetch
): Promise<boolean> {
  if (!config) {
    return false;
  }
  try {
    return await sendResendEmail(
      config,
      {
        idempotencyKey: `milet-partner/${params.protocolId}`,
        to: [config.notificationTo],
        replyTo: params.email || config.replyTo,
        subject: `[Milet Parceiros] Nova solicitação ${params.role}: ${params.companyName}`,
        html: `
          <h2>Novo Cadastro de Parceiro (${escapeHtml(params.protocolId)})</h2>
          <p><strong>Perfil:</strong> ${escapeHtml(params.role)}</p>
          <p><strong>Empresa:</strong> ${escapeHtml(params.companyName)}</p>
          <p><strong>CNPJ:</strong> ${escapeHtml(params.documentNumber || "Não informado")}</p>
          <p><strong>Contato:</strong> ${escapeHtml(params.contactName)} (${escapeHtml(params.email)}${params.phone ? ` · ${escapeHtml(params.phone)}` : ""})</p>
          <p><strong>Distribuidora foco:</strong> ${escapeHtml(params.distributor || "Não informada")}</p>
          <p>Revise e aprove o KYC em <code>/portal/admin</code>.</p>
        `
      },
      httpFetch
    );
  } catch {
    return false;
  }
}
