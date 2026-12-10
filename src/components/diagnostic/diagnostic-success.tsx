"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle, Printer } from "@phosphor-icons/react";
import { trackValidationEvent } from "@/lib/experiment-tracking";
import type { LeadData } from "./step-lead-triage";

interface DiagnosticSuccessProps {
  lead: LeadData;
  protocolId: string;
  emailDelivered: boolean;
  onRestart: () => void;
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

export function DiagnosticSuccess({ lead, protocolId, emailDelivered, onRestart }: DiagnosticSuccessProps) {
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
            onClick={() => window.print()}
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
