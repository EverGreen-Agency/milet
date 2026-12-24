/**
 * Tarifa Hora Certa (ANEEL, aprovada em 11/12/2026): quem entra e quando.
 *
 * Regra aprovada, conforme as páginas da ANEEL (ver HORA_CERTA_SOURCES):
 * - enquadramento automático da baixa tensão pela média dos últimos 12 meses de faturamento:
 *   >= 1.800 kWh/mês em abril de 2028, >= 1.000 em abril de 2029 e >= 500 em abril de 2031;
 * - ficam de fora Tarifa Social, Desconto Social, iluminação pública e pré-pagamento;
 * - antes da cobrança, pelo menos três ciclos de faturamento só informativos;
 * - tarifa plana temporária por até três anos do início de cada etapa (GD I: até 31/12/2045);
 * - geração distribuída: vale a energia recebida da rede antes dos créditos, ou a injetada;
 *   sistemas novos entram automaticamente, sem tarifa plana.
 */

export const HORA_CERTA_APPROVED_AT = "2026-12-11";

export const HORA_CERTA_SOURCES = [
  {
    label: "ANEEL · Entenda o que muda na sua conta com a Tarifa Hora Certa",
    href: "https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/entenda-o-que-muda-na-sua-conta-de-energia-com-a-aprovacao-da-tarifa-hora-certa"
  },
  {
    label: "ANEEL · Como fica a Tarifa Hora Certa para quem tem geração própria",
    href: "https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/como-fica-a-tarifa-hora-certa-para-quem-tem-geracao-propria"
  },
  {
    label: "Agência Brasil · Aneel aprova tarifa por horário para unidades com alto consumo",
    href: "https://agenciabrasil.ebc.com.br/economia/noticia/2026-12/aneel-aprova-tarifa-por-horario-para-unidades-com-alto-consumo"
  }
] as const;

export interface HoraCertaStage {
  id: 1 | 2 | 3;
  /** Média mensal mínima (inclusive), em kWh. */
  minAverageKwh: number;
  /** Início da cobrança da etapa, AAAA-MM. */
  startsAt: string;
  /** Unidades estimadas na etapa (Agência Brasil). */
  approxUnits: string;
}

export const HORA_CERTA_STAGES: readonly HoraCertaStage[] = [
  { id: 1, minAverageKwh: 1800, startsAt: "2028-04", approxUnits: "cerca de 1 milhão de unidades" },
  { id: 2, minAverageKwh: 1000, startsAt: "2029-04", approxUnits: "cerca de 1,1 milhão de unidades" },
  { id: 3, minAverageKwh: 500, startsAt: "2031-04", approxUnits: "cerca de 3,6 milhões de unidades" }
];

/** Tarifa plana temporária: preço único entre 3,4% e 5,2% acima da convencional, conforme a distribuidora. */
export const FLAT_TARIFF_PREMIUM_RANGE = { min: 3.4, max: 5.2 } as const;
export const FLAT_TARIFF_YEARS = 3;
export const GD1_FLAT_TARIFF_UNTIL = "2045-12-31";

export type HoraCertaConnection = "baixa" | "media-alta";
/** nenhuma · gd1 (pedido até 07/01/2023) · gd2-gd3 (pedido depois) · nova (sistema que ainda vai entrar). */
export type HoraCertaGeneration = "nenhuma" | "gd1" | "gd2-gd3" | "nova";
export type HoraCertaExclusion = "tarifa-social" | "pre-pagamento" | "iluminacao-publica";

export interface HoraCertaInput {
  connection: HoraCertaConnection;
  /** Média mensal dos últimos 12 meses, em kWh. Com geração própria: energia recebida da rede antes dos créditos. */
  averageMonthlyKwh: number;
  /** Só para quem tem geração própria: média mensal injetada na rede, em kWh. */
  averageInjectedKwh?: number;
  socialTariff?: boolean;
  prepaid?: boolean;
  publicLighting?: boolean;
  generation?: HoraCertaGeneration;
}

export type HoraCertaStatus =
  | "entra"
  | "entra-gd-nova"
  | "nao-entra-automaticamente"
  | "excluida"
  | "fora-baixa-tensao"
  | "dados-invalidos";

export interface HoraCertaResult {
  status: HoraCertaStatus;
  /** Etapa de entrada (status "entra"). */
  stage?: HoraCertaStage;
  exclusion?: HoraCertaExclusion;
  /** Média considerada: com geração própria, a maior entre recebida e injetada. */
  consideredAverageKwh?: number;
  /** Se a média que enquadrou foi a da energia injetada. */
  enrolledByInjection?: boolean;
  /** Até quando dá para optar pela tarifa plana temporária (AAAA-MM ou AAAA-MM-DD). */
  flatTariffUntil?: string;
}

function isValidKwh(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function addYears(yearMonth: string, years: number): string {
  const [year, month] = yearMonth.split("-");
  return `${Number(year) + years}-${month}`;
}

/** Diz se e quando a unidade entra na Tarifa Hora Certa, pela regra aprovada. */
export function classifyHoraCerta(input: HoraCertaInput): HoraCertaResult {
  if (!isValidKwh(input.averageMonthlyKwh)) return { status: "dados-invalidos" };
  if (input.averageInjectedKwh !== undefined && !isValidKwh(input.averageInjectedKwh)) {
    return { status: "dados-invalidos" };
  }

  if (input.connection === "media-alta") return { status: "fora-baixa-tensao" };

  if (input.socialTariff) return { status: "excluida", exclusion: "tarifa-social" };
  if (input.prepaid) return { status: "excluida", exclusion: "pre-pagamento" };
  if (input.publicLighting) return { status: "excluida", exclusion: "iluminacao-publica" };

  const generation = input.generation ?? "nenhuma";
  if (generation === "nova") return { status: "entra-gd-nova" };

  const injected = generation === "nenhuma" ? 0 : input.averageInjectedKwh ?? 0;
  const consideredAverageKwh = Math.max(input.averageMonthlyKwh, injected);
  const stage = HORA_CERTA_STAGES.find((candidate) => consideredAverageKwh >= candidate.minAverageKwh);
  if (!stage) return { status: "nao-entra-automaticamente", consideredAverageKwh };

  const enrolledByInjection = injected > input.averageMonthlyKwh && input.averageMonthlyKwh < stage.minAverageKwh;
  return {
    status: "entra",
    stage,
    consideredAverageKwh,
    enrolledByInjection,
    flatTariffUntil: generation === "gd1" ? GD1_FLAT_TARIFF_UNTIL : addYears(stage.startsAt, FLAT_TARIFF_YEARS)
  };
}

/**
 * Lê um consumo digitado no padrão brasileiro: "1.200", "1200", "1.250,5" ou "980,75".
 * Devolve NaN quando o texto não é um número.
 */
export function parseKwhInput(raw: string): number {
  const text = raw.replace(/\s|kwh/gi, "");
  if (!text) return Number.NaN;
  let normalized = text;
  if (text.includes(",")) normalized = text.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) normalized = text.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

/** Média simples dos meses informados (ignora campos vazios). */
export function averageOfMonths(values: readonly number[]): number | null {
  const valid = values.filter((value) => Number.isFinite(value) && value >= 0);
  if (valid.length === 0) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro"
] as const;

/** "2029-04" → "abril de 2029"; "2045-12-31" → "31 de dezembro de 2045". */
export function formatHoraCertaDate(value: string): string {
  const [year, month, day] = value.split("-");
  const monthName = MONTHS_PT[Number(month) - 1] ?? month;
  return day ? `${Number(day)} de ${monthName} de ${year}` : `${monthName} de ${year}`;
}
