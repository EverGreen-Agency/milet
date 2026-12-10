"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Lightning, CheckCircle, Warning, Sparkle, Printer, Star, PlayCircle, FileArrowUp } from "@phosphor-icons/react";
import {
  rankProposals,
  formatCurrencyBRL,
  type ProposalInput,
  type NormalizedProposal
} from "@/domain/energy-engine";
import type { LeadData } from "./step-lead-triage";
import type { InvoiceExtractedData } from "./step-invoice-upload";
import { assignPmeVariant } from "@/domain/experiments";
import { getValidationSessionId, trackValidationEvent } from "@/lib/experiment-tracking";
import { isSampleInvoice } from "@/lib/diagnostic-draft";

interface StepProposalsAllInProps {
  lead: LeadData;
  invoice: InvoiceExtractedData;
  proposals: ProposalInput[];
  onBack: () => void;
  onRestart: () => void;
  /** Chamado após o protocolo ser registrado (limpa o rascunho salvo). */
  onSubmitted: () => void;
  /** Leva quem está vendo um exemplo de volta para enviar a própria fatura. */
  onUseOwnInvoice: () => void;
}

const NEXT_STEPS: readonly { title: string; detail: string }[] = [
  {
    title: "Conferimos a sua fatura",
    detail: "Um especialista revisa os valores lidos e o enquadramento tarifário da unidade."
  },
  {
    title: "Pedimos cotações aos parceiros",
    detail: "Comercializadoras e usinas veem a unidade sem nome nem CNPJ até você autorizar."
  },
  {
    title: "Você compara e decide no portal",
    detail: "Todas as propostas na mesma régua, com o custo total. Sem compromisso."
  }
];

export function StepProposalsAllIn({
  lead,
  invoice,
  proposals: initialProposals,
  onBack,
  onRestart,
  onSubmitted,
  onUseOwnInvoice
}: StepProposalsAllInProps) {
  const baselineTotal = Number(invoice.total) || 0;
  const isSample = isSampleInvoice(invoice);
  const rankedProposals: NormalizedProposal[] = rankProposals(initialProposals, baselineTotal);

  const [selectedProposalId, setSelectedProposalId] = useState<string>(rankedProposals[0]?.id || "");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<boolean>(false);
  const [emailDelivered, setEmailDelivered] = useState<boolean>(false);
  const [protocolId, setProtocolId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedProposal = rankedProposals.find((p) => p.id === selectedProposalId) || rankedProposals[0];

  const handleConfirmMigration = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = {
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        companyName: lead.companyName,
        documentNumber: lead.documentNumber,
        city: lead.city,
        state: lead.state,
        profile: lead.profile,
        objective: lead.objective,
        consumptionKwh: Number(invoice.consumptionKwh) || 0,
        total: Number(invoice.total) || 0,
        period: invoice.period,
        distributor: invoice.distributor,
        contractedDemandKw: Number(invoice.contractedDemandKw) || 0,
        voltageGroup: invoice.voltageGroup,
        tariffFlag: invoice.tariffFlag,
        tariffModality: invoice.tariffModality,
        fileKey: invoice.fileKey ?? null,
        extractionSource: invoice.extractionSource,
        selectedProposalId: selectedProposal?.id,
        selectedProposal,
        consentGranted: true,
        optInContact: true
      };

      const res = await fetch("/api/intakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || "Não foi possível registrar o diagnóstico no momento.");
      }

      setProtocolId(data.id || `INT-${Date.now()}`);
      setEmailDelivered(Boolean(data.emailDelivered));
      setSubmissionSuccess(true);
      onSubmitted();
      trackValidationEvent("pme_intake_submitted", assignPmeVariant(getValidationSessionId()), {
        distributor: String(invoice.distributor || "desconhecida"),
        voltageGroup: String(invoice.voltageGroup || "A4"),
        persisted: Boolean(data.persisted)
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Erro de conexão ao submeter o diagnóstico.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (submissionSuccess) {
    const firstName = lead.name.trim().split(/\s+/)[0];
    const portalHref = lead.email ? `/login?email=${encodeURIComponent(lead.email.trim().toLowerCase())}` : "/login";

    return (
      <div className="p-6 sm:p-8 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-7 max-w-2xl mx-auto shadow-sm">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <CheckCircle weight="fill" className="w-9 h-9" />
          </div>
          <span className="block text-xs uppercase tracking-wider text-emerald-600 font-bold">
            Diagnóstico registrado
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)] text-balance">
            {firstName ? `Recebemos sua conta, ${firstName}.` : "Recebemos sua conta."}
          </h2>
          <p className="text-sm text-[var(--foreground)]/70 leading-relaxed">
            {emailDelivered ? (
              <>Enviamos a confirmação para <strong>{lead.email}</strong>.</>
            ) : (
              <>Guarde o protocolo abaixo para falar com a equipe.</>
            )}
          </p>
          <div className="inline-block px-3.5 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] font-mono text-xs text-[var(--foreground)]/80">
            Protocolo: <strong className="text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] select-all">{protocolId}</strong>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--foreground)]/70">O que acontece agora</h3>
          <ol className="space-y-3">
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="mt-0.5 flex items-center justify-center w-6 h-6 shrink-0 rounded-full bg-[var(--color-milet-amber)]/12 border border-[var(--color-milet-amber)]/30 text-[11px] font-bold text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
                  {index + 1}
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--foreground)]">{step.title}</div>
                  <div className="text-xs text-[var(--foreground)]/65 leading-relaxed">{step.detail}</div>
                </div>
              </li>
            ))}
          </ol>
          {lead.phone ? (
            <p className="text-xs text-[var(--foreground)]/60 leading-relaxed pt-1">
              Se precisarmos de algum detalhe, falamos com você pelo WhatsApp <strong>{lead.phone}</strong>.
            </p>
          ) : null}
        </div>

        <div className="pt-5 border-t border-[var(--border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="order-3 sm:order-1 text-xs font-semibold text-[var(--foreground)]/65 hover:text-[var(--foreground)] underline-offset-4 hover:underline cursor-pointer"
          >
            Analisar outra unidade
          </button>
          <div className="order-1 sm:order-2 flex flex-col-reverse sm:flex-row gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--foreground)] bg-[var(--background)] border border-[var(--border)] hover:border-[var(--color-milet-amber)]/50 transition-colors cursor-pointer"
            >
              <Printer weight="bold" className="w-4 h-4" />
              <span>Salvar em PDF</span>
            </button>
            <Link
              href={portalHref}
              onClick={() => trackValidationEvent("intake_portal_cta_clicked", undefined, {})}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white milet-amber-gradient shadow-sm hover:brightness-105 active:scale-98 transition-all"
            >
              <span>Acompanhar no portal</span>
              <ArrowRight weight="bold" className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
          Etapa 5 de 5
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
          Veja o custo inteiro: Propostas com custo total
        </h2>
        <p className="text-sm text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
          Comparativo transparente calculando o custo total mensal (fatura residual da concessionária + energia contratada + encargos + serviço Milet).
        </p>
      </div>

      {/* Grid de Propostas Ranqueadas */}
      <div className="space-y-4">
        {rankedProposals.map((prop) => {
          const isSelected = prop.id === selectedProposalId;
          const annualSaving = prop.monthlySaving * 12;
          const savingPercentFormatted = new Intl.NumberFormat("pt-BR", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
          }).format(prop.savingPercent);

          return (
            <div
              key={prop.id}
              onClick={() => {
                setSelectedProposalId(prop.id);
                trackValidationEvent("proposal_selected", undefined, {
                  proposalId: prop.id,
                  route: prop.route
                });
              }}
              className={`p-6 rounded-2xl border transition-all duration-300 cursor-pointer relative space-y-4 ${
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
                  <button
                    type="button"
                    className={`inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-emerald-500 text-white shadow-xs"
                        : "bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--color-milet-amber)]"
                    }`}
                  >
                    <span>{isSelected ? "Proposta Marcada ✓" : "Marcar Proposta"}</span>
                  </button>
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

      {errorMessage ? (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-medium flex items-center gap-2">
          <Warning weight="fill" className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* Botões de Ação */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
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
            onClick={handleConfirmMigration}
            disabled={isSubmitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer disabled:opacity-50"
          >
            <Lightning weight="fill" className="w-4 h-4 text-white" />
            <span>{isSubmitting ? "Registrando Diagnóstico..." : "Confirmar e Receber Relatório Completo"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
