"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Sparkle, Star, PlayCircle, FileArrowUp } from "@phosphor-icons/react";
import {
  rankProposals,
  formatCurrencyBRL,
  type ProposalInput,
  type NormalizedProposal
} from "@/domain/energy-engine";
import type { InvoiceExtractedData } from "./step-invoice-upload";
import { trackValidationEvent } from "@/lib/experiment-tracking";
import { isSampleInvoice } from "@/lib/diagnostic-draft";

interface StepProposalsAllInProps {
  invoice: InvoiceExtractedData;
  proposals: ProposalInput[];
  /** Proposta já escolhida (ao voltar da etapa de contato). */
  initialSelectedId?: string | null;
  onBack: () => void;
  /** Segue para a etapa de contato com a proposta escolhida. */
  onContinue: (selected: NormalizedProposal) => void;
  /** Leva quem está vendo um exemplo de volta para enviar a própria fatura. */
  onUseOwnInvoice: () => void;
}

export function StepProposalsAllIn({
  invoice,
  proposals: initialProposals,
  initialSelectedId,
  onBack,
  onContinue,
  onUseOwnInvoice
}: StepProposalsAllInProps) {
  const baselineTotal = Number(invoice.total) || 0;
  const isSample = isSampleInvoice(invoice);
  const rankedProposals: NormalizedProposal[] = rankProposals(initialProposals, baselineTotal);

  const [selectedProposalId, setSelectedProposalId] = useState<string>(
    rankedProposals.some((p) => p.id === initialSelectedId) ? String(initialSelectedId) : rankedProposals[0]?.id || ""
  );

  const selectedProposal = rankedProposals.find((p) => p.id === selectedProposalId) || rankedProposals[0];

  return (
    <div className="space-y-8">
      {/* Top Banner de Princípio do Pitch (SCR-04) */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[var(--color-milet-amber)]/10 via-[var(--color-milet-copper)]/10 to-transparent border border-[var(--color-milet-amber)]/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkle weight="fill" className="w-5 h-5 text-[var(--color-milet-amber)] shrink-0" />
          <div>
            <span className="font-serif font-bold text-sm text-[var(--foreground)] block">
              Todas as propostas na mesma régua.
            </span>
            <span className="text-xs text-[var(--foreground)]/70">
              Custo total, prazo, risco e pendências. <strong className="text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] underline decoration-[var(--color-milet-amber)] decoration-2 underline-offset-4">Nenhuma oferta compra posição.</strong>
            </span>
          </div>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)]/60 shrink-0">
          {invoice.extractionSource?.startsWith("fixture")
            ? "Cenários paramétricos · caso demonstrativo"
            : "Cenários paramétricos · cálculo sobre sua fatura"}
        </span>
      </div>

      {/* Header da seção */}
      <div className="space-y-2">
        <span className="text-xs uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
          Etapa 4 de 5
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
          Veja o custo inteiro: Propostas com custo total
        </h2>
        <p className="text-sm text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
          Comparativo transparente calculando o custo total mensal (fatura residual da concessionária + energia contratada + encargos + serviço Milet).
        </p>
      </div>

      {/* Grid de Propostas Ranqueadas: grupo de opções (clique, Enter ou Espaço) */}
      <div role="radiogroup" aria-label="Propostas comparadas pelo custo total" className="space-y-4">
        {rankedProposals.map((prop) => {
          const isSelected = prop.id === selectedProposalId;
          const annualSaving = prop.monthlySaving * 12;
          const savingPercentFormatted = new Intl.NumberFormat("pt-BR", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
          }).format(prop.savingPercent);

          const selectProposal = () => {
            if (isSelected) return;
            setSelectedProposalId(prop.id);
            trackValidationEvent("proposal_selected", undefined, {
              proposalId: prop.id,
              route: prop.route
            });
          };

          return (
            <div
              key={prop.id}
              role="radio"
              aria-checked={isSelected}
              aria-label={`${prop.supplier}: ${formatCurrencyBRL(prop.total)} por mês`}
              tabIndex={0}
              onClick={selectProposal}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selectProposal();
                }
              }}
              className={`p-6 rounded-2xl border transition-all duration-300 cursor-pointer relative space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] ${
                isSelected
                  ? "bg-[var(--card)] border-[var(--color-milet-amber)] shadow-md ring-2 ring-[var(--color-milet-amber)]/40 milet-glow-amber scale-[1.005]"
                  : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--color-milet-amber)]/40 hover:scale-[1.002]"
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2.5 py-0.5 rounded-full milet-amber-gradient text-white font-bold flex items-center gap-1">
                      {prop.rank === 1 && <Star weight="fill" className="w-3 h-3" />}
                      Rank #{prop.rank}
                    </span>
                    <h3 className="font-serif font-bold text-xl text-[var(--foreground)]">
                      {prop.supplier}
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]/70">
                      {prop.route}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--foreground)]/60">
                    Prazo: {prop.termMonths} meses • Fonte: {prop.renewable} • Reajuste: {prop.adjustment}
                  </p>
                </div>

                <div className="text-left md:text-right">
                  <span className="text-xs text-[var(--foreground)]/60 font-semibold block uppercase tracking-wider">
                    Custo total mensal
                  </span>
                  <div className="font-serif font-bold text-3xl sm:text-4xl text-[var(--foreground)] tracking-tight">
                    {formatCurrencyBRL(prop.total)}
                    <span className="text-xs font-sans font-normal text-[var(--foreground)]/60 ml-1">/mês</span>
                  </div>
                  <div className="text-xs text-emerald-600 font-bold mt-0.5">
                    Economia Líquida: {formatCurrencyBRL(prop.monthlySaving)}/mês ({savingPercentFormatted}% menor)
                  </div>
                  <div className="text-[11px] text-[var(--foreground)]/50 font-mono">
                    Projeção anual: {formatCurrencyBRL(annualSaving)} de economia
                  </div>
                </div>
              </div>

              {/* Tabela de Custos Decompostos */}
              <div className="pt-4 border-t border-[var(--border)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--foreground)]/60 block">1. Fio Distribuidora</span>
                  <strong className="text-[var(--foreground)] text-sm">{formatCurrencyBRL(prop.costs.residualBill || 0)}</strong>
                </div>

                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--foreground)]/60 block">2. Energia Fornecedor</span>
                  <strong className="text-[var(--foreground)] text-sm">{formatCurrencyBRL(prop.costs.supplier || 0)}</strong>
                </div>

                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--foreground)]/60 block">3. Serviço Milet</span>
                  <strong className="text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] text-sm">
                    {formatCurrencyBRL(prop.costs.miletService || 0)}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--foreground)]/60 block">4. Tributos / Garantias</span>
                  <strong className="text-[var(--foreground)] text-sm">
                    {formatCurrencyBRL((prop.costs.taxes || 0) + (prop.costs.financing || 0))}
                  </strong>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--foreground)]/70 pt-1">
                <span className="italic leading-relaxed">{prop.remuneration}</span>
                <div className="shrink-0 flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-emerald-500 text-white shadow-xs"
                        : "bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]"
                    }`}
                  >
                    {isSelected ? "Rota priorizada ✓" : "Priorizar esta rota"}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {isSample ? (
        <div className="p-4 rounded-xl bg-[var(--color-milet-amber)]/8 border border-[var(--color-milet-amber)]/30 text-xs text-[var(--foreground)]/80 flex items-start gap-2.5">
          <PlayCircle weight="fill" className="w-4 h-4 shrink-0 mt-px text-[var(--color-milet-amber)]" />
          <span>
            <strong className="text-[var(--foreground)]">Este é um exemplo.</strong> Os números acima são de uma fatura de demonstração. Envie a sua conta para ver a economia da sua unidade e receber propostas reais.
          </span>
        </div>
      ) : null}


      {/* Botões de Ação */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={onBack}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--foreground)]/80 bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--background)] transition-all cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft weight="bold" className="w-4 h-4" />
          <span>Voltar para Diagnóstico</span>
        </button>

        {isSample ? (
          <button
            type="button"
            onClick={onUseOwnInvoice}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer"
          >
            <FileArrowUp weight="bold" className="w-4 h-4 text-white" />
            <span>Analisar a minha conta</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => selectedProposal && onContinue(selectedProposal)}
            disabled={!selectedProposal}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer disabled:opacity-50"
          >
            <span>Quero receber estas propostas</span>
            <ArrowRight weight="bold" className="w-4 h-4 text-white" />
          </button>
        )}
      </div>
    </div>
  );
}
