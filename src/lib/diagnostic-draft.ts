// Rascunho do diagnóstico guardado no próprio navegador do usuário.
// Caso típico: no celular, a pessoa sai para o app da distribuidora para baixar a fatura
// e volta; sem rascunho, a aba recarrega e ela recomeça do zero.
// O rascunho expira em 7 dias e é apagado ao enviar o diagnóstico ou ao recomeçar.

export const DIAGNOSTIC_DRAFT_KEY = "milet:diagnostico:rascunho";
export const DIAGNOSTIC_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DRAFT_VERSION = 1;
const LAST_STEP = 4;
const INVOICE_UPLOAD_STEP = 0;

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DiagnosticDraft<Lead = Record<string, unknown>, Invoice = Record<string, unknown>> {
  version: number;
  savedAt: number;
  step: number;
  maxStep: number;
  lead: Lead;
  /** null quando não há fatura real (nenhuma ou apenas exemplo de demonstração). */
  invoice: Invoice | null;
}

export function isSampleInvoice(invoice: { extractionSource?: string } | null | undefined): boolean {
  return Boolean(invoice?.extractionSource?.startsWith("fixture"));
}

function isStep(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= LAST_STEP;
}

export function saveDiagnosticDraft<Lead, Invoice extends { extractionSource?: string }>(
  storage: DraftStorage | null,
  draft: Omit<DiagnosticDraft<Lead, Invoice>, "version" | "savedAt">,
  now: number = Date.now()
): boolean {
  if (!storage) return false;
  const realInvoice = draft.invoice && !isSampleInvoice(draft.invoice) ? draft.invoice : null;
  const payload: DiagnosticDraft<Lead, Invoice> = {
    version: DRAFT_VERSION,
    savedAt: now,
    step: realInvoice ? draft.step : Math.min(draft.step, INVOICE_UPLOAD_STEP),
    maxStep: realInvoice ? draft.maxStep : Math.min(draft.maxStep, INVOICE_UPLOAD_STEP),
    lead: draft.lead,
    invoice: realInvoice
  };
  try {
    storage.setItem(DIAGNOSTIC_DRAFT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDiagnosticDraft(storage: DraftStorage | null): void {
  try {
    storage?.removeItem(DIAGNOSTIC_DRAFT_KEY);
  } catch {
    // Armazenamento indisponível (modo privado): nada a limpar.
  }
}

export function loadDiagnosticDraft<Lead = Record<string, unknown>, Invoice = Record<string, unknown>>(
  storage: DraftStorage | null,
  now: number = Date.now()
): DiagnosticDraft<Lead, Invoice> | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(DIAGNOSTIC_DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  let parsed: Partial<DiagnosticDraft<Lead, Invoice>> | null;
  try {
    parsed = JSON.parse(raw) as Partial<DiagnosticDraft<Lead, Invoice>> | null;
  } catch {
    clearDiagnosticDraft(storage);
    return null;
  }

  const valid =
    parsed !== null &&
    typeof parsed === "object" &&
    parsed.version === DRAFT_VERSION &&
    typeof parsed.savedAt === "number" &&
    isStep(parsed.step) &&
    isStep(parsed.maxStep) &&
    typeof parsed.lead === "object" &&
    parsed.lead !== null;

  if (!valid || now - parsed!.savedAt! > DIAGNOSTIC_DRAFT_TTL_MS) {
    clearDiagnosticDraft(storage);
    return null;
  }

  return parsed as DiagnosticDraft<Lead, Invoice>;
}
