"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle,
  Eye,
  Factory,
  Lock,
  PaperPlaneTilt
} from "@phosphor-icons/react";
import { formatCurrencyBRL } from "@/domain/energy-engine";
import {
  maskLeadForSupplier,
  type PortalCaseInput
} from "@/domain/matching-engine";

const PIPELINE_CASES: readonly PortalCaseInput[] = [
  {
    id: "case-padaria-0001",
    tenantId: "t-consumidor-1",
    companyName: "Padaria Horizonte Ltda",
    documentNumber: "12.345.678/0001-90",
    distributor: "Cemig",
    submarket: "SE/CO",
    voltageGroup: "A4",
    consumptionKwh: 12480,
    contractedDemandKw: 75,
    baselineTotalBrl: 10920,
    consentShared: true
  },
  {
    id: "case-metal-0042",
    tenantId: "t-consumidor-2",
    companyName: "Metalúrgica Modelo S.A.",
    documentNumber: "33.987.654/0001-12",
    distributor: "CPFL Paulista",
    submarket: "SE/CO",
    voltageGroup: "A4",
    consumptionKwh: 42500,
    contractedDemandKw: 180,
    baselineTotalBrl: 34850,
    consentShared: false
  }
];

interface SubmittedProposalRow {
  id: string;
  caseId: string;
  proposalType: string;
  discountPercentage: number;
  contractTermMonths: number;
  status: string;
  createdAt: string;
}

export default function SupplierPortalPage() {
  const [pipelineCases, setPipelineCases] = useState<readonly PortalCaseInput[]>(PIPELINE_CASES);
  const [selectedLeadId, setSelectedLeadId] = useState<string>(PIPELINE_CASES[0]!.id);
  const [submittedProposals, setSubmittedProposals] = useState<SubmittedProposalRow[]>([]);
  const [dataSource, setDataSource] = useState<"loading" | "postgres" | "demo_memory">("loading");
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [energyCostBrl, setEnergyCostBrl] = useState<number>(4990);
  const [residualBrl, setResidualBrl] = useState<number>(2940);
  const [taxesBrl, setTaxesBrl] = useState<number>(1600);
  const [termMonths, setTermMonths] = useState<number>(24);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);
  const miletFeeBrl = 190;

  const syncSimulatorForLead = (lead: PortalCaseInput) => {
    const base = lead.baselineTotalBrl;
    setSelectedLeadId(lead.id);
    setEnergyCostBrl(Math.max(100, Math.round(base * 0.45)));
    setResidualBrl(Math.max(0, Math.round(base * 0.25)));
    setTaxesBrl(Math.max(0, Math.round(base * 0.14)));
  };

  useEffect(() => {
    fetch("/api/portal/data")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.source === "postgres" && payload.data) {
          setDataSource("postgres");
          if (Array.isArray(payload.data.leads)) {
            const dbLeads: PortalCaseInput[] = payload.data.leads.map((l: Record<string, unknown>) => ({
              id: String(l.id),
              tenantId: `t-intake-${String(l.id).slice(0, 8)}`,
              companyName: String(l.companyLabel || "Unidade Anonimizada"),
              documentNumber: String(l.maskedDocument || "**.***.***/****-**"),
              distributor: String(l.distributor || "Cemig"),
              submarket: (l.submarket || "SE/CO") as "SE/CO",
              voltageGroup: String(l.voltageGroup || "A4"),
              consumptionKwh: Number(l.consumptionKwh || 0),
              contractedDemandKw: Number(l.contractedDemandKw || 0),
              baselineTotalBrl: Number(l.baselineTotalBrl || 0),
              consentShared: Boolean(l.identityRevealed)
            }));
            setPipelineCases(dbLeads);
            if (dbLeads.length > 0) {
              syncSimulatorForLead(dbLeads[0]!);
            }
          }
          if (Array.isArray(payload.data.proposals)) {
            setSubmittedProposals(
              payload.data.proposals.map((p: Record<string, unknown>) => ({
                id: String(p.id),
                caseId: String(p.case_id),
                proposalType: String(p.proposal_type),
                discountPercentage: Number(p.discount_percentage || 0),
                contractTermMonths: Number(p.contract_term_months || 24),
                status: String(p.status),
                createdAt: String(p.created_at ?? new Date().toISOString())
              }))
            );
          }
        } else {
          setDataSource("demo_memory");
        }
      })
      .catch(() => setDataSource("demo_memory"));
  }, []);

  const maskedPipeline = useMemo(
    () =>
      pipelineCases.map((item) => ({
        raw: item,
        masked: maskLeadForSupplier(item, revealedIds.includes(item.id))
      })),
    [pipelineCases, revealedIds]
  );

  const selectedLead = pipelineCases.find((item) => item.id === selectedLeadId) ?? pipelineCases[0];
  const totalAllIn = energyCostBrl + residualBrl + taxesBrl + miletFeeBrl;
  const baseline = selectedLead?.baselineTotalBrl ?? 0;
  const saving = baseline - totalAllIn;
  const savingPercent = baseline > 0 ? ((saving / baseline) * 100).toFixed(1) : "0.0";

  const handleSubmitProposal = async () => {
    const targetCaseId = selectedLead?.id;
    if (!targetCaseId) return;
    const discountPct = Number(savingPercent) > 0 ? Number(savingPercent) : 10;
    if (dataSource === "postgres") {
      const res = await fetch("/api/portal/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_proposal",
          payload: {
            caseId: targetCaseId,
            discountPercentage: discountPct,
            contractTermMonths: termMonths
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        setSubmittedProposals((prev) => [
          {
            id: String(data.proposalId),
            caseId: targetCaseId,
            proposalType: "ACL_VAREJISTA",
            discountPercentage: discountPct,
            contractTermMonths: termMonths,
            status: "SUBMITTED",
            createdAt: new Date().toISOString()
          },
          ...prev
        ]);
        setSubmittedNote(
          `Proposta ACL ${termMonths}m (${formatCurrencyBRL(totalAllIn)}/mês All-In) gravada no PostgreSQL (${data.proposalId}).`
        );
        return;
      }
    }
    setSubmittedProposals((prev) => [
      {
        id: `prop-local-${prev.length + 1}`,
        caseId: targetCaseId,
        proposalType: "ACL_VAREJISTA",
        discountPercentage: discountPct,
        contractTermMonths: termMonths,
        status: "SUBMITTED",
        createdAt: new Date().toISOString()
      },
      ...prev
    ]);
    setSubmittedNote(
      `Proposta ACL ${termMonths}m estruturada em ${formatCurrencyBRL(totalAllIn)}/mês All-In e vinculada ao caso ${targetCaseId}.`
    );
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
          <Factory weight="duotone" className="w-4 h-4" />
          <span>Mesa B2B · Comercializadora Varejista</span>
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]/75">
            {dataSource === "postgres" ? "PostgreSQL Live" : dataSource === "loading" ? "Sincronizando..." : "Modo Demo Local"}
          </span>
        </div>
        <h1 className="font-serif text-3xl font-bold tracking-tight">
          Originacão de Demandas Auditadas (SE/CO)
        </h1>
        <p className="text-sm text-[var(--foreground)]/70 max-w-3xl">
          Leads são entregues com curva de carga e grupo tarifário validados, mantendo PII mascarada até o aceite formal e consentimento do consumidor.
        </p>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {maskedPipeline.length === 0 ? (
          <div className="lg:col-span-2 p-6 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--card)] text-sm text-[var(--foreground)]/70">
            Nenhum lead qualificado na fila do PostgreSQL no momento. Novos diagnósticos enviados em `/diagnostico` aparecerão aqui automaticamente.
          </div>
        ) : (
          maskedPipeline.map(({ raw, masked }) => (
            <div
              key={raw.id}
              className={`p-5 rounded-2xl bg-[var(--card)] border space-y-4 ${
                selectedLead?.id === raw.id
                  ? "border-[var(--color-milet-amber)] ring-2 ring-[var(--color-milet-amber)]/20"
                  : "border-[var(--border)]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-sm">{masked.companyLabel}</div>
                  <div className="font-mono text-xs text-[var(--foreground)]/65">
                    CNPJ: {masked.maskedDocument}
                  </div>
                </div>
                <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-[var(--background)] border border-[var(--border)]">
                  {masked.distributor} · {masked.voltageGroup}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <div className="text-[var(--foreground)]/60">Consumo Médio</div>
                  <div className="font-mono font-bold text-sm">
                    {masked.consumptionKwh.toLocaleString("pt-BR")} kWh/mês
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <div className="text-[var(--foreground)]/60">Demanda</div>
                  <div className="font-mono font-bold text-sm">
                    {masked.contractedDemandKw} kW
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                  <div className="text-[var(--foreground)]/60">Fatura Base</div>
                  <div className="font-mono font-bold text-sm">
                    {formatCurrencyBRL(raw.baselineTotalBrl)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-[11px] flex items-center gap-1.5 text-[var(--foreground)]/70">
                  {raw.consentShared ? (
                    <Eye weight="fill" className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Lock weight="fill" className="w-4 h-4 text-amber-500" />
                  )}
                  <span>
                    {raw.consentShared
                      ? "Consumidor autorizou abertura após aceite"
                      : "Consentimento pendente · mascaramento forçado"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => syncSimulatorForLead(raw)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--background)] border border-[var(--border-strong)] hover:border-[var(--color-milet-amber)] cursor-pointer"
                  >
                    {selectedLead?.id === raw.id ? "Selecionado" : "Cotar este lead"}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleReveal(raw.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--background)] border border-[var(--border-strong)] hover:border-[var(--color-milet-amber)] cursor-pointer"
                  >
                    {revealedIds.includes(raw.id) ? "Mascarar Lead" : "Simular Aceite Formal"}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-5">
        <div>
          <h2 className="font-serif text-xl font-bold">
            Simulador de Proposta ACL Varejista {selectedLead ? `(${selectedLead.distributor} · Base ${formatCurrencyBRL(selectedLead.baselineTotalBrl)})` : ""}
          </h2>
          <p className="text-xs text-[var(--foreground)]/70">
            A taxa de sucesso da Milet ({formatCurrencyBRL(miletFeeBrl)}/mês) compõe automaticamente a régua All-In exibida ao cliente.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-semibold">Energia Contratada (R$)</span>
            <input
              type="number"
              value={energyCostBrl}
              onChange={(e) => setEnergyCostBrl(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-strong)] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold">Fio Residual {selectedLead?.distributor ?? "Distribuidora"} (R$)</span>
            <input
              type="number"
              value={residualBrl}
              onChange={(e) => setResidualBrl(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-strong)] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold">Tributos &amp; CCEE (R$)</span>
            <input
              type="number"
              value={taxesBrl}
              onChange={(e) => setTaxesBrl(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-strong)] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold">Prazo (Meses)</span>
            <select
              value={termMonths}
              onChange={(e) => setTermMonths(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-strong)] font-mono"
            >
              <option value={12}>12 meses</option>
              <option value={24}>24 meses</option>
              <option value={36}>36 meses</option>
            </select>
          </label>
        </div>

        <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5 text-xs">
            <div>
              Total All-In: <strong className="font-mono text-base">{formatCurrencyBRL(totalAllIn)}</strong>/mês
            </div>
            <div className="text-emerald-600 font-semibold">
              Economia entregue ao consumidor: {formatCurrencyBRL(saving)}/mês ({savingPercent}%)
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedLead}
            onClick={() => void handleSubmitProposal()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white milet-amber-gradient cursor-pointer disabled:opacity-50"
          >
            <PaperPlaneTilt weight="bold" className="w-4 h-4" />
            <span>Enviar Proposta Equalizada</span>
          </button>
        </div>

        {submittedNote ? (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
            <CheckCircle weight="fill" className="w-4 h-4 shrink-0" />
            <span>{submittedNote}</span>
          </div>
        ) : null}
      </section>

      {submittedProposals.length > 0 ? (
        <section className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
          <h2 className="font-serif text-xl font-bold">Propostas Enviadas ({submittedProposals.length})</h2>
          <div className="space-y-2">
            {submittedProposals.map((prop) => (
              <div
                key={prop.id}
                className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 font-mono">
                  <span className="font-bold">{prop.id}</span>
                  <span className="text-[var(--foreground)]/60">Caso: {prop.caseId.slice(0, 12)}</span>
                </div>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-emerald-600 font-semibold">-{prop.discountPercentage}% · {prop.contractTermMonths}m</span>
                  <span className="px-2 py-0.5 rounded-full border border-[var(--border)]">{prop.status}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
