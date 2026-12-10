"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ShieldCheck, CheckCircle, WarningCircle, Scales, Lightning, ChartPieSlice, SunHorizon } from "@phosphor-icons/react";
import { formatCurrencyBRL, evaluateEligibility, type EligibilityResult } from "@/domain/energy-engine";
import type { InvoiceExtractedData } from "./step-invoice-upload";
import type { SolarSystemSizing } from "@/lib/solar-sizing";

interface AneelTariffView {
  modalidade: string;
  postoTarifario: string;
  unidade: string;
  vlrTusd: number;
  vlrTe: number;
  resolucao: string;
}

interface StepTechnicalBaselineProps {
  invoice: InvoiceExtractedData;
  leadCity?: string;
  leadState?: string;
  onBack: () => void;
  onComplete: () => void;
}

export function StepTechnicalBaseline({ invoice, leadCity, leadState, onBack, onComplete }: StepTechnicalBaselineProps) {
  // A conferência já validou valor e consumo > 0; nada de números de exemplo como reserva.
  const total = Number(invoice.total) || 0;
  const kwh = Number(invoice.consumptionKwh) || 0;
  const demandKw = Number(invoice.contractedDemandKw) || 0;
  const eligibility: EligibilityResult[] = evaluateEligibility(invoice);
  const [aneelTariffs, setAneelTariffs] = useState<AneelTariffView[]>([]);
  const [aneelAgent, setAneelAgent] = useState<string | null>(null);
  const [solarSizing, setSolarSizing] = useState<SolarSystemSizing | null>(null);

  useEffect(() => {
    if (!invoice.distributor) return;
    const params = new URLSearchParams({
      distributor: invoice.distributor,
      voltageGroup: invoice.voltageGroup || "A4"
    });
    fetch(`/api/tariffs?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.records && Array.isArray(data.records) && data.records.length > 0) {
          setAneelTariffs(data.records.slice(0, 3));
          setAneelAgent(String(data.sigAgente || invoice.distributor));
        }
      })
      .catch(() => {});
  }, [invoice.distributor, invoice.voltageGroup]);

  useEffect(() => {
    if (!kwh || kwh <= 0) return;
    const params = new URLSearchParams({ consumptionKwh: String(kwh) });
    if (invoice.postalCode) params.set("postalCode", invoice.postalCode);
    if (leadCity) params.set("city", leadCity);
    if (leadState) params.set("state", leadState);
    if (invoice.distributor) params.set("distributor", invoice.distributor);

    fetch(`/api/solar?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.recommendedKwp) {
          setSolarSizing(data as SolarSystemSizing);
        }
      })
      .catch(() => {});
  }, [kwh, invoice.postalCode, leadCity, leadState, invoice.distributor]);

  // Decomposição calculada proporcional de custos regulatórios do setor elétrico brasileiro.
  // Bandeira verde não tem acréscimo: a parcela de bandeiras volta para a energia.
  const flagsShare = invoice.tariffFlag && invoice.tariffFlag !== "Verde" ? 0.04 : 0;
  const energyCost = Math.round(total * (0.53 - flagsShare));
  const distributionCost = Math.round(total * 0.28);
  const taxesCost = Math.round(total * 0.19);
  const flagsCost = total - (energyCost + distributionCost + taxesCost);

  const energyPercent = Math.round((energyCost / total) * 100);
  const distributionPercent = Math.round((distributionCost / total) * 100);
  const taxesPercent = Math.round((taxesCost / total) * 100);
  const flagsPercent = 100 - (energyPercent + distributionPercent + taxesPercent);

  return (
    <div className="space-y-8">
      {/* Header da seção */}
      <div className="space-y-2">
        <span className="text-xs uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold">
          Etapa 4 de 5
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
          Diagnóstico &amp; Decomposição da Fatura
        </h2>
        <p className="text-sm text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
          O custo da conta de energia é composto por quatro parcelas regulatórias. No Mercado Livre, você negocia apenas a energia líquida e mantém o pagamento da rede à distribuidora.
        </p>
      </div>

      {/* Cartões Gigantes de Impacto SCR-03: R$ 10.920 e 12.480 kWh */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xs space-y-1 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs font-mono uppercase text-[var(--foreground)]/60">
            <span>Custo Total Atual</span>
            <span className="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">Baseline Mensal</span>
          </div>
          <div className="font-serif font-bold text-4xl sm:text-5xl text-[var(--foreground)] tracking-tight pt-1">
            {formatCurrencyBRL(total)}
            <span className="text-xs font-sans font-normal text-[var(--foreground)]/50 ml-1">/mês</span>
          </div>
          <p className="text-xs text-[var(--foreground)]/60 pt-1">
            {invoice.distributor ? `Gasto com a ${invoice.distributor} · ` : ""}
            {kwh > 0 ? `Tarifa média de R$ ${(total / kwh).toFixed(2).replace(".", ",")}/kWh.` : "Informe o consumo para calcular a tarifa média."}
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xs space-y-1 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs font-mono uppercase text-[var(--foreground)]/60">
            <span>Consumo Faturado</span>
            <span className="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">Volume Mensal</span>
          </div>
          <div className="font-serif font-bold text-4xl sm:text-5xl text-[var(--foreground)] tracking-tight pt-1">
            {Number(kwh).toLocaleString("pt-BR")}
            <span className="text-xs font-sans font-normal text-[var(--foreground)]/50 ml-1">kWh/mês</span>
          </div>
          <p className="text-xs text-[var(--foreground)]/60 pt-1">
            {demandKw > 0
              ? `Demanda contratada de ${demandKw} kW${invoice.tariffModality ? ` · ${invoice.tariffModality}` : ""}.`
              : "Sem demanda contratada (baixa tensão)."}
          </p>
        </div>
      </div>

      {aneelTariffs.length > 0 ? (
        <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
              Referência Oficial ANEEL (Dados Abertos · {aneelAgent} · {invoice.voltageGroup || "A4"})
            </div>
            <span className="text-[11px] font-mono text-[var(--foreground)]/60">
              {aneelTariffs[0]?.resolucao}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {aneelTariffs.map((t, idx) => (
              <div key={`${t.modalidade}-${t.postoTarifario}-${idx}`} className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1">
                <div className="font-semibold text-[var(--foreground)]">
                  {t.modalidade} · {t.postoTarifario}
                </div>
                <div className="font-mono text-[11px] text-[var(--foreground)]/75">
                  TUSD: R$ {t.vlrTusd.toFixed(2)}/{t.unidade} · TE: R$ {t.vlrTe.toFixed(2)}/{t.unidade}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {solarSizing ? (
        <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <SunHorizon weight="fill" className="w-4 h-4" />
              <span>
                Dimensionamento de Usina Solar Própria ({solarSizing.geocode.city || "Brasil"}/{solarSizing.geocode.state || "BR"})
              </span>
            </div>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]/70">
              {solarSizing.irradiance.source === "pvgis_satellite"
                ? "Satélite PVGIS (Comissão Europeia)"
                : "Irradiância regional de referência"}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="text-[var(--foreground)]/60">Potência Sugerida</div>
              <div className="font-mono font-bold text-base text-[var(--foreground)]">
                {solarSizing.recommendedKwp.toLocaleString("pt-BR")} kWp
              </div>
              <div className="text-[11px] text-[var(--foreground)]/60">Inclinação ótima {solarSizing.irradiance.optimalTiltDeg}°</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="text-[var(--foreground)]/60">Geração Estimada</div>
              <div className="font-mono font-bold text-base text-emerald-600">
                {solarSizing.estimatedMonthlyGenKwh.toLocaleString("pt-BR")} kWh/mês
              </div>
              <div className="text-[11px] text-[var(--foreground)]/60">
                {solarSizing.irradiance.dailyYieldKwhPerKwp.toFixed(2).replace(".", ",")} kWh/kWp/dia
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="text-[var(--foreground)]/60">Área de Telhado / Solo</div>
              <div className="font-mono font-bold text-base text-[var(--foreground)]">
                {solarSizing.estimatedRoofAreaM2.toLocaleString("pt-BR")} m²
              </div>
              <div className="text-[11px] text-[var(--foreground)]/60">Lat {solarSizing.geocode.lat.toFixed(2)} · Lon {solarSizing.geocode.lon.toFixed(2)}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="text-[var(--foreground)]/60">CAPEX Referencial</div>
              <div className="font-mono font-bold text-base text-[var(--foreground)]">
                {formatCurrencyBRL(solarSizing.estimatedCapexBrl)}
              </div>
              <div className="text-[11px] text-[var(--foreground)]/60">Estimativa turnkey para cotação</div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Gráfico Visual Empilhado de Baseline */}
      <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="font-serif font-bold text-base text-[var(--foreground)] flex items-center gap-2">
            <ChartPieSlice weight="bold" className="w-5 h-5 text-[var(--color-milet-amber)]" />
            <span>Decomposição da Fatura Atual</span>
          </h3>
          <span className="text-xs font-mono text-[var(--foreground)]/60">Total: 100% faturado</span>
        </div>

        <div className="space-y-3">
          {/* Barra Proporcional Empilhada */}
          <div className="h-7 w-full rounded-xl overflow-hidden flex shadow-xs border border-[var(--border)]">
            <div
              style={{ width: `${energyPercent}%` }}
              className="milet-amber-gradient flex items-center justify-center text-[10px] font-bold text-white truncate px-1 transition-all duration-500"
              title={`Energia Líquida: ${formatCurrencyBRL(energyCost)} (${energyPercent}%)`}
            >
              Energia ({energyPercent}%)
            </div>
            <div
              style={{ width: `${distributionPercent}%` }}
              className="bg-[#C55221] flex items-center justify-center text-[10px] font-bold text-white truncate px-1 transition-all duration-500"
              title={`Distribuição/Fio TUSD: ${formatCurrencyBRL(distributionCost)} (${distributionPercent}%)`}
            >
              Fio TUSD ({distributionPercent}%)
            </div>
            <div
              style={{ width: `${taxesPercent}%` }}
              className="bg-[#1B1916] dark:bg-[#38332C] flex items-center justify-center text-[10px] font-bold text-white truncate px-1 transition-all duration-500"
              title={`Tributos ICMS/PIS/COFINS: ${formatCurrencyBRL(taxesCost)} (${taxesPercent}%)`}
            >
              Tributos ({taxesPercent}%)
            </div>
            <div
              style={{ width: `${flagsPercent}%` }}
              className="bg-amber-600 flex items-center justify-center text-[10px] font-bold text-white truncate px-1 transition-all duration-500"
              title={`Bandeiras e Encargos: ${formatCurrencyBRL(flagsCost)} (${flagsPercent}%)`}
            >
              {flagsPercent >= 8 ? `Bandeiras (${flagsPercent}%)` : null}
            </div>
          </div>

          {/* Cards dos 4 Componentes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] font-bold mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-milet-amber)] shrink-0" />
                <span>Energia (TE)</span>
              </div>
              <div className="font-bold text-sm text-[var(--foreground)]">{formatCurrencyBRL(energyCost)}</div>
              <div className="text-[11px] text-[var(--foreground)]/60">Negociável no Mercado Livre</div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="flex items-center gap-1.5 text-xs text-[#C55221] font-bold mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C55221] shrink-0" />
                <span>Fio / Rede (TUSD)</span>
              </div>
              <div className="font-bold text-sm text-[var(--foreground)]">{formatCurrencyBRL(distributionCost)}</div>
              <div className="text-[11px] text-[var(--foreground)]/60">Tarifa regulada ANEEL</div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="flex items-center gap-1.5 text-xs text-[var(--foreground)]/80 font-bold mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1B1916] dark:bg-[#38332C] shrink-0" />
                <span>Tributos</span>
              </div>
              <div className="font-bold text-sm text-[var(--foreground)]">{formatCurrencyBRL(taxesCost)}</div>
              <div className="text-[11px] text-[var(--foreground)]/60">ICMS, PIS e COFINS</div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div className="flex items-center gap-1.5 text-xs text-amber-600 font-bold mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600 shrink-0" />
                <span>Bandeiras</span>
              </div>
              <div className="font-bold text-sm text-[var(--foreground)]">{formatCurrencyBRL(flagsCost)}</div>
              <div className="text-[11px] text-[var(--foreground)]/60">Encargos hídricos</div>
            </div>
          </div>
        </div>
      </div>

      {/* Seção com o Título Oficial do Vídeo: "Rotas de Suprimento Avaliadas" */}
      <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="font-serif font-bold text-base text-[var(--foreground)] flex items-center gap-2">
            <ShieldCheck weight="fill" className="w-5 h-5 text-[var(--color-milet-amber)]" />
            <span>Rotas de Suprimento Avaliadas</span>
          </h3>
          <span className="text-xs px-2.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]/70">
            Regulação ANEEL · Portaria 50/2022
          </span>
        </div>

        <div className="space-y-3">
          {eligibility.map((item, index) => {
            const isEligible = item.status === "eligible";
            const isReview = item.status === "review";

            return (
              <div
                key={index}
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isEligible
                    ? "bg-emerald-500/5 border-emerald-500/20"
                    : isReview
                    ? "bg-amber-500/5 border-amber-500/20"
                    : "bg-[var(--background)] border-[var(--border)] opacity-60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {isEligible ? (
                      <CheckCircle weight="fill" className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : isReview ? (
                      <WarningCircle weight="fill" className="w-5 h-5 text-amber-600 shrink-0" />
                    ) : (
                      <Scales weight="bold" className="w-5 h-5 text-[var(--foreground)]/40 shrink-0" />
                    )}
                    <h4 className="font-bold text-sm text-[var(--foreground)]">{item.route}</h4>
                  </div>
                  <p className="text-xs text-[var(--foreground)]/70 leading-relaxed pl-7">
                    {item.reason}
                  </p>
                </div>

                <div className="shrink-0 pl-7 sm:pl-0">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      isEligible
                        ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                        : isReview
                        ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                        : "bg-[var(--foreground)]/10 text-[var(--foreground)]/60"
                    }`}
                  >
                    {isEligible ? "Elegível Agora" : isReview ? "Requer análise" : "Inelegível"}
                  </span>
                </div>
              </div>
            );
          })}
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
          <span>Voltar para Conferência</span>
        </button>

        <button
          type="button"
          onClick={onComplete}
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white milet-amber-gradient shadow-md hover:brightness-105 transition-all duration-200 active:scale-98 cursor-pointer"
        >
          <span>Comparar propostas</span>
          <ArrowRight weight="bold" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
