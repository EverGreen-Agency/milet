import { describe, it, expect } from "vitest";
import {
  calculateBaseline,
  normalizeProposal,
  rankProposals,
  validateInvoice,
  evaluateEligibility,
  formatCurrencyBRL,
  sanitizeAndCheckExtractedInvoice,
  buildDynamicProposalsForInvoice,
  normalizeInvoicePeriod,
  type InvoiceInput,
  type ProposalInput,
  type BaselineComponents
} from "./energy-engine";

describe("Feature: Energy Baseline Calculation and Diagnostics Engine", () => {
  describe("Rule: Invoice intake must be strictly validated before processing", () => {
    it("Scenario: Valid invoice intake passes with zero errors", () => {
      // Given: A valid invoice with positive consumption, total, and period
      const invoice: InvoiceInput = {
        consumptionKwh: 12480,
        total: 10920,
        period: "2026-08",
        distributor: "Cemig",
        contractedDemandKw: 75,
        voltageGroup: "A4"
      };

      // When: The invoice validation runs
      const errors = validateInvoice(invoice);

      // Then: No validation errors are returned
      expect(errors).toEqual({});
      expect(Object.keys(errors).length).toBe(0);
    });

    it("Scenario: Invoice with missing or invalid metrics returns specific actionable errors", () => {
      // Given: An incomplete invoice with non-positive values
      const invalidInvoice: InvoiceInput = {
        consumptionKwh: 0,
        total: -10,
        period: "",
        distributor: ""
      };

      // When: The invoice validation runs
      const errors = validateInvoice(invalidInvoice);

      // Then: Errors for consumption, total, and period are reported
      expect(errors.consumptionKwh).toBe("Informe o consumo do período.");
      expect(errors.total).toBe("Informe o valor total da fatura.");
      expect(errors.period).toBe("Informe o período de referência.");
    });
  });

  describe("Rule: Invoice reference month is normalized to AAAA-MM", () => {
    it("Scenario: Accept AAAA-MM and convert MM/AAAA, MM-AAAA and month names; drop anything else", () => {
      expect(normalizeInvoicePeriod("2026-08")).toBe("2026-08");
      expect(normalizeInvoicePeriod(" 08/2026 ")).toBe("2026-08");
      expect(normalizeInvoicePeriod("8/2026")).toBe("2026-08");
      expect(normalizeInvoicePeriod("08-2026")).toBe("2026-08");
      expect(normalizeInvoicePeriod("AGO/2026")).toBe("2026-08");
      expect(normalizeInvoicePeriod("março 2026")).toBe("2026-03");
      expect(normalizeInvoicePeriod("2026-13")).toBe("");
      expect(normalizeInvoicePeriod("13/2026")).toBe("");
      expect(normalizeInvoicePeriod("xyz/2026")).toBe("");
      expect(normalizeInvoicePeriod("ontem")).toBe("");
      expect(normalizeInvoicePeriod(undefined)).toBe("");
      expect(normalizeInvoicePeriod(202608)).toBe("");
    });
  });

  describe("Rule: Baseline accurately aggregates all bill components", () => {
    it("Scenario: Baseline total is the exact sum of energy, distribution, taxes, and flags", () => {
      // Given: Decomposed bill components
      const components: BaselineComponents = {
        energy: 5360,
        distribution: 3100,
        taxes: 2040,
        flags: 420
      };

      // When: Baseline is calculated
      const total = calculateBaseline(components);

      // Then: The total equals 10920 BRL
      expect(total).toBe(10920);
    });

    it("Scenario: Baseline safely handles empty or zero components", () => {
      // Given: Incomplete components
      const components: BaselineComponents = {
        energy: 1000
      };

      // When: Baseline is calculated
      const total = calculateBaseline(components);

      // Then: It returns only the non-null component
      expect(total).toBe(1000);
    });
  });

  describe("Rule: Proposals must disclose all-in monthly costs including Milet service and taxes", () => {
    it("Scenario: Proposal normalization computes net savings and percentage versus baseline", () => {
      // Given: A baseline total of 10920 and a supplier proposal with transparent breakdown
      const baselineTotal = 10920;
      const proposal: ProposalInput = {
        id: "PROP-ALVORADA-01",
        supplier: "Alvorada Energia",
        route: "Mercado livre",
        termMonths: 36,
        renewable: "Incentivada 50%",
        adjustment: "IPCA anual",
        risk: "Médio",
        missing: [],
        costs: {
          residualBill: 2940,
          supplier: 4990,
          miletService: 190,
          taxes: 1600,
          financing: 0
        },
        remuneration: "R$ 190/mês de serviço Milet, já incluídos no total."
      };

      // When: Proposal is normalized
      const normalized = normalizeProposal(proposal, baselineTotal);

      // Then: Total is 9720 and monthly saving is 1200 with ~10.98% reduction
      expect(normalized.total).toBe(9720);
      expect(normalized.monthlySaving).toBe(1200);
      expect(normalized.savingPercent).toBeCloseTo(10.989, 2);
    });

    it("Scenario: Proposal with zero baseline calculates zero saving percentage gracefully", () => {
      // Given: A proposal evaluated against a zero baseline
      const proposal: ProposalInput = {
        id: "PROP-ZERO",
        supplier: "Test",
        route: "Mercado livre",
        termMonths: 12,
        renewable: "Solar",
        adjustment: "IPCA",
        risk: "Baixo",
        missing: [],
        costs: { supplier: 1000 },
        remuneration: "Sem comissão"
      };

      // When: Normalized with zero baseline
      const normalized = normalizeProposal(proposal, 0);

      // Then: Saving percentage is safely 0
      expect(normalized.savingPercent).toBe(0);
      expect(normalized.monthlySaving).toBe(-1000);
    });
  });

  describe("Rule: Proposals are ranked by lowest all-in cost for the consumer", () => {
    it("Scenario: Multiple proposals are sorted from lowest to highest total cost", () => {
      // Given: Two proposals with different total costs
      const baselineTotal = 10920;
      const propA: ProposalInput = {
        id: "PROP-A",
        supplier: "Fornecedor A",
        route: "Mercado livre",
        termMonths: 24,
        renewable: "Padrão",
        adjustment: "IPCA",
        risk: "Médio",
        missing: [],
        costs: { supplier: 6000, residualBill: 3000 },
        remuneration: "Transparente"
      };
      const propB: ProposalInput = {
        id: "PROP-B",
        supplier: "Fornecedor B",
        route: "Mercado livre",
        termMonths: 24,
        renewable: "Solar",
        adjustment: "IPCA",
        risk: "Baixo",
        missing: [],
        costs: { supplier: 4000, residualBill: 3000 },
        remuneration: "Transparente"
      };

      // When: Proposals are ranked
      const ranked = rankProposals([propA, propB], baselineTotal);

      // Then: Prop B is Rank 1 and Prop A is Rank 2
      expect(ranked[0]?.id).toBe("PROP-B");
      expect(ranked[0]?.rank).toBe(1);
      expect(ranked[1]?.id).toBe("PROP-A");
      expect(ranked[1]?.rank).toBe(2);
    });
  });

  describe("Rule: Regulatory and technical eligibility routes are properly evaluated", () => {
    it("Scenario: A4 unit with contracted demand >= 30kW is eligible for Free Market Retail", () => {
      // Given: An A4 voltage group unit
      const invoice: InvoiceInput = {
        consumptionKwh: 15000,
        total: 12000,
        period: "2026-08",
        distributor: "Cemig",
        voltageGroup: "A4",
        contractedDemandKw: 75
      };

      // When: Eligibility is evaluated
      const routes = evaluateEligibility(invoice);

      // Then: Free market is eligible
      const freeMarket = routes.find((r) => r.route === "Mercado livre varejista");
      expect(freeMarket?.status).toBe("eligible");
    });

    it("Scenario: Low voltage B1 unit is routed to Distributed Generation (GD) instead of Free Market", () => {
      // Given: A low-voltage residential/small commercial unit (Group B)
      const invoice: InvoiceInput = {
        consumptionKwh: 1200,
        total: 1100,
        period: "2026-08",
        distributor: "Enel",
        voltageGroup: "B1"
      };

      // When: Eligibility is evaluated
      const routes = evaluateEligibility(invoice);

      // Then: Free market is ineligible and GD is eligible
      const freeMarket = routes.find((r) => r.route === "Mercado livre varejista");
      const gd = routes.find((r) => r.route === "Geração compartilhada (GD)");
      expect(freeMarket?.status).toBe("ineligible");
      expect(gd?.status).toBe("eligible");
    });

    it("Scenario: Invoice without specified voltageGroup but with demand >= 30kW qualifies for Free Market", () => {
      // Given: An invoice without voltageGroup but high contracted demand
      const invoice: InvoiceInput = {
        consumptionKwh: 14000,
        total: 11500,
        period: "2026-08",
        contractedDemandKw: 50
      };

      // When: Eligibility is evaluated
      const routes = evaluateEligibility(invoice);

      // Then: High demand qualifies for Free Market
      const freeMarket = routes.find((r) => r.route === "Mercado livre varejista");
      expect(freeMarket?.status).toBe("eligible");
    });

    it("Scenario: Invoice without voltageGroup and without demand routes to Group B", () => {
      // Given: An invoice with no voltageGroup or demand
      const invoice: InvoiceInput = {
        consumptionKwh: 800,
        total: 750,
        period: "2026-08"
      };

      // When: Eligibility is evaluated
      const routes = evaluateEligibility(invoice);

      // Then: Routes to GD
      const gd = routes.find((r) => r.route === "Geração compartilhada (GD)");
      expect(gd?.status).toBe("eligible");
    });
  });

  describe("Rule: Currency formatting follows Brazilian Real standards", () => {
    it("Scenario: Formats number into BRL currency string without decimal cents", () => {
      // Given: A monetary numeric value
      const value = 10920;

      // When: Formatted as BRL
      const formatted = formatCurrencyBRL(value);

      // Then: Contains R$ and the thousand separator
      expect(formatted).toMatch(/R\$\s?10\.920/);
    });
  });

  describe("Rule: Extracted OCR invoices must pass deterministic sanity checks", () => {
    it("Scenario: Normalizes valid A4 invoice and flags anomalous implied rate or missing demand", () => {
      const missingDemand = sanitizeAndCheckExtractedInvoice({
        distributor: "Cemig",
        period: "2026-08",
        consumptionKwh: 12000,
        total: 10000,
        voltageGroup: "a4",
        contractedDemandKw: 0,
        confidence: 0.95
      });
      expect(missingDemand.valid).toBe(true);
      expect(missingDemand.invoice?.voltageGroup).toBe("A4");
      expect(missingDemand.warnings).toHaveLength(1);
      expect(missingDemand.invoice?.confidence).toBe(0.75);

      const weirdRate = sanitizeAndCheckExtractedInvoice({
        distributor: "Enel SP",
        period: "invalido",
        consumptionKwh: 1000,
        total: 5000,
        voltageGroup: "B3",
        contractedDemandKw: 50,
        tariffFlag: "Vermelha",
        tariffModality: "Convencional",
        confidence: 0.6
      });
      expect(weirdRate.valid).toBe(true);
      expect(weirdRate.invoice?.contractedDemandKw).toBe(0);
      expect(weirdRate.invoice?.period).toMatch(/^\d{4}-\d{2}$/);
      expect(weirdRate.invoice?.tariffFlag).toBe("Vermelha");
      expect(weirdRate.invoice?.tariffModality).toBe("Convencional");
      expect(weirdRate.invoice?.confidence).toBe(0.6);
      expect(weirdRate.warnings[0]).toMatch(/Tarifa média implícita atípica/);

      const defaultsFallback = sanitizeAndCheckExtractedInvoice({
        distributor: "Light",
        consumptionKwh: 10000,
        total: 9000,
        voltageGroup: "ZZ",
        contractedDemandKw: -5
      });
      expect(defaultsFallback.valid).toBe(true);
      expect(defaultsFallback.invoice?.voltageGroup).toBe("A4");
      expect(defaultsFallback.invoice?.confidence).toBe(0.75);

      const nonStringDistributor = sanitizeAndCheckExtractedInvoice({
        distributor: 123,
        consumptionKwh: 1000,
        total: 900,
        period: 202608,
        voltageGroup: 4
      });
      expect(nonStringDistributor.valid).toBe(false);

      expect(sanitizeAndCheckExtractedInvoice(null).valid).toBe(false);
      expect(sanitizeAndCheckExtractedInvoice({ distributor: "", consumptionKwh: 0, total: 100 }).valid).toBe(false);
    });
  });

  describe("Rule: Dynamic proposals scale proportionally with the real invoice", () => {
    it("Scenario: Group A generates ACL + GD scenarios proportional to total, while Group B routes to GD", () => {
      const groupA = buildDynamicProposalsForInvoice({
        consumptionKwh: 40000,
        total: 35000,
        period: "2026-08",
        distributor: "CPFL",
        voltageGroup: "A4",
        contractedDemandKw: 160
      });
      expect(groupA.length).toBe(3);
      expect(groupA[0]!.total).toBeLessThan(35000);
      expect(groupA[0]!.monthlySaving).toBeGreaterThan(0);

      const groupADefaults = buildDynamicProposalsForInvoice({
        consumptionKwh: 0,
        total: 0,
        period: "2026-08"
      });
      expect(groupADefaults.length).toBe(3);

      const groupAByDemand = buildDynamicProposalsForInvoice({
        consumptionKwh: 15000,
        total: 12000,
        period: "2026-08",
        voltageGroup: "B3",
        contractedDemandKw: 45
      });
      expect(groupAByDemand.length).toBe(3);

      const groupBNoDemand = buildDynamicProposalsForInvoice({
        consumptionKwh: 1200,
        total: 1100,
        period: "2026-08",
        voltageGroup: "B1"
      });
      expect(groupBNoDemand.length).toBe(1);

      const groupB = buildDynamicProposalsForInvoice({
        consumptionKwh: 2000,
        total: 1900,
        period: "2026-08",
        distributor: "Enel",
        voltageGroup: "B3",
        contractedDemandKw: 0
      });
      expect(groupB.length).toBe(1);
      expect(groupB[0]!.route).toBe("GD assinatura");
      expect(groupB[0]!.monthlySaving).toBeGreaterThan(0);
    });
  });
});

