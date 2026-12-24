"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, CheckCircle, Info, Lightning, SunHorizon, XCircle } from "@phosphor-icons/react";
import {
  FLAT_TARIFF_PREMIUM_RANGE,
  HORA_CERTA_STAGES,
  averageOfMonths,
  classifyHoraCerta,
  formatHoraCertaDate,
  parseKwhInput,
  type HoraCertaConnection,
  type HoraCertaGeneration,
  type HoraCertaResult
} from "@/domain/hora-certa";
import { trackValidationEvent } from "@/lib/experiment-tracking";

const kwhFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const MONTH_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;
const shortStageDate = (yearMonth: string) => {
  const [year, month] = yearMonth.split("-");
  return `${MONTH_ABBR[Number(month) - 1]}/${year}`;
};
const fmtKwh = (value: number) => `${kwhFormatter.format(value)} kWh`;

const CONNECTION_OPTIONS: { value: HoraCertaConnection; label: string; hint: string }[] = [
  { value: "baixa", label: "Baixa tensão", hint: "Grupo B: subgrupos B1, B2 ou B3 na conta" },
  { value: "media-alta", label: "Média ou alta tensão", hint: "Grupo A: A4, A3 ou demanda contratada" }
];

const GENERATION_OPTIONS: { value: HoraCertaGeneration; label: string }[] = [
  { value: "nenhuma", label: "Não tenho" },
  { value: "gd1", label: "Pedido até 07/01/2023" },
  { value: "gd2-gd3", label: "Pedido depois de 07/01/2023" },
  { value: "nova", label: "Ainda vou instalar" }
];

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`rounded-xl border px-3.5 py-2.5 text-left text-sm outline-none transition-[border-color,background-color,transform] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] active:scale-[0.98] ${
                active
                  ? "border-[var(--color-milet-amber)] bg-[var(--color-milet-amber)]/10 font-semibold"
                  : "border-[var(--border)] bg-[var(--background)] hover:border-[var(--color-milet-amber)]/50"
              }`}
            >
              <span className="block">{option.label}</span>
              {option.hint ? (
                <span className="mt-0.5 block text-xs font-normal text-[var(--foreground)]/60">{option.hint}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function KwhField({
  id,
  label,
  value,
  onChange,
  describedBy,
  placeholder
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">
        {label}
      </label>
      <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--background)] transition-[border-color,box-shadow] duration-150 focus-within:border-[var(--color-milet-amber)] focus-within:ring-2 focus-within:ring-[var(--color-milet-amber)]/30">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className="w-full bg-transparent px-3.5 py-3 font-mono text-lg tabular-nums outline-none placeholder:text-[var(--foreground)]/30"
        />
        <span className="pr-3.5 font-mono text-sm text-[var(--foreground)]/55">kWh/mês</span>
      </div>
    </div>
  );
}

function MonthAverageHelper({ onUse }: { onUse: (average: number) => void }) {
  const [months, setMonths] = useState<string[]>(() => Array.from({ length: 12 }, () => ""));
  const average = averageOfMonths(months.map(parseKwhInput));
  const filled = months.filter((month) => month.trim() !== "").length;

  return (
    <details className="group rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[var(--color-milet-amber-dark)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] dark:text-[var(--color-milet-amber-light)]">
        <Calculator weight="bold" aria-hidden="true" className="h-4 w-4" />
        Não sabe a média? Calcule com o histórico da conta
      </summary>
      <p className="mt-3 text-xs leading-relaxed text-[var(--foreground)]/65">
        A maioria das contas traz o consumo dos últimos meses num gráfico ou tabela. Digite os meses que encontrar:
        a média usa só os campos preenchidos.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {months.map((month, index) => (
          <label key={index} className="block">
            <span className="sr-only">Consumo do mês {index + 1}, em kWh</span>
            <input
              inputMode="decimal"
              value={month}
              placeholder={`Mês ${index + 1}`}
              onChange={(event) =>
                setMonths((current) => current.map((item, i) => (i === index ? event.target.value : item)))
              }
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 font-mono text-sm tabular-nums outline-none transition-[border-color] duration-150 focus:border-[var(--color-milet-amber)]"
            />
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" aria-live="polite">
          {average === null ? (
            <span className="text-[var(--foreground)]/55">Preencha pelo menos um mês.</span>
          ) : (
            <>
              Média de {filled} {filled === 1 ? "mês" : "meses"}: <strong className="font-mono">{fmtKwh(average)}</strong>
            </>
          )}
        </p>
        <button
          type="button"
          disabled={average === null}
          onClick={() => average !== null && onUse(Math.round(average))}
          className="rounded-lg border border-[var(--color-milet-amber)]/60 px-3 py-1.5 text-sm font-semibold outline-none transition-[background-color,opacity,transform] duration-150 hover:bg-[var(--color-milet-amber)]/10 focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Usar esta média
        </button>
      </div>
    </details>
  );
}

function StageTimeline({ activeId }: { activeId?: number }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Etapas da Tarifa Hora Certa">
      {HORA_CERTA_STAGES.map((stage) => {
        const active = stage.id === activeId;
        return (
          <li
            key={stage.id}
            aria-current={active ? "step" : undefined}
            className={`rounded-xl border px-2.5 py-2 transition-[border-color,background-color] duration-200 ${
              active
                ? "border-[var(--color-milet-amber)] bg-[var(--color-milet-amber)]/12"
                : "border-[var(--border)] opacity-70"
            }`}
          >
            <span className="block font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--foreground)]/60">
              {shortStageDate(stage.startsAt)}
            </span>
            <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums">≥ {kwhFormatter.format(stage.minAverageKwh)}</span>
            <span className="block text-[11px] text-[var(--foreground)]/55">kWh/mês</span>
          </li>
        );
      })}
    </ol>
  );
}

interface ResultCopy {
  tone: "enters" | "out" | "neutral";
  title: string;
  chip?: string;
  points: string[];
}

function describeResult(result: HoraCertaResult): ResultCopy | null {
  const flatRange = `${String(FLAT_TARIFF_PREMIUM_RANGE.min).replace(".", ",")}% e ${String(FLAT_TARIFF_PREMIUM_RANGE.max).replace(".", ",")}%`;
  switch (result.status) {
    case "entra": {
      const stage = result.stage!;
      const points = [
        "Antes de cobrar, a distribuidora avisa e manda pelo menos três contas só informativas, sem cobrança.",
        result.flatTariffUntil?.length === 10
          ? `Como sua geração é GD I, dá para ficar na tarifa plana temporária até ${formatHoraCertaDate(result.flatTariffUntil)}.`
          : `Se preferir, dá para ficar na tarifa plana temporária (preço único entre ${flatRange} acima da convencional) até ${formatHoraCertaDate(result.flatTariffUntil!)}.`,
        "Vale a média dos últimos 12 meses de faturamento: se o consumo mudar, a etapa pode mudar."
      ];
      if (result.enrolledByInjection) points.unshift("Sua unidade entra pela energia que injeta na rede, não pela que consome.");
      return {
        tone: "enters",
        title: `Entra em ${formatHoraCertaDate(stage.startsAt)}`,
        chip: `Etapa ${stage.id} · a partir de ${fmtKwh(stage.minAverageKwh)}/mês`,
        points
      };
    }
    case "entra-gd-nova":
      return {
        tone: "enters",
        title: "Entra automaticamente",
        chip: "Geração própria nova",
        points: [
          "Sistemas novos de geração própria entram na Tarifa Hora Certa qualquer que seja o consumo, sem a opção de tarifa plana.",
          "A ANEEL cita o prazo de 5 de abril de 2027 para essa regra: confirme a data com a distribuidora antes de investir."
        ]
      };
    case "nao-entra-automaticamente":
      return {
        tone: "out",
        title: "Não entra automaticamente",
        chip: `Média de ${fmtKwh(result.consideredAverageKwh ?? 0)}/mês`,
        points: [
          "Abaixo de 500 kWh por mês, a unidade fica fora do enquadramento automático. Se quiser, pode aderir por conta própria.",
          "Segundo a ANEEL, cerca de 95% dos consumidores de baixa tensão ficam nessa situação."
        ]
      };
    case "excluida":
      return {
        tone: "out",
        title: "Fica de fora",
        points: [
          result.exclusion === "tarifa-social"
            ? "Unidades da Tarifa Social e do Desconto Social estão excluídas, qualquer que seja o consumo."
            : result.exclusion === "pre-pagamento"
              ? "Unidades no pré-pagamento estão excluídas da mudança."
              : "Unidades de iluminação pública estão excluídas da mudança."
        ]
      };
    case "fora-baixa-tensao":
      return {
        tone: "neutral",
        title: "A Hora Certa é para a baixa tensão",
        points: [
          "No Grupo A (média e alta tensão), a cobrança com horário de ponta e fora de ponta já existe nas modalidades verde e azul.",
          "O diagnóstico da Milet compara a sua modalidade e as alternativas de contratação."
        ]
      };
    default:
      return null;
  }
}

export function HoraCertaChecker() {
  const consumptionId = useId();
  const injectedId = useId();
  const helperId = useId();
  const [connection, setConnection] = useState<HoraCertaConnection>("baixa");
  const [consumption, setConsumption] = useState("");
  const [generation, setGeneration] = useState<HoraCertaGeneration>("nenhuma");
  const [injected, setInjected] = useState("");
  const [socialTariff, setSocialTariff] = useState(false);
  const [prepaid, setPrepaid] = useState(false);
  const trackedKey = useRef<string | null>(null);

  const hasGeneration = generation === "gd1" || generation === "gd2-gd3";
  const result = useMemo(() => {
    const kwh = parseKwhInput(consumption);
    // Grupo A, exclusões e sistemas solares novos não dependem do consumo: mostra o resultado mesmo sem ele.
    const consumptionIrrelevant = connection === "media-alta" || socialTariff || prepaid || generation === "nova";
    return classifyHoraCerta({
        connection,
        averageMonthlyKwh: consumptionIrrelevant && Number.isNaN(kwh) ? 0 : kwh,
        averageInjectedKwh: hasGeneration && injected.trim() !== "" ? parseKwhInput(injected) : undefined,
        generation,
        socialTariff,
        prepaid
      });
  }, [connection, consumption, generation, injected, hasGeneration, socialTariff, prepaid]);
  const copy = describeResult(result);
  const hasResult = copy !== null;

  // Um evento por resultado diferente, depois que a pessoa para de digitar.
  useEffect(() => {
    if (!hasResult) return;
    const key = `${result.status}:${result.stage?.id ?? ""}:${result.exclusion ?? ""}`;
    if (trackedKey.current === key) return;
    const timer = window.setTimeout(() => {
      trackedKey.current = key;
      trackValidationEvent("hora_certa_checked", undefined, {
        status: result.status,
        stage: result.stage?.id ?? 0,
        generation
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [hasResult, result.status, result.stage?.id, result.exclusion, generation]);

  const toneStyles = {
    enters: "border-[var(--color-milet-amber)]/50 bg-[var(--color-milet-amber)]/[0.07]",
    out: "border-[var(--border-strong)] bg-[var(--card)]",
    neutral: "border-[var(--border-strong)] bg-[var(--card)]"
  } as const;
  const ToneIcon = copy?.tone === "enters" ? Lightning : copy?.tone === "out" ? XCircle : Info;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <form
        className="space-y-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm sm:p-6"
        onSubmit={(event) => event.preventDefault()}
        aria-label="Verificador da Tarifa Hora Certa"
      >
        <Segmented label="Como a sua unidade é ligada?" value={connection} options={CONNECTION_OPTIONS} onChange={setConnection} />

        {connection === "baixa" ? (
          <>
            <div className="space-y-3">
              <KwhField
                id={consumptionId}
                label={hasGeneration ? "Energia recebida da rede (média mensal)" : "Consumo médio mensal"}
                value={consumption}
                onChange={setConsumption}
                describedBy={helperId}
                placeholder="ex.: 1.200"
              />
              <p id={helperId} className="text-xs leading-relaxed text-[var(--foreground)]/60">
                {hasGeneration
                  ? "Para quem tem placa solar, conta a energia que vem da rede antes do abatimento dos créditos (a média dos últimos 12 meses)."
                  : "A regra usa a média dos últimos 12 meses de faturamento, não o consumo de um único mês."}
              </p>
              {copy ? (
                <a
                  href="#resultado-hora-certa"
                  className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-milet-amber)]/10 px-3.5 py-2.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] lg:hidden"
                >
                  <span>{copy.title}</span>
                  <span className="text-xs font-normal text-[var(--foreground)]/65">ver detalhes ↓</span>
                </a>
              ) : null}
              <MonthAverageHelper onUse={(average) => setConsumption(String(average))} />
            </div>

            <div className="space-y-3">
              <Segmented label="Tem geração própria (placa solar)?" value={generation} options={GENERATION_OPTIONS} onChange={setGeneration} />
              {hasGeneration ? (
                <KwhField
                  id={injectedId}
                  label="Energia injetada na rede (média mensal, opcional)"
                  value={injected}
                  onChange={setInjected}
                  placeholder="ex.: 800"
                />
              ) : null}
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">Alguma destas situações?</legend>
              {[
                { checked: socialTariff, set: setSocialTariff, label: "Tarifa Social ou Desconto Social" },
                { checked: prepaid, set: setPrepaid, label: "Pré-pagamento" }
              ].map((option) => (
                <label key={option.label} className="flex cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={option.checked}
                    onChange={(event) => option.set(event.target.checked)}
                    className="h-4 w-4 accent-[var(--color-milet-amber)]"
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          </>
        ) : null}
      </form>

      <section
        id="resultado-hora-certa"
        aria-live="polite"
        aria-label="Resultado"
        className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start"
      >
        <div
          className={`rounded-2xl border p-5 shadow-sm transition-[border-color,background-color] duration-200 sm:p-6 ${
            copy ? toneStyles[copy.tone] : "border-[var(--border)] bg-[var(--card)]"
          }`}
        >
          {copy ? (
            <>
              <div className="flex items-start gap-3">
                <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-milet-amber)]/15 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
                  <ToneIcon weight="fill" aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-serif text-2xl font-semibold leading-tight sm:text-3xl">{copy.title}</h2>
                  {copy.chip ? (
                    <span className="mt-2 inline-block rounded-full bg-[var(--foreground)]/[0.06] px-2.5 py-1 font-mono text-xs font-semibold">
                      {copy.chip}
                    </span>
                  ) : null}
                </div>
              </div>
              {result.status === "entra" ? (
                <div className="mt-5">
                  <StageTimeline activeId={result.stage?.id} />
                </div>
              ) : null}
              <ul className="mt-5 space-y-2.5">
                {copy.points.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm leading-relaxed">
                    <CheckCircle weight="bold" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-milet-amber)]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="flex items-start gap-3">
              <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--foreground)]/[0.06]">
                <SunHorizon weight="bold" aria-hidden="true" className="h-5 w-5 text-[var(--foreground)]/60" />
              </span>
              <div>
                <h2 className="font-serif text-2xl font-semibold leading-tight">Seu resultado aparece aqui</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--foreground)]/65">
                  Informe o consumo médio mensal da unidade. Ele fica na conta de luz, no histórico dos últimos meses.
                </p>
                <div className="mt-5">
                  <StageTimeline />
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <p className="text-sm leading-relaxed text-[var(--foreground)]/70">
              A conta vai depender também do horário em que sua empresa usa energia. O diagnóstico da Milet lê a sua fatura e
              compara as alternativas no custo total.
            </p>
            <Link
              href="/diagnostico"
              onClick={() =>
                trackValidationEvent("hora_certa_cta_clicked", undefined, {
                  status: result.status,
                  stage: result.stage?.id ?? 0
                })
              }
              className="group/cta milet-amber-gradient mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-sm outline-none transition-[opacity,transform] duration-150 hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[var(--color-milet-amber)] focus-visible:ring-offset-2 active:scale-[0.97]"
            >
              Fazer o diagnóstico grátis
              <ArrowRight weight="bold" aria-hidden="true" className="h-4 w-4 transition-transform duration-150 group-hover/cta:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
