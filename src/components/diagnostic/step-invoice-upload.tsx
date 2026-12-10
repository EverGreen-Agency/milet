"use client";

import { useState } from "react";
import { FileArrowUp, ArrowsClockwise, ArrowLeft, ArrowRight, CheckCircle, Warning, PlayCircle, DownloadSimple, PencilSimpleLine } from "@phosphor-icons/react";
import { normalizeInvoicePeriod, type InvoiceInput } from "@/domain/energy-engine";
import { trackValidationEvent } from "@/lib/experiment-tracking";

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const SYNTHETIC_SAMPLE_FILES = [
  {
    label: "Cemig A4 · Padaria",
    fileName: "fatura-sintetica-cemig-a4-padaria-horizonte.png",
    href: "/assets/samples/fatura-sintetica-cemig-a4-padaria-horizonte.png"
  },
  {
    label: "CPFL A4 · Indústria",
    fileName: "fatura-sintetica-cpfl-a4-metalurgica-modelo.png",
    href: "/assets/samples/fatura-sintetica-cpfl-a4-metalurgica-modelo.png"
  },
  {
    label: "Enel B3 · Clínica",
    fileName: "fatura-sintetica-enel-b3-clinica-modelo.png",
    href: "/assets/samples/fatura-sintetica-enel-b3-clinica-modelo.png"
  }
] as const;

export interface InvoiceExtractedData extends InvoiceInput {
  fileName?: string;
  fileKey?: string | null;
  fileArchived?: boolean;
  extractionSource?: string;
  confidenceScore?: number;
  sanityWarnings?: string[];
}

interface StepInvoiceUploadProps {
  initialInvoice: InvoiceExtractedData;
  /** Primeira etapa do fluxo: sem "voltar" quando ausente. */
  onBack?: () => void;
  onComplete: (invoice: InvoiceExtractedData) => void;
}

// Casos para fases futuras ficam guardados; nesta fase a demonstração mostra só a PME do Grupo A.
const PRESET_CASES: readonly {
  id: string;
  label: string;
  badge: string;
  description: string;
  data: InvoiceExtractedData;
}[] = [
  {
    id: "padaria",
    label: "Padaria Horizonte (PME)",
    badge: "Cemig • Grupo A4",
    description: "12.480 kWh/mês • R$ 10.920 • Demanda 75 kW • Modalidade Verde",
    data: {
      distributor: "Cemig",
      period: "2026-08",
      consumptionKwh: 12480,
      total: 10920,
      contractedDemandKw: 75,
      voltageGroup: "A4",
      tariffFlag: "Amarela",
      tariffModality: "Horossazonal Verde",
      fileName: "fatura-sintetica-padaria-agosto-2026.pdf",
      extractionSource: "fixture-pme-a4",
      confidenceScore: 0.98
    }
  },
  {
    id: "comercial",
    label: "Agrupamento PMEs Sudeste",
    badge: "CPFL Paulista • Grupo A4",
    description: "85.000 kWh/mês • R$ 68.500 • Demanda 350 kW • Modalidade Azul",
    data: {
      distributor: "CPFL Paulista",
      period: "2026-08",
      consumptionKwh: 85000,
      total: 68500,
      contractedDemandKw: 350,
      voltageGroup: "A4",
      tariffFlag: "Verde",
      fileName: "fatura-agrupada-cpfl-agosto-2026.pdf",
      extractionSource: "fixture-supplier-a4",
      confidenceScore: 0.99
    }
  },
  {
    id: "residencial",
    label: "Condomínio / Residência",
    badge: "Light • Grupo B1",
    description: "1.450 kWh/mês • R$ 1.580 • Sem demanda contratada • Bandeira Amarela",
    data: {
      distributor: "Light",
      period: "2026-08",
      consumptionKwh: 1450,
      total: 1580,
      contractedDemandKw: 0,
      voltageGroup: "B1",
      tariffFlag: "Amarela",
      fileName: "fatura-residencial-light-agosto-2026.pdf",
      extractionSource: "fixture-home-b1",
      confidenceScore: 0.97
    }
  }
];

export function StepInvoiceUpload({ initialInvoice, onBack, onComplete }: StepInvoiceUploadProps) {
  const [invoice, setInvoice] = useState<InvoiceExtractedData>(initialInvoice);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [readingStage, setReadingStage] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<boolean>(false);

  const processFile = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage("A fatura excede o limite de 3 MB suportado pela leitura direta. Reduza o arquivo ou use uma amostra sintética abaixo.");
      setStatusMessage(null);
      setFallbackNotice(false);
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);
    setFallbackNotice(false);
    setReadingStage(1);
    setStatusMessage("Identificando distribuidora e unidade...");
    const resolvedMimeType = file.type || "application/pdf";
    trackValidationEvent("invoice_upload_started", undefined, { mimeType: resolvedMimeType });

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const rawResult = reader.result as string;
          const base64Data = rawResult.includes(",") ? rawResult.split(",")[1] : rawResult;
          const mimeType = file.type || "application/pdf";

          setReadingStage(2);
          const response = await fetch("/api/extract-invoice", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fileData: base64Data,
              mimeType,
              fileName: file.name
            })
          });

          const result = await response.json();
          if (!response.ok || !result.extracted) {
            trackValidationEvent("invoice_ocr_failed", undefined, {
              code: String(result?.code || `HTTP_${response.status}`)
            });
            // Descarta valores anteriores (inclusive de exemplo): a conferência começa em branco.
            setInvoice({
              period: "",
              consumptionKwh: 0,
              total: 0,
              contractedDemandKw: 0,
              fileName: file.name,
              fileKey: result?.fileKey ?? null,
              fileArchived: Boolean(result?.fileArchived),
              extractionSource: "manual-after-ocr-error"
            });
            throw new Error(
              result?.message ||
                "Não foi possível concluir a leitura automática. Avance para preencher os dados manualmente."
            );
          }

          setReadingStage(3);
          // Campos não lidos ficam vazios para o usuário completar na conferência (sem valores inventados).
          const voltageGroup = result.extracted.voltageGroup ? String(result.extracted.voltageGroup) : undefined;
          const parsedDemand = Number(result.extracted.contractedDemandKw);
          const normalizedDemand = voltageGroup?.toUpperCase().startsWith("B")
            ? 0
            : Number.isFinite(parsedDemand) && parsedDemand >= 0
              ? parsedDemand
              : 0;
          const parsedConfidence = Number(result.extracted.confidence);
          const warnings = Array.isArray(result.sanityWarnings)
            ? result.sanityWarnings.map((w: unknown) => String(w))
            : [];

          const updated: InvoiceExtractedData = {
            distributor: String(result.extracted.distributor),
            period: normalizeInvoicePeriod(result.extracted.period),
            consumptionKwh: Number(result.extracted.consumptionKwh),
            total: Number(result.extracted.total),
            contractedDemandKw: normalizedDemand,
            voltageGroup,
            tariffFlag: result.extracted.tariffFlag || undefined,
            tariffModality:
              typeof result.extracted.tariffModality === "string" && result.extracted.tariffModality.trim()
                ? result.extracted.tariffModality
                : undefined,
            fileName: file.name,
            fileKey: result.fileKey ?? null,
            fileArchived: Boolean(result.fileArchived),
            extractionSource: result.source || "gemini-3.5-flash-lite",
            confidenceScore:
              Number.isFinite(parsedConfidence) && parsedConfidence > 0 ? parsedConfidence : 0.85,
            sanityWarnings: warnings
          };

          setInvoice(updated);
          setFallbackNotice(warnings.length > 0);
          setStatusMessage(
            warnings.length > 0
              ? `Leitura concluída com alertas para conferência: ${warnings[0]}`
              : "Passaporte Energético estruturado com sucesso."
          );
          trackValidationEvent("invoice_ocr_succeeded", undefined, {
            distributor: updated.distributor || "desconhecida",
            voltageGroup: updated.voltageGroup || "nao-lido",
            warningsCount: warnings.length,
            archivedS3: Boolean(updated.fileArchived)
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Não foi possível concluir a leitura automática.";
          setErrorMessage(msg);
        } finally {
          setIsProcessing(false);
          setReadingStage(0);
        }
      };

      reader.onerror = () => {
        setErrorMessage("Erro ao ler o arquivo localmente.");
        setIsProcessing(false);
        setReadingStage(0);
      };

      reader.readAsDataURL(file);
    } catch (err: any) {
      setErrorMessage(err.message || "Erro inesperado.");
      setIsProcessing(false);
      setReadingStage(0);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Apenas desativa quando sai do contêiner raiz
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const loadPreset = (preset: typeof PRESET_CASES[number]) => {
    setIsProcessing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setFallbackNotice(false);
    setReadingStage(1);
    trackValidationEvent("invoice_sample_selected", undefined, { sampleId: preset.id });

    setTimeout(() => {
      setReadingStage(2);
    }, 600);

    setTimeout(() => {
      setReadingStage(3);
    }, 1200);

    setTimeout(() => {
      setInvoice(preset.data);
      setIsProcessing(false);
      setReadingStage(0);
      setStatusMessage(`Exemplo carregado: ${preset.label}. Ele mostra o fluxo completo, mas não gera protocolo.`);
    }, 1800);
  };

  const hasInvoiceData = Boolean(invoice.fileName || invoice.extractionSource);

  const handleContinue = () => {
    onComplete(invoice);
  };

  // Sem a fatura em mãos: segue para a conferência com os campos em branco para digitar.
  const handleManualEntry = () => {
    trackValidationEvent("invoice_manual_entry_chosen", undefined, {});
    onComplete({
      period: "",
      consumptionKwh: 0,
      total: 0,
      contractedDemandKw: 0,
      postalCode: invoice.postalCode,
      extractionSource: "manual"
    });
  };

  return (
    <div className="space-y-8">
      {/* Top Banner de Demonstração / Pitch */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-[var(--foreground)]">Passaporte Energético Milet</span>
          <span className="text-[var(--border-strong)]">|</span>
          <span className="text-[var(--foreground)]/60">Leitura automática</span>
        </div>
        <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--color-milet-amber)]/10 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
          NO AR · DADOS REAIS &amp; DEMONSTRAÇÃO
        </span>
      </div>

      {/* Header da seção */}
      <div className="space-y-2">
        <span className="text-xs uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
          Etapa 1 de 5
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
          Comece pela conta que você já recebe
        </h2>
        <p className="text-sm text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
          Envie o PDF ou a foto da sua conta de luz. Lemos consumo, demanda e tributos para você e mostramos a economia possível antes de pedir qualquer cadastro.
        </p>
      </div>

      {/* Upload Zone com Efeito de Laser Scan e Drag & Drop */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl p-8 text-center transition-all duration-300 relative overflow-hidden group ${
          isDragging
            ? "bg-[var(--color-milet-amber)]/10 border-2 border-[var(--color-milet-amber)] ring-4 ring-[var(--color-milet-amber)]/20 scale-[1.01]"
            : "bg-[var(--card)] border-2 border-dashed border-[var(--border-strong)] hover:border-[var(--color-milet-amber)]"
        }`}
      >
        {/* Laser scan line if processing */}
        {isProcessing && <div className="milet-laser-beam" />}

        <input
          type="file"
          id="invoice-file-input"
          accept=".pdf,image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          disabled={isProcessing}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-10"
          aria-label="Upload de fatura de energia"
        />

        <div className={`w-16 h-16 mx-auto mb-4 rounded-2xl milet-amber-gradient flex items-center justify-center text-white shadow-sm transition-transform duration-300 ${isDragging ? "scale-110" : "group-hover:scale-105"}`}>
          {isProcessing ? (
            <ArrowsClockwise weight="bold" className="w-8 h-8 animate-spin" />
          ) : (
            <FileArrowUp weight="bold" className="w-8 h-8" />
          )}
        </div>

        <h3 className="font-serif font-bold text-base text-[var(--foreground)]">
          {isDragging
            ? "Solte a fatura aqui para iniciar a leitura automática"
            : invoice.fileName
              ? invoice.fileName
              : "Arraste sua fatura aqui ou clique para selecionar"}
        </h3>
        <p className="mt-1 text-xs text-[var(--foreground)]/60">
          Formatos suportados: PDF, PNG, JPG ou WEBP (até 3 MB)
        </p>

        {/* Momento de Leitura Visível R2: 3 Linhas Sequenciais */}
        {isProcessing && readingStage > 0 ? (
          <div className="relative z-10 mt-4 p-4 rounded-xl bg-[var(--background)] border border-[var(--color-milet-amber)]/30 space-y-3 text-left max-w-md mx-auto shadow-xs">
            <div className="h-1.5 w-full bg-[var(--border)] rounded-full overflow-hidden">
              <div
                className="h-full milet-amber-gradient transition-all duration-500 ease-out"
                style={{ width: readingStage === 1 ? "33%" : readingStage === 2 ? "66%" : "100%" }}
              />
            </div>
            <div className="space-y-1.5 text-xs">
              <div className={`flex items-center gap-2 transition-colors ${readingStage >= 1 ? "text-[var(--foreground)] font-semibold" : "text-[var(--foreground)]/40"}`}>
                <span className={`w-2 h-2 rounded-full ${readingStage >= 1 ? "bg-[var(--color-milet-amber)]" : "bg-[var(--border)]"}`} />
                <span>1. Identificando distribuidora e unidade</span>
              </div>
              <div className={`flex items-center gap-2 transition-colors ${readingStage >= 2 ? "text-[var(--foreground)] font-semibold" : "text-[var(--foreground)]/40"}`}>
                <span className={`w-2 h-2 rounded-full ${readingStage >= 2 ? "bg-[var(--color-milet-amber)]" : "bg-[var(--border)]"}`} />
                <span>2. Extraindo consumo, demanda e tarifa</span>
              </div>
              <div className={`flex items-center gap-2 transition-colors ${readingStage >= 3 ? "text-[var(--foreground)] font-semibold" : "text-[var(--foreground)]/40"}`}>
                <span className={`w-2 h-2 rounded-full ${readingStage >= 3 ? "bg-emerald-500 animate-pulse" : "bg-[var(--border)]"}`} />
                <span>3. Montando o Passaporte Energético</span>
              </div>
            </div>
          </div>
        ) : null}

        {statusMessage && !isProcessing ? (
          <div
            className={`mt-4 p-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 max-w-lg mx-auto ${
              fallbackNotice
                ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                : "bg-emerald-500/10 border-emerald-500/20 text-emerald-600"
            }`}
          >
            {fallbackNotice ? (
              <Warning weight="fill" className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle weight="fill" className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {errorMessage ? (
          <div className="relative z-20 mt-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium space-y-2 max-w-lg mx-auto">
            <div className="flex items-center justify-center gap-2">
              <Warning weight="fill" className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={handleContinue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border-strong)] text-[var(--foreground)] font-semibold hover:border-[var(--color-milet-amber)] cursor-pointer"
            >
              <span>Preencher manualmente na conferência</span>
              <ArrowRight weight="bold" className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Casos Prontos de Demonstração (Destaque para o Pitch) */}
      <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--foreground)]/80">
            <PlayCircle weight="fill" className="w-4 h-4 text-[var(--color-milet-amber)]" />
            <span>Só quer conhecer? Veja um exemplo</span>
          </div>
        </div>
        <p className="text-[11px] text-[var(--foreground)]/60 -mt-2">
          Os exemplos percorrem todas as etapas, mas não geram protocolo nem propostas reais.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {PRESET_CASES.filter((preset) => preset.id === "padaria" || preset.id === "residencial").map((preset) => {
            const isSelected = invoice.fileName === preset.data.fileName;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset)}
                className={`p-4 rounded-xl border text-left transition-all duration-200 space-y-2 cursor-pointer ${
                  isSelected
                    ? "bg-[var(--background)] border-[var(--color-milet-amber)] ring-2 ring-[var(--color-milet-amber)]/40 shadow-xs milet-glow-amber"
                    : "bg-[var(--background)] border-[var(--border)] hover:border-[var(--color-milet-amber)]/40 hover:scale-[1.01]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-[var(--foreground)]">{preset.label}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]/70">
                    {preset.badge}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--foreground)]/60 leading-relaxed">
                  {preset.description}
                </div>
                {isSelected && (
                  <div className="flex items-center gap-1 text-[11px] text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold pt-1">
                    <CheckCircle weight="fill" className="w-3.5 h-3.5" />
                    <span>Fatura Selecionada</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--border)] space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground)]/70">
            Faturas B2B sintéticas para testar OCR real
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SYNTHETIC_SAMPLE_FILES.map((sample) => (
              <a
                key={sample.href}
                href={sample.href}
                download={sample.fileName}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--background)] border border-[var(--border)] hover:border-[var(--color-milet-amber)]/50 text-[11px] font-medium text-[var(--foreground)]/80 transition-colors"
              >
                <span className="truncate">{sample.label}</span>
                <DownloadSimple weight="bold" className="w-3.5 h-3.5 shrink-0 text-[var(--color-milet-amber)]" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Botões de Ação */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--foreground)]/80 bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--background)] transition-all cursor-pointer"
          >
            <ArrowLeft weight="bold" className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        ) : <span className="hidden sm:block" />}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
          <button
            type="button"
            onClick={handleManualEntry}
            disabled={isProcessing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[var(--foreground)]/80 bg-[var(--card)] border border-[var(--border)] hover:border-[var(--color-milet-amber)]/50 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <PencilSimpleLine weight="bold" className="w-4 h-4" />
            <span>Sem a fatura agora? Digitar os valores</span>
          </button>

          {/* Sem fatura, a área de envio acima é a ação principal; o avanço aparece quando há o que conferir. */}
          {hasInvoiceData ? (
            <button
              type="button"
              onClick={handleContinue}
              disabled={isProcessing}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Avançar para Conferência</span>
              <ArrowRight weight="bold" className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
