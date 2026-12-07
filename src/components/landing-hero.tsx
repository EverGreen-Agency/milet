"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Lightning,
  Buildings,
  HouseLine,
  ShieldCheck,
  CheckCircle,
  ArrowRight,
  FileArrowUp,
  Receipt,
  Sparkle,
  SolarPanel
} from "@phosphor-icons/react";
import {
  calculateBaseline,
  normalizeProposal,
  formatCurrencyBRL,
  evaluateEligibility,
  type InvoiceInput,
  type ProposalInput
} from "@/domain/energy-engine";
import { PME_VARIANTS, assignPmeVariant, type PmeVariant } from "@/domain/experiments";
import { getValidationSessionId, trackValidationEvent } from "@/lib/experiment-tracking";

interface ProfileData {
  id: string;
  label: string;
  badge: string;
  icon: typeof Buildings;
  description: string;
  invoice: InvoiceInput;
  proposal: ProposalInput;
}

const PROFILES: Record<"pme" | "grupoB", ProfileData> = {
  pme: {
    id: "pme",
    label: "Empresa / PME",
    badge: "Média Tensão (Grupo A)",
    icon: Buildings,
    description: "Padarias, clínicas, indústrias e comércios com demanda contratada (A4/A3a).",
    invoice: {
      consumptionKwh: 12480,
      total: 10920,
      period: "2026-08",
      distributor: "Cemig",
      voltageGroup: "A4",
      contractedDemandKw: 75
    },
    proposal: {
      id: "PROP-PME-01",
      supplier: "Alvorada Energia Varejista",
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
      remuneration: "Serviço Milet: R$ 190/mês, igual em todas as propostas e já incluído no total."
    }
  },
  grupoB: {
    id: "grupoB",
    label: "Grupo B · Baixa Tensão",
    badge: "Baixa Tensão (B1/B3)",
    icon: HouseLine,
    description: "Comércios locais, condomínios e residências via GD Compartilhada ou Solar Própria.",
    invoice: {
      consumptionKwh: 1450,
      total: 1580,
      period: "2026-08",
      distributor: "Light",
      voltageGroup: "B1",
      contractedDemandKw: 0
    },
    proposal: {
      id: "PROP-GB-01",
      supplier: "Consórcio Solar Verde GD",
      route: "Geração compartilhada",
      termMonths: 12,
      renewable: "Solar GD (100%)",
      adjustment: "Acompanha tarifa da distribuidora",
      risk: "Baixo",
      missing: [],
      costs: {
        residualBill: 280,
        supplier: 980,
        miletService: 49,
        taxes: 90,
        financing: 0
      },
      remuneration: "Serviço Milet: R$ 49/mês já embutido no comparativo líquido da fatura."
    }
  }
};

export function LandingHero() {
  const [selectedProfileId, setSelectedProfileId] = useState<"pme" | "grupoB">("pme");
  const activeProfile = PROFILES[selectedProfileId];
  const [variant, setVariant] = useState<PmeVariant>("A");

  useEffect(() => {
    const assigned = assignPmeVariant(getValidationSessionId());
    setVariant(assigned);
    trackValidationEvent("pme_landing_view", assigned);
  }, []);

  const normalized = normalizeProposal(activeProfile.proposal, activeProfile.invoice.total);
  const eligibility = evaluateEligibility(activeProfile.invoice);
  const bestRoute = eligibility.find((e) => e.status === "eligible") ?? eligibility[0]!;
  const copy = PME_VARIANTS[variant];

  return (
    <section className="relative overflow-hidden pt-8 pb-16 md:pt-16 md:pb-24">
      {/* Background ambient lighting */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-[var(--color-milet-amber)]/10 via-[var(--color-milet-copper)]/5 to-transparent blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top announcement pill */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--card)] border border-[var(--border-strong)] text-xs font-medium shadow-xs">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[var(--foreground)]/80">Leitura automática de fatura no ar</span>
            <span className="text-[var(--border-strong)]">|</span>
            <span className="text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-semibold flex items-center gap-1">
              <Sparkle weight="fill" className="w-3.5 h-3.5" />
              Beta assistido
            </span>
          </div>
        </div>

        {/* Main Headline */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[var(--foreground)] leading-[1.15]">
            {copy.headline}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-[var(--foreground)]/70 max-w-2xl mx-auto leading-relaxed">
            {copy.description}
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/diagnostico"
              onClick={() => trackValidationEvent("pme_cta_clicked", variant)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:shadow-lg hover:brightness-105 transition-all duration-200 active:scale-98"
            >
              <FileArrowUp weight="bold" className="w-5 h-5" />
              <span>{copy.cta}</span>
            </Link>
            <a
              href="#como-funciona"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-medium bg-[var(--card)] border border-[var(--border-strong)] text-[var(--foreground)] hover:bg-[var(--background)] transition-all duration-200"
            >
              <span>Como Funciona</span>
              <ArrowRight weight="bold" className="w-4 h-4 text-[var(--foreground)]/60" />
            </a>
          </div>
        </div>

        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-left flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <SolarPanel weight="fill" className="w-3.5 h-3.5" />
                Grupo B · Baixa Tensão aberto
              </p>
              <h2 className="mt-2 font-serif text-xl font-bold text-[var(--foreground)]">Comércios locais, condomínios e residências</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--foreground)]/70">
                Envie sua fatura do Grupo B (B1/B3) para comparar Geração Compartilhada (sem obra) e Usina Solar Própria dimensionada por satélite.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/diagnostico?perfil=grupo-b"
                onClick={() => trackValidationEvent("pme_cta_clicked", variant, { targetGroup: "B" })}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-milet-amber)]"
              >
                <span>Simular meu caso (Grupo B)</span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-left flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
                Parceiros · Comercializadoras & Usinas GD
              </p>
              <h2 className="mt-2 font-serif text-xl font-bold text-[var(--foreground)]">Receba leads qualificados com fatura auditada</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--foreground)]/70">
                Cadastre sua comercializadora varejista ou usina de geração distribuída para responder a RFQs reais após verificação KYC.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/parceiros"
                onClick={() => trackValidationEvent("supplier_loi_requested")}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-milet-amber)]"
              >
                <span>Cadastrar como parceiro</span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </Link>
            </div>
          </section>
        </div>

        {/* Exemplo de diagnóstico (Grupo A e Grupo B) */}
        <div className="max-w-4xl mx-auto mt-12 bg-[var(--card)] rounded-2xl border border-[var(--border)] shadow-sm p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
            <div className="text-left w-full sm:w-auto">
              <span className="text-xs uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
                Exemplo de diagnóstico
              </span>
              <h3 className="font-serif font-bold text-lg text-[var(--foreground)]">
                {selectedProfileId === "pme"
                  ? "Padaria do Grupo A em Belo Horizonte"
                  : "Condomínio / Comércio Grupo B no Rio de Janeiro"}
              </h3>
              <p className="text-xs text-[var(--foreground)]/60 mt-0.5">{activeProfile.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--background)] p-1">
                <button
                  type="button"
                  onClick={() => setSelectedProfileId("pme")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedProfileId === "pme"
                      ? "bg-[var(--color-milet-amber)] text-white"
                      : "text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
                  }`}
                >
                  Grupo A (PME)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProfileId("grupoB")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedProfileId === "grupoB"
                      ? "bg-[var(--color-milet-amber)] text-white"
                      : "text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
                  }`}
                >
                  Grupo B (GD)
                </button>
              </div>
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-full border border-[var(--border)] text-[var(--foreground)]/60">
                Dados de demonstração
              </span>
            </div>
          </div>

          {/* Dynamic Comparison Card */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeProfile.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {/* Col 1: Fatura Atual */}
              <div className="rounded-xl p-5 bg-[var(--background)] border border-[var(--border)] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Receipt weight="bold" className="w-5 h-5 text-[var(--foreground)]/60" />
                    <h4 className="font-semibold text-xs uppercase tracking-wider text-[var(--foreground)]/70">
                      Fatura Atual ({activeProfile.invoice.distributor})
                    </h4>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]/70">
                    {activeProfile.badge}
                  </span>
                </div>

                <div>
                  <div className="text-xs text-[var(--foreground)]/60">Gasto Mensal Atual</div>
                  <div className="text-2xl sm:text-3xl font-bold font-serif text-[var(--foreground)]">
                    {formatCurrencyBRL(activeProfile.invoice.total)}
                  </div>
                  <div className="text-xs text-[var(--foreground)]/60 mt-1">
                    Consumo medido: {activeProfile.invoice.consumptionKwh.toLocaleString("pt-BR")} kWh/mês
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--foreground)]/70 space-y-1.5">
                  <div className="flex justify-between">
                    <span>Tensão / Grupo:</span>
                    <span className="font-mono font-semibold">{activeProfile.invoice.voltageGroup}</span>
                  </div>
                  {activeProfile.invoice.contractedDemandKw ? (
                    <div className="flex justify-between">
                      <span>Demanda Contratada:</span>
                      <span className="font-mono font-semibold">{activeProfile.invoice.contractedDemandKw} kW</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Col 2: Proposta Otimizada Milet */}
              <div className="rounded-xl p-5 bg-gradient-to-br from-[var(--color-milet-amber)]/5 to-[var(--color-milet-copper)]/10 border border-[var(--color-milet-amber)]/30 space-y-4 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold text-xs uppercase tracking-wider">
                    <Lightning weight="fill" className="w-4 h-4" />
                    <span>Custo total com o Milet</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-semibold border border-emerald-500/20">
                    {new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(normalized.savingPercent)}% menor
                  </span>
                </div>

                <div>
                  <div className="text-xs text-[var(--foreground)]/60">Novo Custo Mensal Estimado</div>
                  <div className="text-2xl sm:text-3xl font-bold font-serif text-[var(--foreground)]">
                    {formatCurrencyBRL(normalized.total)}
                  </div>
                  <div className="text-xs text-emerald-600 font-semibold mt-1">
                    Economia líquida: {formatCurrencyBRL(normalized.monthlySaving)}/mês
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--foreground)]/70 space-y-1">
                  <p className="text-[11px] leading-relaxed text-[var(--foreground)]/80 italic">
                    "{activeProfile.proposal.remuneration}"
                  </p>
                </div>
              </div>

              {/* Col 3: Rota Regulatória & Ação */}
              <div className="rounded-xl p-5 bg-[var(--background)] border border-[var(--border)] flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle weight="fill" className="w-5 h-5 text-emerald-500" />
                    <h4 className="font-semibold text-xs uppercase tracking-wider text-[var(--foreground)]/70">
                      Rota Recomendada
                    </h4>
                  </div>
                  <div className="font-bold text-sm text-[var(--foreground)] mb-1">
                    {bestRoute.route}
                  </div>
                  <p className="text-xs text-[var(--foreground)]/70 leading-relaxed">
                    {bestRoute.reason}
                  </p>
                </div>

                <Link
                  href={selectedProfileId === "pme" ? "/diagnostico" : "/diagnostico?perfil=grupo-b"}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white milet-amber-gradient shadow-xs hover:opacity-90 transition-all"
                >
                  <span>Analisar Meu Caso Real</span>
                  <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                </Link>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
