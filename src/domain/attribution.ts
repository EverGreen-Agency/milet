/**
 * Origem das visitas: de onde veio quem chegou ao diagnóstico.
 *
 * Guarda só parâmetros de campanha (utm_*), o domínio de quem indicou e a página de entrada.
 * Nada aqui identifica a pessoa: valores que parecem e-mail são descartados.
 */

export interface AttributionTouch {
  /** utm_source, a rede social de onde a pessoa veio ou "direto". */
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  /** Domínio de quem indicou, sem "www.", quando não é o próprio site. */
  referrerHost?: string;
  /** Página de entrada, sem query string. */
  landingPath: string;
  /** Momento da visita (ISO 8601). */
  at: string;
}

export interface AttributionSnapshot {
  /** Primeira visita dentro da janela de atribuição. */
  first: AttributionTouch;
  /** Última visita que trouxe campanha ou indicação (visitas diretas não sobrescrevem). */
  last: AttributionTouch;
}

export const ATTRIBUTION_TTL_DAYS = 30;
export const DIRECT_SOURCE = "direto";

const UTM_KEYS = ["source", "medium", "campaign", "content", "term"] as const;
const MAX_VALUE_LENGTH = 80;
const MAX_PATH_LENGTH = 120;

const SOCIAL_HOSTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"]
];

const SEARCH_HOSTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"]
];

function safeUrl(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function normalizeHost(host: string | null | undefined): string | undefined {
  const cleaned = String(host ?? "").trim().toLowerCase().replace(/^www\./, "");
  return cleaned || undefined;
}

/** Normaliza um valor de campanha para minúsculas, sem acentos e só com [a-z0-9._~-]. */
function cleanValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (value.includes("@")) return undefined;
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._~-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, MAX_VALUE_LENGTH);
  return cleaned || undefined;
}

function cleanHost(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const host = normalizeHost(value);
  if (!host || !/^[a-z0-9.-]+$/.test(host)) return undefined;
  return host.slice(0, MAX_VALUE_LENGTH);
}

function cleanPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  // Começa com "/", que nunca é filtrada: o resultado nunca fica vazio.
  return value.split(/[?#]/)[0]!.replace(/[^A-Za-z0-9/_.~-]/g, "").slice(0, MAX_PATH_LENGTH);
}

function labelForHost(host: string): { source: string; medium: string } {
  for (const [pattern, label] of SOCIAL_HOSTS) {
    if (pattern.test(host)) return { source: label, medium: "social" };
  }
  for (const [pattern, label] of SEARCH_HOSTS) {
    if (pattern.test(host)) return { source: label, medium: "organic" };
  }
  return { source: host, medium: "referral" };
}

function compact(touch: AttributionTouch): AttributionTouch {
  const out: AttributionTouch = { source: touch.source, landingPath: touch.landingPath, at: touch.at };
  if (touch.medium) out.medium = touch.medium;
  if (touch.campaign) out.campaign = touch.campaign;
  if (touch.content) out.content = touch.content;
  if (touch.term) out.term = touch.term;
  if (touch.referrerHost) out.referrerHost = touch.referrerHost;
  return out;
}

/** Monta a visita a partir da URL de entrada e do referrer do navegador. */
export function touchFromVisit(input: { url: string; referrer?: string | null; now: Date }): AttributionTouch {
  const landing = safeUrl(input.url);
  const params = landing?.searchParams;
  const [source, medium, campaign, content, term] = UTM_KEYS.map((key) => cleanValue(params?.get(`utm_${key}`)));

  const siteHost = normalizeHost(landing?.hostname);
  const referrer = normalizeHost(safeUrl(input.referrer)?.hostname);
  const referrerHost = referrer && referrer !== siteHost ? cleanHost(referrer) : undefined;
  const inferred = referrerHost ? labelForHost(referrerHost) : undefined;

  return compact({
    source: source ?? inferred?.source ?? DIRECT_SOURCE,
    medium: medium ?? (source ? undefined : inferred?.medium),
    campaign,
    content,
    term,
    referrerHost,
    landingPath: cleanPath(landing?.pathname),
    at: input.now.toISOString()
  });
}

/** Visita que trouxe campanha ou indicação externa (não é uma volta direta ao site). */
export function isCampaignTouch(touch: AttributionTouch): boolean {
  return touch.source !== DIRECT_SOURCE || Boolean(touch.medium || touch.campaign || touch.referrerHost);
}

function isExpired(touch: AttributionTouch, now: Date, ttlDays: number): boolean {
  const at = Date.parse(touch.at);
  if (Number.isNaN(at)) return true;
  return now.getTime() - at > ttlDays * 24 * 60 * 60 * 1000;
}

/**
 * Primeira visita fica guardada por {@link ATTRIBUTION_TTL_DAYS} dias.
 * A última só muda quando a visita nova traz campanha ou indicação.
 */
export function mergeAttribution(
  previous: AttributionSnapshot | null,
  touch: AttributionTouch,
  now: Date,
  ttlDays: number = ATTRIBUTION_TTL_DAYS
): AttributionSnapshot {
  if (!previous || isExpired(previous.first, now, ttlDays)) return { first: touch, last: touch };
  return isCampaignTouch(touch) ? { first: previous.first, last: touch } : previous;
}

function sanitizeTouch(raw: unknown): AttributionTouch | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const at = typeof record.at === "string" && !Number.isNaN(Date.parse(record.at)) ? new Date(record.at).toISOString() : null;
  if (!at) return null;
  return compact({
    source: cleanValue(record.source) ?? DIRECT_SOURCE,
    medium: cleanValue(record.medium),
    campaign: cleanValue(record.campaign),
    content: cleanValue(record.content),
    term: cleanValue(record.term),
    referrerHost: cleanHost(record.referrerHost),
    landingPath: cleanPath(record.landingPath),
    at
  });
}

/** Valida o que veio do navegador: descarta campos desconhecidos e limita tamanhos. */
export function sanitizeAttribution(raw: unknown): AttributionSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const first = sanitizeTouch(record.first);
  if (!first) return null;
  return { first, last: sanitizeTouch(record.last) ?? first };
}

function describeTouch(touch: AttributionTouch): string {
  const channel = [touch.source, touch.medium, touch.campaign].filter(Boolean).join(" / ");
  return `${channel} (entrada: ${touch.landingPath})`;
}

/** Texto curto para o e-mail da equipe, ex.: "instagram / social / hora-certa (entrada: /hora-certa)". */
export function describeAttribution(snapshot: AttributionSnapshot | null): string | undefined {
  if (!snapshot) return undefined;
  const first = describeTouch(snapshot.first);
  const last = describeTouch(snapshot.last);
  return first === last ? first : `${first}; última visita: ${last}`;
}

/** Campos planos para os eventos do funil (PostHog e funnel_events). */
export function attributionMetadata(snapshot: AttributionSnapshot | null): Record<string, string> {
  if (!snapshot) return {};
  const out: Record<string, string> = {};
  const add = (key: string, value: string | undefined) => {
    if (value) out[key] = value;
  };
  add("first_source", snapshot.first.source);
  add("first_medium", snapshot.first.medium);
  add("first_campaign", snapshot.first.campaign);
  add("first_landing", snapshot.first.landingPath);
  add("last_source", snapshot.last.source);
  add("last_medium", snapshot.last.medium);
  add("last_campaign", snapshot.last.campaign);
  return out;
}
