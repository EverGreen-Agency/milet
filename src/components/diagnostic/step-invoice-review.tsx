"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Receipt, CheckCircle, IdentificationCard, PencilSimpleLine, PlayCircle } from "@phosphor-icons/react";
import { validateInvoice, formatCurrencyBRL, type InvoiceValidationErrors } from "@/domain/energy-engine";
import { trackValidationEvent } from "@/lib/experiment-tracking";
import type { InvoiceExtractedData } from "./step-invoice-upload";

interface StepInvoiceReviewProps {
  invoice: InvoiceExtractedData;
  onBack: () => void;
  onComplete: (validatedInvoice: InvoiceExtractedData) => void;
}

function describeSource(source: string | undefined): "sample" | "manual" | "ocr" {
  if (source?.startsWith("fixture")) return "sample";
  if (!source || source.startsWith("manual")) return "manual";
  return "ocr";
}

export function StepInvoiceReview({ invoice: initialInvoice, onBack, onComplete }: StepInvoiceReviewProps) {
  const [invoice, setInvoice] = useState<InvoiceExtractedData>(initialInvoice);
  const [errors, setErrors] = useState<InvoiceValidationErrors>({});
  const source = describeSource(initialInvoice.extractionSource);
  const isGroupB = String(invoice.voltageGroup ?? "").toUpperCase().startsWith("B");

  const handleFieldChange = (field: keyof InvoiceExtractedData, value: any) => {
    const updated = { ...invoice, [field]: value };
    setInvoice(updated);
    setErrors(validateInvoice(updated));
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const currentErrors = validateInvoice(invoice);
    if (Object.keys(currentErrors).length > 0) {
      setErrors(currentErrors);
      return;
    }

    const trackedFields = [
      "distributor",
      "period",
      "consumptionKwh",
      "total",
      "contractedDemandKw",
      "voltageGroup",
      "tariffFlag",
      "tariffModality"
    ] as const;
    const editedFields = trackedFields.filter((field) => invoice[field] !== initialInvoice[field]);
    if (editedFields.length > 0) {
      trackValidationEvent("invoice_review_edited", undefined, {
        editedCount: editedFields.length,
        editedFields: editedFields.join(","),
        distributor: String(invoice.distributor || "desconhecida"),
        source: String(invoice.extractionSource || "manual")
      });
    }

    onComplete(invoice);
  };

  return (
    <form onSubmit={handleContinue} className="space-y-8" noValidate>
      {/* Header da seção com badge Passaporte Energético */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
            Etapa 3 de 5
          </span>
          <span className="text-[var(--border-strong)]">•</span>
          <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-[var(--color-milet-amber)]/10 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold border border-[var(--color-milet-amber)]/30">
            <IdentificationCard weight="fill" className="w-3.5 h-3.5" />
            Passaporte Energético
          </span>
        </div>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
          {source === "manual" ? "Digite os valores da sua conta" : "Conferir dados da unidade"}
        </h2>
        <p className="text-sm text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
          {source === "manual"
            ? "Estão na primeira página da fatura: valor total, consumo do mês em kWh e mês de referência. Os demais campos são opcionais."
            : "O Milet estruturou os dados da sua fatura em um documento neutro e verificável. Confira os valores antes de avançar para a análise regulatória."}
        </p>
      </div>

      {/* Cartão de Destaque: As 3 Grandezas-Chave do Vídeo (SCR-02) */}
      <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--color-milet-amber)]/40 shadow-xs relative overflow-hidden space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h3 className="font-serif font-bold text-base text-[var(--foreground)]">
              Passaporte Energético da Unidade
            </h3>
          </div>
          <span className="text-xs font-mono px-2.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]/70">
            {invoice.fileName || (source === "manual" ? "Digitado por você" : "Fatura digitalizada")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)]">
            <span className="text-xs text-[var(--foreground)]/60 block">1. Consumo Faturado</span>
            <div className="font-serif font-bold text-2xl sm:text-3xl text-[var(--foreground)] mt-1">
              {invoice.consumptionKwh ? Number(invoice.consumptionKwh).toLocaleString("pt-BR") : "—"}
              <span className="text-xs font-sans font-normal text-[var(--foreground)]/60 ml-1">kWh/mês</span>
            </div>
            {source === "ocr" ? (
              <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 mt-1">
                <CheckCircle weight="fill" className="w-3.5 h-3.5" />
                Lido da fatura por IA · confira
              </span>
            ) : source === "sample" ? (
              <span className="text-[11px] text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-medium flex items-center gap-1 mt-1">
                <PlayCircle weight="fill" className="w-3.5 h-3.5" />
                Exemplo de demonstração
              </span>
            ) : (
              <span className="text-[11px] text-[var(--foreground)]/60 font-medium flex items-center gap-1 mt-1">
                <PencilSimpleLine weight="bold" className="w-3.5 h-3.5" />
                Informado por você
              </span>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)]">
            <span className="text-xs text-[var(--foreground)]/60 block">2. Demanda Contratada</span>
            <div className="font-serif font-bold text-2xl sm:text-3xl text-[var(--foreground)] mt-1">
              {invoice.contractedDemandKw || 0}
              <span className="text-xs font-sans font-normal text-[var(--foreground)]/60 ml-1">kW</span>
            </div>
            <span className="text-[11px] text-[var(--foreground)]/60 font-medium block mt-1">
              {invoice.tariffModality
                ? `Modalidade ${invoice.tariffModality}`
                : isGroupB
                  ? "Baixa tensão não contrata demanda"
                  : "Modalidade não informada"}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)]">
            <span className="text-xs text-[var(--foreground)]/60 block">3. Distribuidora Concessionária</span>
            <div className="font-serif font-bold text-2xl sm:text-3xl text-[var(--foreground)] mt-1 truncate">
              {invoice.distributor || "—"}
            </div>
            <span className="text-[11px] text-[var(--foreground)]/60 font-medium block mt-1">
              {invoice.voltageGroup ? `Grupo ${invoice.voltageGroup}` : "Grupo não informado"}
            </span>
          </div>
        </div>
      </div>

      {/* Grid de Edição Manual Fina */}
      <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="font-serif font-bold text-base text-[var(--foreground)] flex items-center gap-2">
            <Receipt weight="bold" className="w-5 h-5 text-[var(--color-milet-amber)]" />
            <span>Métricas e Ajuste Fino</span>
          </h3>
          <span className="text-xs font-mono text-[var(--foreground)]/60">
            Total Informado: {invoice.total ? formatCurrencyBRL(invoice.total) : "—"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
          <div>
            <label htmlFor="rev-distributor" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Distribuidora Concessionária *
            </label>
            <input
              id="rev-distributor"
              type="text"
              value={invoice.distributor ?? ""}
              onChange={(e) => handleFieldChange("distributor", e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] focus:outline-none focus:border-[var(--color-milet-amber)]"
              placeholder="Ex: Cemig, CPFL, Enel"
            />
          </div>

          <div>
            <label htmlFor="rev-period" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Mês de Referência *
            </label>
            <input
              id="rev-period"
              type="month"
              value={invoice.period}
              onChange={(e) => handleFieldChange("period", e.target.value)}
              className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[var(--background)] focus:outline-none ${
                errors.period ? "border-rose-500" : "border-[var(--border)] focus:border-[var(--color-milet-amber)]"
              }`}
              placeholder="AAAA-MM (Ex: 2026-08)"
            />
            {errors.period ? <span className="text-[11px] text-rose-500 mt-1 block">{errors.period}</span> : null}
          </div>

          <div>
            <label htmlFor="rev-consumption" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Consumo Medido (kWh) *
            </label>
            <input
              id="rev-consumption"
              type="number"
              value={invoice.consumptionKwh || ""}
              onChange={(e) => handleFieldChange("consumptionKwh", Number(e.target.value))}
              className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[var(--background)] focus:outline-none ${
                errors.consumptionKwh ? "border-rose-500" : "border-[var(--border)] focus:border-[var(--color-milet-amber)]"
              }`}
              placeholder="Ex: 12480"
            />
            {errors.consumptionKwh ? <span className="text-[11px] text-rose-500 mt-1 block">{errors.consumptionKwh}</span> : null}
          </div>

          <div>
            <label htmlFor="rev-total" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Valor Total da Conta (R$) *
            </label>
            <input
              id="rev-total"
              type="number"
              value={invoice.total || ""}
              onChange={(e) => handleFieldChange("total", Number(e.target.value))}
              className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[var(--background)] focus:outline-none ${
                errors.total ? "border-rose-500" : "border-[var(--border)] focus:border-[var(--color-milet-amber)]"
              }`}
              placeholder="Ex: 10920"
            />
            {errors.total ? <span className="text-[11px] text-rose-500 mt-1 block">{errors.total}</span> : null}
          </div>

          <div>
            <label htmlFor="rev-voltage" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Grupo de Tensão
            </label>
            <select
              id="rev-voltage"
              value={invoice.voltageGroup ?? "A4"}
              onChange={(e) => handleFieldChange("voltageGroup", e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] focus:outline-none focus:border-[var(--color-milet-amber)]"
            >
              <option value="A4">A4 (Média Tensão - 2,3kV a 25kV)</option>
              <option value="A3">A3 (Alta Tensão - 69kV)</option>
              <option value="B1">B1 (Baixa Tensão - Residencial)</option>
              <option value="B3">B3 (Baixa Tensão - Comercial/Serviços)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rev-demand" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              Demanda Contratada (kW)
            </label>
            <input
              id="rev-demand"
              type="number"
              value={invoice.contractedDemandKw ?? 0}
              onChange={(e) => handleFieldChange("contractedDemandKw", Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] focus:outline-none focus:border-[var(--color-milet-amber)]"
              placeholder="0 se não aplicável"
            />
          </div>

          <div>
            <label htmlFor="rev-postal" className="block text-xs font-semibold text-[var(--foreground)]/80 mb-1">
              CEP da Unidade (Opcional · Satélite Solar)
            </label>
            <input
              id="rev-postal"
              type="text"
              value={invoice.postalCode ?? ""}
              onChange={(e) => handleFieldChange("postalCode", e.target.value.replace(/\D/g, "").slice(0, 8))}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] focus:outline-none focus:border-[var(--color-milet-amber)] font-mono"
              placeholder="Ex: 30140071"
            />
          </div>
        </div>
      </div>

      {/* Botões de Ação */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--foreground)]/80 bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--background)] transition-all cursor-pointer"
        >
          <ArrowLeft weight="bold" className="w-4 h-4" />
          <span>Voltar para Fatura</span>
        </button>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer"
        >
          <span>Aprovar dados e gerar diagnóstico</span>
          <ArrowRight weight="bold" className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
