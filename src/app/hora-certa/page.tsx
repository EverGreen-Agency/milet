import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SectionHeading } from "@/components/public/primitives";
import { ActionLink } from "@/components/public/action-link";
import { HoraCertaChecker } from "@/components/hora-certa/hora-certa-checker";
import { HORA_CERTA_SOURCES } from "@/domain/hora-certa";

export const metadata: Metadata = {
  title: "Tarifa Hora Certa: sua empresa vai entrar? · Milet",
  description:
    "A ANEEL aprovou a Tarifa Hora Certa: a partir de 2028, o preço da energia na baixa tensão passa a depender do horário. Descubra se e quando a sua unidade entra, com as regras oficiais.",
  alternates: { canonical: "https://www.usemilet.com.br/hora-certa" },
  openGraph: {
    title: "Tarifa Hora Certa: sua empresa vai entrar?",
    description: "Descubra se e quando a sua unidade entra na nova tarifa por horário da ANEEL.",
    url: "https://www.usemilet.com.br/hora-certa",
    siteName: "Milet",
    locale: "pt_BR",
    type: "article"
  }
};

const UPDATED_AT = "23/12/2026";

/** Exemplo oficial da ANEEL: 600 kWh/mês, tarifas da Cemig vigentes em 2026, sem tributos. */
const ANEEL_EXAMPLE = [
  { label: "Tarifa convencional (hoje)", value: 542, tone: "base" },
  { label: "Hora Certa · perfil médio", value: 527, tone: "neutral" },
  { label: "Hora Certa · 5% do consumo na ponta", value: 490, tone: "good" },
  { label: "Hora Certa · 20% do consumo na ponta", value: 591, tone: "bad" }
] as const;

const BANDS = [
  {
    name: "Ponta",
    detail: "Três horas seguidas, geralmente no início da noite. É quando a energia fica mais cara.",
    swatch: "bg-[var(--color-milet-copper)]"
  },
  {
    name: "Intermediário",
    detail: "Normalmente uma hora antes e uma hora depois da ponta, com preço intermediário.",
    swatch: "bg-[var(--color-milet-amber)]"
  },
  {
    name: "Fora de ponta",
    detail: "Todas as outras horas do dia e da noite, com a energia mais barata.",
    swatch: "bg-[var(--color-milet-mineral)]"
  }
] as const;

function arcPath(fromHour: number, toHour: number, radius: number, center = 100): string {
  const point = (hour: number) => {
    const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2;
    return [center + radius * Math.cos(angle), center + radius * Math.sin(angle)].map((n) => n.toFixed(2)).join(" ");
  };
  const largeArc = toHour - fromHour > 12 ? 1 : 0;
  return `M ${point(fromHour)} A ${radius} ${radius} 0 ${largeArc} 1 ${point(toHour)}`;
}

/** Relógio de 24 h com as três faixas. Posição ilustrativa: cada distribuidora define os horários. */
function DayRing() {
  const r = 78;
  return (
    <figure className="mx-auto w-full max-w-[260px]">
      <svg viewBox="0 0 200 200" role="img" aria-labelledby="ring-title" className="w-full">
        <title id="ring-title">Exemplo de dia útil: ponta de três horas no início da noite, uma hora intermediária antes e depois, e o resto fora de ponta</title>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--color-milet-mineral)" strokeOpacity="0.55" strokeWidth="16" />
        <path d={arcPath(17, 18, r)} fill="none" stroke="var(--color-milet-amber)" strokeWidth="16" />
        <path d={arcPath(21, 22, r)} fill="none" stroke="var(--color-milet-amber)" strokeWidth="16" />
        <path d={arcPath(18, 21, r)} fill="none" stroke="var(--color-milet-copper)" strokeWidth="16" />
        {[0, 6, 12, 18].map((hour) => {
          const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2;
          const x = 100 + 54 * Math.cos(angle);
          const y = 100 + 54 * Math.sin(angle) + 4;
          return (
            <text key={hour} x={x} y={y} textAnchor="middle" className="fill-[var(--foreground)] font-mono" fontSize="11" opacity="0.6">
              {hour}h
            </text>
          );
        })}
        <text x="100" y="104" textAnchor="middle" className="fill-[var(--foreground)] font-serif" fontSize="15" fontWeight="600">
          dia útil
        </text>
      </svg>
      <figcaption className="mt-2 text-center text-xs text-[var(--foreground)]/55">
        Posição ilustrativa: cada distribuidora define os horários exatos.
      </figcaption>
    </figure>
  );
}

export default function HoraCertaPage() {
  const maxExample = Math.max(...ANEEL_EXAMPLE.map((row) => row.value));
  const baseValue = ANEEL_EXAMPLE[0].value;
  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--foreground)]">
      <Navbar />

      <main id="conteudo" className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <header className="mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-semibold uppercase tracking-wider bg-[var(--color-milet-amber)]/10 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] border border-[var(--color-milet-amber)]/20 mb-4">
            <span>Nova regra da ANEEL · aprovada em 11/12/2026</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight leading-tight mb-4">
            Sua empresa vai entrar na <em>Tarifa Hora Certa?</em>
          </h1>
          <p className="text-base sm:text-lg text-[var(--foreground)]/70 max-w-3xl leading-relaxed">
            A partir de abril de 2028, o preço da energia na baixa tensão passa a depender do horário, em etapas, pela média de
            consumo. Informe a média da sua conta e veja se e quando a unidade entra, pelas regras oficiais.
          </p>
        </header>

        <HoraCertaChecker />

        <section aria-labelledby="como-funciona" className="mt-20 scroll-mt-24" id="como">
          <SectionHeading
            id="como-funciona"
            kicker="Como funciona"
            title="Mesma energia, preços diferentes ao longo do dia."
            description="Nos dias úteis, o dia é dividido em três faixas. Aos sábados, domingos e feriados nacionais, vale a tarifa mais barata nas 24 horas."
          />
          <div className="grid items-center gap-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm md:grid-cols-[260px_1fr]">
            <DayRing />
            <ul className="space-y-4">
              {BANDS.map((band) => (
                <li key={band.name} className="flex gap-3">
                  <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${band.swatch}`} aria-hidden="true" />
                  <div>
                    <strong className="text-sm font-semibold">{band.name}</strong>
                    <p className="text-sm leading-relaxed text-[var(--foreground)]/70">{band.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="exemplo-aneel" className="mt-20">
          <SectionHeading
            id="exemplo-aneel"
            kicker="Exemplo da ANEEL"
            title="A conta passa a depender de quando você usa a energia."
            description="Conta de 600 kWh por mês, com as tarifas da Cemig vigentes em 2026 e sem tributos. Valores ilustrativos publicados pela ANEEL."
          />
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
            {ANEEL_EXAMPLE.map((row) => (
              <div key={row.label} className="grid items-center gap-3 sm:grid-cols-[minmax(0,16rem)_1fr]">
                <span className="text-sm">{row.label}</span>
                <div className="flex items-center gap-3">
                  <div className="h-7 flex-1 overflow-hidden rounded-lg bg-[var(--foreground)]/[0.05]">
                    <div
                      className={`h-full rounded-lg ${
                        row.tone === "good"
                          ? "bg-[var(--color-milet-mineral)]"
                          : row.tone === "bad"
                            ? "bg-[var(--color-milet-copper)]"
                            : row.tone === "base"
                              ? "bg-[var(--foreground)]/35"
                              : "bg-[var(--color-milet-amber)]/70"
                      }`}
                      style={{ width: `${(row.value / maxExample) * 100}%` }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono text-sm font-semibold tabular-nums">R$ {row.value}</span>
                  <span
                    className={`hidden w-28 text-xs sm:block ${
                      row.value < baseValue ? "text-[var(--foreground)]/70" : row.value > baseValue ? "font-semibold text-[var(--color-milet-copper)]" : "text-[var(--foreground)]/45"
                    }`}
                  >
                    {row.value === baseValue ? "referência" : `R$ ${Math.abs(row.value - baseValue)} ${row.value < baseValue ? "a menos" : "a mais"}`}
                  </span>
                </div>
              </div>
            ))}
            <p className="pt-2 text-xs leading-relaxed text-[var(--foreground)]/60">
              Quem tem geração própria está fora dessas simulações. Para esse grupo, a ANEEL estima que cerca de 66% das unidades
              teriam aumento na conta (em média, R$ 118 por mês em 2028), 24% manteriam o valor e 11% teriam redução.
            </p>
          </div>
        </section>

        <section aria-labelledby="o-que-fazer" className="mt-20">
          <SectionHeading id="o-que-fazer" kicker="O que fazer agora" title="Três passos antes de 2028." />
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              {
                title: "Ache a sua média",
                text: "Some o consumo dos últimos 12 meses que aparece na conta e divida por 12. É ela que define a etapa."
              },
              {
                title: "Entenda o seu horário",
                text: "Quem concentra o uso no começo da noite tende a pagar mais; quem usa de dia ou de madrugada tende a pagar menos."
              },
              {
                title: "Compare os caminhos",
                text: "Geração distribuída e, a partir de novembro de 2027, o mercado livre para comércio e indústria da baixa tensão."
              }
            ].map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
                <span className="font-mono text-xs font-bold text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
                  0{index + 1}
                </span>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--foreground)]/70">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <ActionLink href="/diagnostico" label="Fazer o diagnóstico grátis" variant="primary" />
            <ActionLink href="/roadmap" label="Ver o roadmap da Milet" variant="secondary" />
          </div>
        </section>

        <section aria-labelledby="fontes" className="mt-20 border-t border-[var(--border)] pt-8">
          <h2 id="fontes" className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--foreground)]/60">
            Fontes · atualizado em {UPDATED_AT}
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {HORA_CERTA_SOURCES.map((source) => (
              <li key={source.href}>
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-[var(--color-milet-amber)]/40 underline-offset-4 transition-colors hover:text-[var(--color-milet-amber-dark)] dark:hover:text-[var(--color-milet-amber-light)]"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-[var(--foreground)]/55">
            A Milet não vende energia: compara caminhos para a sua empresa com dados oficiais. Este verificador segue as regras
            publicadas pela ANEEL em 11/12/2026; os horários e os valores de cada etapa serão definidos por distribuidora.
          </p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
