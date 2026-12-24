"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { DiagnosticStepper } from "@/components/diagnostic/diagnostic-stepper";
import { StepLeadTriage, type LeadData } from "@/components/diagnostic/step-lead-triage";
import { StepInvoiceUpload, type InvoiceExtractedData } from "@/components/diagnostic/step-invoice-upload";
import { StepInvoiceReview } from "@/components/diagnostic/step-invoice-review";
import { StepTechnicalBaseline } from "@/components/diagnostic/step-technical-baseline";
import { StepProposalsAllIn } from "@/components/diagnostic/step-proposals-allin";
import { DiagnosticSuccess } from "@/components/diagnostic/diagnostic-success";
import { buildDynamicProposalsForInvoice, type NormalizedProposal } from "@/domain/energy-engine";
import { assignPmeVariant } from "@/domain/experiments";
import { getValidationSessionId, trackValidationEvent } from "@/lib/experiment-tracking";
import { readAttribution } from "@/lib/attribution-storage";
import {
  clearDiagnosticDraft,
  loadDiagnosticDraft,
  saveDiagnosticDraft,
  type DraftStorage
} from "@/lib/diagnostic-draft";
import { VideoCamera, EyeSlash, ArrowCounterClockwise } from "@phosphor-icons/react";

// Deixas do bloco 05 do roteiro (supernova/pitch/roteiro.md). Só aparecem em /diagnostico?demo=1.
// Ordem "valor primeiro": fatura → conferência → diagnóstico → propostas → contato.
const PITCH_CUES: readonly { shot: string; time: string; cue: string }[] = [
  { shot: "M1", time: "1:06–1:13", cue: "Usar fatura de demonstração · manter a leitura inteira na tela" },
  { shot: "M2", time: "1:13–1:21", cue: "Passaporte Energético · consumo, demanda, distribuidora" },
  { shot: "M3", time: "1:21–1:29", cue: "Rotas avaliadas · mercado livre, solar própria, compartilhada" },
  { shot: "M4", time: "1:29–1:40", cue: "Custo total lado a lado · Nenhuma oferta compra posição" },
  { shot: "FIM", time: "fora do vídeo", cue: "Contato · só para quem quer receber as propostas" }
];

const EMPTY_LEAD: LeadData = {
  name: "",
  email: "",
  phone: "",
  companyName: "",
  documentNumber: "",
  distributor: "",
  city: "",
  state: "",
  profile: "company",
  objective: "",
  consentDataProcessing: false,
  optInContact: false
};

// Contato fictício: o modo demonstração não pode carregar dados de pessoas reais.
const DEMO_LEAD: LeadData = {
  name: "Carlos Mendonça",
  email: "contato@padariahorizonte.com.br",
  phone: "(31) 98765-4321",
  companyName: "Padaria Horizonte Ltda",
  documentNumber: "12.345.678/0001-90",
  distributor: "Cemig",
  city: "Belo Horizonte",
  state: "MG",
  profile: "company",
  objective: "Avaliar viabilidade de migração para o Mercado Livre de Energia e redução de custos.",
  consentDataProcessing: true,
  optInContact: true
};

// Fatura vazia: o diagnóstico real só avança com a conta do usuário (enviada ou digitada).
const EMPTY_INVOICE: InvoiceExtractedData = {
  period: "",
  consumptionKwh: 0,
  total: 0,
  contractedDemandKw: 0
};

// Exemplos de demonstração (extractionSource "fixture-*"): nunca viram protocolo real.
const SAMPLE_INVOICE_A4: InvoiceExtractedData = {
  distributor: "Cemig",
  period: "2026-08",
  consumptionKwh: 12480,
  total: 10920,
  contractedDemandKw: 75,
  voltageGroup: "A4",
  tariffFlag: "Amarela",
  fileName: "fatura-sintetica-padaria-agosto-2026.pdf",
  extractionSource: "fixture-pme-a4",
  confidenceScore: 0.98
};

const LAST_STEP = 4;

function browserStorage(): DraftStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function DiagnosticoPage() {
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [maxStep, setMaxStep] = useState<number>(0);
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [showPitchBar, setShowPitchBar] = useState<boolean>(false);
  const [lead, setLead] = useState<LeadData>(EMPTY_LEAD);
  const [invoice, setInvoice] = useState<InvoiceExtractedData>(EMPTY_INVOICE);
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [resumedFromDraft, setResumedFromDraft] = useState<boolean>(false);
  const [selectedProposal, setSelectedProposal] = useState<NormalizedProposal | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<{ protocolId: string; emailDelivered: boolean } | null>(null);

  // /diagnostico?demo=1 liga o modo de gravação; ?perfil=grupo-b pré-seleciona baixa tensão.
  // Fora do modo demo, retoma o rascunho salvo neste navegador (se houver).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("demo")) {
      setDemoMode(true);
      setShowPitchBar(true);
      setLead(DEMO_LEAD);
      setInvoice(SAMPLE_INVOICE_A4);
      setMaxStep(LAST_STEP);
      setHydrated(true);
      return;
    }

    const draft = loadDiagnosticDraft<Partial<LeadData>, InvoiceExtractedData>(browserStorage());
    if (draft && draft.step > 0) {
      setLead({ ...EMPTY_LEAD, ...draft.lead });
      if (draft.invoice) setInvoice(draft.invoice);
      setCurrentStep(draft.step);
      setMaxStep(draft.maxStep);
      setResumedFromDraft(true);
      trackValidationEvent("diagnostico_draft_resumed", undefined, { step: draft.step + 1 });
    } else if (params.get("perfil") === "grupo-b") {
      setLead((prev) => ({
        ...prev,
        profile: "home",
        objective: "Avaliar desconto em geração compartilhada (GD) e dimensionamento solar próprio para Grupo B."
      }));
    }
    setHydrated(true);
  }, []);

  // Salva o progresso a cada etapa (nunca no modo demo nem depois do envio).
  useEffect(() => {
    if (!hydrated || demoMode || submitted) return;
    saveDiagnosticDraft(browserStorage(), { step: currentStep, maxStep, lead, invoice });
  }, [hydrated, demoMode, submitted, currentStep, maxStep, lead, invoice]);

  useEffect(() => {
    trackValidationEvent("diagnostico_step_viewed", undefined, {
      step: currentStep + 1,
      demoMode
    });
  }, [currentStep, demoMode]);

  const goToStep = (step: number) => {
    setResumedFromDraft(false);
    setCurrentStep(step);
    setMaxStep((prev) => Math.max(prev, step));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const proposals = useMemo(() => buildDynamicProposalsForInvoice(invoice), [invoice]);

  // Atalhos de teclado para ensaio e gravação (teclas 1-5, setas e H para ocultar barra de controle)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return;
      }

      if (!demoMode) return;

      if (e.key === "1") setCurrentStep(0);
      else if (e.key === "2") setCurrentStep(1);
      else if (e.key === "3") setCurrentStep(2);
      else if (e.key === "4") setCurrentStep(3);
      else if (e.key === "5") setCurrentStep(4);
      else if (e.key === "h" || e.key === "H") setShowPitchBar((prev) => !prev);
      else if (e.key === "ArrowRight") setCurrentStep((prev) => Math.min(LAST_STEP, prev + 1));
      else if (e.key === "ArrowLeft") setCurrentStep((prev) => Math.max(0, prev - 1));
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [demoMode]);

  const handleInvoiceUploadComplete = (extractedInvoice: InvoiceExtractedData) => {
    // Sem grupo lido da fatura (digitação manual), parte do perfil da landing (?perfil=grupo-b).
    const voltageGroup = extractedInvoice.voltageGroup || (lead.profile === "home" ? "B1" : "A4");
    setInvoice({ ...extractedInvoice, voltageGroup });
    goToStep(1);
  };

  const handleInvoiceReviewComplete = (reviewedInvoice: InvoiceExtractedData) => {
    setInvoice(reviewedInvoice);
    // Valores mudaram: a proposta escolhida antes precisa ser recalculada na etapa de propostas.
    setSelectedProposal(null);
    goToStep(2);
  };

  const handleTechnicalBaselineComplete = () => {
    goToStep(3);
  };

  const handleProposalChosen = (proposal: NormalizedProposal) => {
    setSelectedProposal(proposal);
    goToStep(4);
  };

  const isGroupB = String(invoice.voltageGroup ?? "").toUpperCase().startsWith("B");

  const handleSubmitted = () => {
    setSubmitted(true);
    setResumedFromDraft(false);
    clearDiagnosticDraft(browserStorage());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmitIntake = async (validatedLead: LeadData) => {
    setLead(validatedLead);
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/intakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: validatedLead.name,
          email: validatedLead.email,
          phone: validatedLead.phone,
          companyName: validatedLead.companyName,
          documentNumber: validatedLead.documentNumber,
          city: validatedLead.city,
          state: validatedLead.state,
          profile: validatedLead.profile,
          objective: validatedLead.objective,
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
          consentGranted: validatedLead.consentDataProcessing,
          optInContact: validatedLead.optInContact,
          attribution: readAttribution()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || "Não foi possível registrar o diagnóstico no momento.");
      }
      setSubmission({
        protocolId: String(data.id || `INT-${Date.now()}`),
        emailDelivered: Boolean(data.emailDelivered)
      });
      handleSubmitted();
      trackValidationEvent("pme_intake_submitted", assignPmeVariant(getValidationSessionId()), {
        distributor: String(invoice.distributor || "desconhecida"),
        voltageGroup: String(invoice.voltageGroup || "nao-informado"),
        persisted: Boolean(data.persisted)
      });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Erro de conexão ao enviar o diagnóstico.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Novo diagnóstico (outra unidade): mantém o contato, zera a fatura.
  const handleRestart = () => {
    setSubmitted(false);
    setSubmission(null);
    setSelectedProposal(null);
    setResumedFromDraft(false);
    setInvoice(demoMode ? SAMPLE_INVOICE_A4 : EMPTY_INVOICE);
    setMaxStep(demoMode ? LAST_STEP : 0);
    goToStep(0);
  };

  // Recomeçar do zero: descarta o rascunho salvo e os dados preenchidos.
  const handleDiscardDraft = () => {
    clearDiagnosticDraft(browserStorage());
    setResumedFromDraft(false);
    setLead(EMPTY_LEAD);
    setInvoice(EMPTY_INVOICE);
    setSelectedProposal(null);
    setMaxStep(0);
    setCurrentStep(0);
    trackValidationEvent("diagnostico_draft_discarded", undefined, {});
  };

  const handleUseOwnInvoice = () => {
    setInvoice(EMPTY_INVOICE);
    goToStep(0);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)]">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
        {/* Barra Auxiliar do Modo de Gravação e Pitch Deck (Pressione 'H' para ocultar na gravação) */}
        {demoMode && showPitchBar && (
          <div className="mb-6 p-3 rounded-2xl bg-[var(--card)] border border-[var(--color-milet-amber)]/30 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-milet-amber)] animate-pulse" />
              <span className="font-bold text-[var(--foreground)] flex items-center gap-1.5">
                <VideoCamera weight="fill" className="w-4 h-4 text-[var(--color-milet-amber)]" />
                <span>Pitch Supernova 2026:</span>
              </span>
              <span className="font-mono px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
                {PITCH_CUES[currentStep]?.shot} ({PITCH_CUES[currentStep]?.time})
              </span>
              <span className="text-[var(--foreground)]/70 hidden sm:inline truncate max-w-md">
                {PITCH_CUES[currentStep]?.cue}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-[var(--foreground)]/50 hidden md:inline">
                Atalhos: Teclas 1-5 | Setas | [H] Ocultar
              </span>
              <button
                type="button"
                onClick={() => setShowPitchBar(false)}
                title="Ocultar barra de auxílio para gravar tela limpa (ou pressione tecla H)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]/70 hover:text-[var(--foreground)] transition-colors cursor-pointer text-[11px]"
              >
                <EyeSlash weight="bold" className="w-3.5 h-3.5" />
                <span>Ocultar Barra</span>
              </button>
            </div>
          </div>
        )}

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[var(--foreground)]/60 mb-6">
          <Link href="/" className="hover:text-[var(--color-milet-amber)]">Início</Link>
          <span>/</span>
          <span className="font-semibold text-[var(--foreground)]">Diagnóstico de Energia</span>
        </div>

        {resumedFromDraft ? (
          <div className="mb-6 p-3.5 rounded-xl bg-[var(--card)] border border-[var(--color-milet-amber)]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--foreground)]/80">
              <ArrowCounterClockwise weight="bold" className="w-4 h-4 text-[var(--color-milet-amber)] shrink-0" />
              <span>
                <strong className="text-[var(--foreground)]">Continuamos de onde você parou.</strong> Seus dados ficam salvos só neste navegador por até 7 dias.
              </span>
            </div>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] font-semibold text-[var(--foreground)]/75 hover:text-[var(--foreground)] hover:border-[var(--color-milet-amber)]/50 transition-colors cursor-pointer"
            >
              Recomeçar do zero
            </button>
          </div>
        ) : null}

        {/* Stepper Progressivo: só volta para etapas já alcançadas */}
        <DiagnosticStepper
          currentStep={currentStep}
          maxStep={maxStep}
          onStepClick={(step) => setCurrentStep(step)}
        />

        {/* Telas Dinâmicas do Stepper */}
        <AnimatePresence mode="wait">
          {hydrated ? (
          <motion.div
            key={submission ? "sucesso" : currentStep}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
          >
            {submission ? (
              <DiagnosticSuccess
                lead={lead}
                protocolId={submission.protocolId}
                emailDelivered={submission.emailDelivered}
                onRestart={handleRestart}
              />
            ) : (
              <>
                {currentStep === 0 && (
                  <StepInvoiceUpload
                    initialInvoice={invoice}
                    onComplete={handleInvoiceUploadComplete}
                  />
                )}

                {currentStep === 1 && (
                  <StepInvoiceReview
                    invoice={invoice}
                    onBack={() => setCurrentStep(0)}
                    onComplete={handleInvoiceReviewComplete}
                  />
                )}

                {currentStep === 2 && (
                  <StepTechnicalBaseline
                    invoice={invoice}
                    leadCity={lead.city}
                    leadState={lead.state}
                    onBack={() => setCurrentStep(1)}
                    onComplete={handleTechnicalBaselineComplete}
                  />
                )}

                {currentStep === 3 && (
                  <StepProposalsAllIn
                    invoice={invoice}
                    proposals={proposals}
                    initialSelectedId={selectedProposal?.id}
                    onBack={() => setCurrentStep(2)}
                    onContinue={handleProposalChosen}
                    onUseOwnInvoice={handleUseOwnInvoice}
                  />
                )}

                {currentStep === 4 && (
                  <StepLeadTriage
                    key={demoMode ? "demo" : "live"}
                    initialLead={lead}
                    isGroupB={isGroupB}
                    selectedProposal={selectedProposal}
                    isSubmitting={isSubmitting}
                    errorMessage={submitError}
                    onBack={() => setCurrentStep(3)}
                    onComplete={(validatedLead) => void handleSubmitIntake(validatedLead)}
                  />
                )}
              </>
            )}
          </motion.div>
          ) : null}
        </AnimatePresence>
      </main>

      <Footer />
    </div>
  );
}
