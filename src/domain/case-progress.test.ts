import { describe, expect, it } from "vitest";
import { CASE_PROGRESS_STEPS, describeCaseProgress } from "./case-progress";

describe("Feature: Case progress shown to the consumer", () => {
  it("Scenario: Map each concierge stage to a plain-language step with done/current/pending states", () => {
    const progress = describeCaseProgress("Em Cotação (RFQ)");
    expect(progress.map((s) => s.state)).toEqual(["done", "done", "current", "pending", "pending"]);
    expect(progress[2]!.title).toBe("Cotando com parceiros");
    expect(progress.every((s) => !/RFQ|OCR|Autopilot|Triagem/.test(s.title + s.detail))).toBe(true);
  });

  it("Scenario: Unknown or missing stages fall back to the first step", () => {
    expect(describeCaseProgress(undefined)[0]!.state).toBe("current");
    expect(describeCaseProgress("Qualquer coisa")[0]!.state).toBe("current");
  });

  it("Scenario: The final stage marks every earlier step as done", () => {
    const progress = describeCaseProgress("Ativo / Autopilot");
    expect(progress.slice(0, -1).every((s) => s.state === "done")).toBe(true);
    expect(progress.at(-1)!.state).toBe("current");
    expect(CASE_PROGRESS_STEPS).toHaveLength(5);
  });
});
