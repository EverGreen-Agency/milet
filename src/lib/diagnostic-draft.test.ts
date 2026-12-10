import { describe, expect, it } from "vitest";
import {
  DIAGNOSTIC_DRAFT_KEY,
  DIAGNOSTIC_DRAFT_TTL_MS,
  clearDiagnosticDraft,
  isSampleInvoice,
  loadDiagnosticDraft,
  saveDiagnosticDraft,
  type DiagnosticDraft,
  type DraftStorage
} from "./diagnostic-draft";

function memoryStorage(initial: Record<string, string> = {}): DraftStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key]! : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    }
  };
}

const DRAFT: Omit<DiagnosticDraft, "version" | "savedAt"> = {
  step: 1,
  maxStep: 2,
  lead: { name: "Ana", email: "ana@empresa.com.br" },
  invoice: { consumptionKwh: 5200, total: 4300, period: "2026-10", extractionSource: "gemini" }
};

describe("diagnostic-draft", () => {
  it("saves and restores a draft within the TTL", () => {
    const storage = memoryStorage();
    expect(saveDiagnosticDraft(storage, DRAFT, 1_000)).toBe(true);

    const restored = loadDiagnosticDraft(storage, 1_000 + DIAGNOSTIC_DRAFT_TTL_MS - 1);
    expect(restored).toEqual({ ...DRAFT, version: 1, savedAt: 1_000 });
  });

  it("drops expired, malformed or foreign-version drafts", () => {
    const expired = memoryStorage();
    saveDiagnosticDraft(expired, DRAFT, 0);
    expect(loadDiagnosticDraft(expired, DIAGNOSTIC_DRAFT_TTL_MS + 1)).toBeNull();
    expect(expired.data[DIAGNOSTIC_DRAFT_KEY]).toBeUndefined();

    const malformed = memoryStorage({ [DIAGNOSTIC_DRAFT_KEY]: "{not json" });
    expect(loadDiagnosticDraft(malformed, 0)).toBeNull();
    expect(malformed.data[DIAGNOSTIC_DRAFT_KEY]).toBeUndefined();

    const wrongShape = memoryStorage({
      [DIAGNOSTIC_DRAFT_KEY]: JSON.stringify({ version: 2, savedAt: 0, step: 1, maxStep: 1, lead: {}, invoice: {} })
    });
    expect(loadDiagnosticDraft(wrongShape, 0)).toBeNull();

    const badStep = memoryStorage({
      [DIAGNOSTIC_DRAFT_KEY]: JSON.stringify({ version: 1, savedAt: 0, step: 9, maxStep: 9, lead: {}, invoice: {} })
    });
    expect(loadDiagnosticDraft(badStep, 0)).toBeNull();

    const nullPayload = memoryStorage({ [DIAGNOSTIC_DRAFT_KEY]: "null" });
    expect(loadDiagnosticDraft(nullPayload, 0)).toBeNull();

    expect(loadDiagnosticDraft(memoryStorage(), 0)).toBeNull();
  });

  it("never lets sample invoices leak into a stored draft", () => {
    const storage = memoryStorage();
    saveDiagnosticDraft(
      storage,
      {
        ...DRAFT,
        step: 4,
        maxStep: 4,
        invoice: { consumptionKwh: 12480, total: 10920, period: "2026-08", extractionSource: "fixture-pme-a4" }
      },
      0
    );
    const restored = loadDiagnosticDraft(storage, 0);
    // Sem fatura real, a retomada volta para a etapa de envio da fatura (a primeira).
    expect(restored?.invoice).toBeNull();
    expect(restored?.step).toBe(0);
    expect(restored?.maxStep).toBe(0);
    expect(restored?.lead).toEqual(DRAFT.lead);
  });

  it("clears drafts and survives storage that throws (private mode, quota)", () => {
    const storage = memoryStorage();
    saveDiagnosticDraft(storage, DRAFT, 0);
    clearDiagnosticDraft(storage);
    expect(storage.data[DIAGNOSTIC_DRAFT_KEY]).toBeUndefined();

    const broken: DraftStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      }
    };
    expect(saveDiagnosticDraft(broken, DRAFT, 0)).toBe(false);
    expect(loadDiagnosticDraft(broken, 0)).toBeNull();
    expect(() => clearDiagnosticDraft(broken)).not.toThrow();
    expect(saveDiagnosticDraft(null, DRAFT, 0)).toBe(false);
    expect(loadDiagnosticDraft(null, 0)).toBeNull();
    expect(() => clearDiagnosticDraft(null)).not.toThrow();
  });

  it("flags sample invoices by extraction source", () => {
    expect(isSampleInvoice({ extractionSource: "fixture-home-b1" })).toBe(true);
    expect(isSampleInvoice({ extractionSource: "gemini-3.5-flash-lite" })).toBe(false);
    expect(isSampleInvoice({ extractionSource: "manual" })).toBe(false);
    expect(isSampleInvoice({})).toBe(false);
    expect(isSampleInvoice(null)).toBe(false);
  });
});
