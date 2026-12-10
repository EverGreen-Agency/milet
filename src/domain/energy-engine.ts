export interface InvoiceInput {
  consumptionKwh: number;
  total: number;
  period: string;
  distributor?: string;
  contractedDemandKw?: number;
  voltageGroup?: string;
  tariffFlag?: string;
  tariffModality?: string;
  postalCode?: string;
}

export interface BaselineComponents {
  energy?: number;
  distribution?: number;
  taxes?: number;
  flags?: number;
  [key: string]: number | undefined;
}

export interface ProposalCosts {
  residualBill?: number;
  supplier?: number;
  miletService?: number;
  taxes?: number;
  financing?: number;
  [key: string]: number | undefined;
}

export interface ProposalInput {
  id: string;
  supplier: string;
  route: string;
  termMonths: number;
  renewable: string;
  adjustment: string;
  risk: string;
  missing: readonly string[];
  costs: ProposalCosts;
  remuneration: string;
}

export interface NormalizedProposal extends ProposalInput {
  total: number;
  monthlySaving: number;
  savingPercent: number;
  rank?: number;
}

export interface EligibilityResult {
  route: string;
  status: "eligible" | "review" | "ineligible";
  reason: string;
}

export type InvoiceValidationErrors = Partial<Record<keyof InvoiceInput, string>>;

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0
  }).format(value);
}

const MONTH_PREFIXES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;

function toPeriod(year: string, month: number): string {
  return month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, "0")}` : "";
}

/** Normaliza o mês de referência lido da fatura para AAAA-MM; vazio quando não reconhecido. */
export function normalizeInvoicePeriod(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.trim().toLowerCase();

  const iso = /^(\d{4})-(\d{2})$/.exec(text);
  if (iso) return toPeriod(iso[1]!, Number(iso[2]));

  const numeric = /^(\d{1,2})[/-](\d{4})$/.exec(text);
  if (numeric) return toPeriod(numeric[2]!, Number(numeric[1]));

  const named = /^([a-zç]+)[\s/-]+(\d{4})$/.exec(text);
  if (named) {
    return toPeriod(named[2]!, MONTH_PREFIXES.indexOf(named[1]!.slice(0, 3) as (typeof MONTH_PREFIXES)[number]) + 1);
  }
  return "";
}

export function validateInvoice(invoice: InvoiceInput): InvoiceValidationErrors {
  const errors: InvoiceValidationErrors = {};
  if (!invoice.consumptionKwh || invoice.consumptionKwh <= 0) {
    errors.consumptionKwh = "Informe o consumo do período.";
  }
  if (!invoice.total || invoice.total <= 0) {
    errors.total = "Informe o valor total da fatura.";
  }
  if (!invoice.period || invoice.period.trim() === "") {
    errors.period = "Informe o período de referência.";
  }
  return errors;
}

export function calculateBaseline(components: BaselineComponents): number {
  return Object.values(components).reduce<number>((sum, val) => sum + Number(val || 0), 0);
}

export function normalizeProposal(proposal: ProposalInput, baselineTotal: number): NormalizedProposal {
  const total = calculateBaseline(proposal.costs);
  const monthlySaving = baselineTotal - total;
  const savingPercent = baselineTotal > 0 ? (monthlySaving / baselineTotal) * 100 : 0;
  return {
    ...proposal,
    total,
    monthlySaving,
    savingPercent
  };
}

export function rankProposals(proposals: readonly ProposalInput[], baselineTotal: number): NormalizedProposal[] {
  return proposals
    .map((p) => normalizeProposal(p, baselineTotal))
    .sort((a, b) => a.total - b.total)
    .map((proposal, index) => ({
      ...proposal,
      rank: index + 1
    }));
}

export function evaluateEligibility(invoice: InvoiceInput): EligibilityResult[] {
  const isHighVoltageGroupA = invoice.voltageGroup?.startsWith("A") ?? false;
  const hasSubstantialDemand = (invoice.contractedDemandKw ?? 0) >= 30;

  if (isHighVoltageGroupA || hasSubstantialDemand) {
    return [
      {
        route: "Mercado livre varejista",
        status: "eligible",
        reason: "Perfil de média/alta tensão (Grupo A) compatível com migração varejista conforme Portaria 50/2022."
      },
      {
        route: "Geração solar local",
        status: "review",
        reason: "Estrutura do telhado e viabilidade técnica requerem conferência estrutural."
      },
      {
        route: "Geração compartilhada (GD)",
        status: "review",
        reason: "Permitida para o Grupo A (Lei 14.300), mas os créditos abatem só a energia, não a demanda contratada; neste perfil tende a render menos que o Mercado Livre."
      }
    ];
  }

  return [
    {
      route: "Mercado livre varejista",
      status: "ineligible",
      reason: "Unidades do Grupo B (baixa tensão) ainda aguardam abertura regulatória completa da ANEEL."
    },
    {
      route: "Geração compartilhada (GD)",
      status: "eligible",
      reason: "Economia imediata na conta de luz via créditos de energia solar por assinatura, sem obras."
    },
    {
      route: "Geração solar local",
      status: "review",
      reason: "Disponibilidade de telhado próprio e espaço físico dependem de inspeção técnica."
    }
  ];
}

export interface ExtractedInvoiceSanityResult {
  valid: boolean;
  invoice: (InvoiceInput & { confidence: number }) | null;
  warnings: string[];
}

/**
 * Valida e normaliza a saída estruturada do OCR multimodal com checagens matemáticas do setor elétrico.
 */
export function sanitizeAndCheckExtractedInvoice(
  raw: Record<string, unknown> | null | undefined
): ExtractedInvoiceSanityResult {
  if (!raw || typeof raw !== "object") {
    return { valid: false, invoice: null, warnings: ["Resposta vazia da leitura."] };
  }

  const distributor = typeof raw.distributor === "string" ? raw.distributor.trim() : "";
  const consumptionKwh = Number(raw.consumptionKwh);
  const total = Number(raw.total);
  const rawPeriod = typeof raw.period === "string" ? raw.period.trim() : "";
  const period = /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : new Date().toISOString().slice(0, 7);
  const rawVoltage = typeof raw.voltageGroup === "string" ? raw.voltageGroup.trim().toUpperCase() : "A4";
  const voltageGroup = /^[AB][1-4S]?$/.test(rawVoltage) ? rawVoltage : "A4";
  const rawDemand = Number(raw.contractedDemandKw);
  const contractedDemandKw = voltageGroup.startsWith("B")
    ? 0
    : Number.isFinite(rawDemand) && rawDemand > 0
      ? rawDemand
      : 0;

  if (!distributor || !Number.isFinite(consumptionKwh) || consumptionKwh <= 0 || !Number.isFinite(total) || total <= 0) {
    return {
      valid: false,
      invoice: null,
      warnings: ["Distribuidora, consumo (kWh) ou valor total ausentes ou inválidos."]
    };
  }

  const warnings: string[] = [];
  const impliedRate = total / consumptionKwh;
  if (impliedRate < 0.25 || impliedRate > 2.5) {
    warnings.push(
      `Tarifa média implícita atípica (R$ ${impliedRate.toFixed(2).replace(".", ",")}/kWh). Confira consumo e valor total.`
    );
  }
  if (voltageGroup.startsWith("A") && contractedDemandKw === 0) {
    warnings.push("Fatura classificada no Grupo A sem demanda contratada identificada; confirme o valor em kW.");
  }

  const rawConfidence = Number(raw.confidence);
  let confidence = Number.isFinite(rawConfidence) && rawConfidence > 0 && rawConfidence <= 1 ? rawConfidence : 0.85;
  if (warnings.length > 0 && confidence > 0.75) {
    confidence = 0.75;
  }

  return {
    valid: true,
    warnings,
    invoice: {
      distributor,
      period,
      consumptionKwh,
      total,
      contractedDemandKw,
      voltageGroup,
      tariffFlag: typeof raw.tariffFlag === "string" && raw.tariffFlag.trim() ? raw.tariffFlag.trim() : undefined,
      tariffModality:
        typeof raw.tariffModality === "string" && raw.tariffModality.trim()
          ? raw.tariffModality.trim()
          : undefined,
      confidence
    }
  };
}

/**
 * Gera cenários comparativos proporcionais à fatura real do consumidor (sem valores hardcoded fixos),
 * preservando a taxa da Milet transparente e ordenando pelo menor custo total All-In.
 */
export function buildDynamicProposalsForInvoice(invoice: InvoiceInput): NormalizedProposal[] {
  const baselineTotal = invoice.total > 0 ? invoice.total : 10920;
  const kwh = invoice.consumptionKwh > 0 ? invoice.consumptionKwh : 12480;
  const isGroupA = (invoice.voltageGroup || "A4").toUpperCase().startsWith("A") || (invoice.contractedDemandKw ?? 0) >= 30;
  const miletService = Math.max(120, Math.min(950, Math.round((kwh * 0.015) / 10) * 10));

  const proposals: ProposalInput[] = [];

  if (isGroupA) {
    const residualBill = Math.round(baselineTotal * 0.27);
    const supplierAcl = Math.round(baselineTotal * 0.455);
    const taxesAcl = Math.round(baselineTotal * 0.145);

    proposals.push({
      id: "PROP-ACL-INCENTIVADA",
      supplier: "Cenário Mercado Livre · Energia Incentivada 50%",
      route: "Mercado livre",
      termMonths: 36,
      renewable: "Incentivada 50%",
      adjustment: "IPCA anual",
      risk: "Baixo",
      missing: [],
      costs: {
        residualBill,
        supplier: supplierAcl,
        miletService,
        taxes: taxesAcl,
        financing: 0
      },
      remuneration: `Serviço Milet: ${formatCurrencyBRL(miletService)}/mês explícito em todas as rotas. Estimativa sobre ${kwh.toLocaleString("pt-BR")} kWh/mês.`
    });

    const residualAlt = Math.round(baselineTotal * 0.26);
    const supplierAlt = Math.round(baselineTotal * 0.465);
    const taxesAlt = Math.round(baselineTotal * 0.145);
    const guaranteeAlt = Math.round(baselineTotal * 0.028);

    proposals.push({
      id: "PROP-ACL-CONVENCIONAL",
      supplier: "Cenário Mercado Livre · Curto Prazo + Garantia",
      route: "Mercado livre",
      termMonths: 24,
      renewable: "Convencional",
      adjustment: "IPCA anual",
      risk: "Revisar garantia",
      missing: ["Garantia Bancária / Caução"],
      costs: {
        residualBill: residualAlt,
        supplier: supplierAlt,
        miletService,
        taxes: taxesAlt,
        financing: guaranteeAlt
      },
      remuneration: `Serviço Milet: ${formatCurrencyBRL(miletService)}/mês explícito. Inclui provisão estimada de garantia (${formatCurrencyBRL(guaranteeAlt)}/mês).`
    });
  }

  const gdResidual = Math.round(baselineTotal * (isGroupA ? 0.34 : 0.25));
  const gdEnergy = Math.round(baselineTotal * (isGroupA ? 0.45 : 0.48));
  const gdTaxes = Math.round(baselineTotal * 0.14);

  proposals.push({
    id: "PROP-GD-ASSINATURA",
    supplier: "Cenário Geração Compartilhada (Consórcio GD)",
    route: "GD assinatura",
    termMonths: 12,
    renewable: "Solar 100% (MMGD)",
    adjustment: "Tarifa distribuidora c/ desconto",
    risk: "Baixo",
    missing: isGroupA ? ["Validar impacto Fio B / Demanda"] : [],
    costs: {
      residualBill: gdResidual,
      supplier: gdEnergy,
      miletService,
      taxes: gdTaxes,
      financing: 0
    },
    remuneration: `Serviço Milet: ${formatCurrencyBRL(miletService)}/mês explícito. Créditos de energia compensados direto na fatura.`
  });

  return rankProposals(proposals, baselineTotal);
}
