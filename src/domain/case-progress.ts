// Etapas internas do concierge (portal admin, coluna public_intakes.stage) traduzidas
// para a linguagem de quem acompanha o próprio caso no portal do consumidor.

export type CaseProgressState = "done" | "current" | "pending";

export interface CaseProgressStep {
  stage: string;
  title: string;
  detail: string;
}

export const CASE_PROGRESS_STEPS: readonly CaseProgressStep[] = [
  {
    stage: "Triagem",
    title: "Recebemos sua conta",
    detail: "Seu diagnóstico entrou na fila da equipe técnica."
  },
  {
    stage: "OCR Validado",
    title: "Fatura conferida",
    detail: "Um especialista revisou os valores e o enquadramento tarifário."
  },
  {
    stage: "Em Cotação (RFQ)",
    title: "Cotando com parceiros",
    detail: "Comercializadoras e usinas preparam propostas sem ver seu nome nem CNPJ."
  },
  {
    stage: "Carta de Denúncia",
    title: "Migração em andamento",
    detail: "Cuidamos do pedido junto à distribuidora com a proposta que você escolheu."
  },
  {
    stage: "Ativo / Autopilot",
    title: "Economia ativa",
    detail: "Seguimos conferindo sua conta todo mês."
  }
];

export function describeCaseProgress(
  stage: string | null | undefined
): (CaseProgressStep & { state: CaseProgressState })[] {
  const currentIndex = Math.max(
    0,
    CASE_PROGRESS_STEPS.findIndex((step) => step.stage === stage)
  );
  return CASE_PROGRESS_STEPS.map((step, index) => ({
    ...step,
    state: index < currentIndex ? "done" : index === currentIndex ? "current" : "pending"
  }));
}
