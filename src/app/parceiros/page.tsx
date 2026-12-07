"use client";

import { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CheckCircle, Factory, SunHorizon, ArrowRight, ShieldCheck, Warning } from "@phosphor-icons/react";

type PartnerRole = "COMERCIALIZADORA" | "USINA";

export default function ParceirosPage() {
  const [role, setRole] = useState<PartnerRole>("COMERCIALIZADORA");
  const [companyName, setCompanyName] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [distributor, setDistributor] = useState("Cemig");
  const [capacityKw, setCapacityKw] = useState<number>(250);
  const [availableKwhMonth, setAvailableKwhMonth] = useState<number>(35000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ protocolId: string; status: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          companyName,
          documentNumber,
          contactName,
          email,
          phone,
          distributor,
          capacityKw: role === "USINA" ? capacityKw : 0,
          availableKwhMonth: role === "USINA" ? availableKwhMonth : 0
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || "Não foi possível registrar seu cadastro.");
        return;
      }
      setSuccess({ protocolId: String(data.protocolId), status: String(data.status || "Pendente KYC") });
    } catch {
      setError("Falha de rede ao enviar solicitação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)]">
      <Navbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16 space-y-8">
        <div className="space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">
            Credenciamento de Oferta · Milet B2B
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
            Cadastre sua Comercializadora ou Usina GD
          </h1>
          <p className="text-sm sm:text-base text-[var(--foreground)]/70 max-w-2xl leading-relaxed">
            Receba faturas auditadas (Grupo A e Grupo B) para cotação sem leilão opaco e sem spread oculto. Após a verificação KYC, seu acesso aos portais é liberado pelo backoffice.
          </p>
        </div>

        {success ? (
          <div className="p-8 rounded-2xl bg-[var(--card)] border border-emerald-500/30 space-y-4">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-lg">
              <CheckCircle weight="fill" className="w-6 h-6" />
              <span>Solicitação recebida com protocolo {success.protocolId}</span>
            </div>
            <p className="text-sm text-[var(--foreground)]/75 leading-relaxed">
              Seu cadastro de parceiro ({role}) foi gravado no banco de dados com status <strong>{success.status}</strong> e encaminhado para verificação documental da equipe Milet. Assim que homologado, você receberá seu Magic Link em <strong>{email}</strong> ou poderá solicitar acesso em <Link href="/login" className="underline text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)]">/login</Link>.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white milet-amber-gradient"
              >
                <span>Ir para Login dos Portais</span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSuccess(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-[var(--border-strong)] bg-[var(--background)] cursor-pointer"
              >
                Cadastrar outra unidade
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-8 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setRole("COMERCIALIZADORA")}
                className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  role === "COMERCIALIZADORA"
                    ? "border-[var(--color-milet-amber)] bg-[var(--background)] ring-2 ring-[var(--color-milet-amber)]/30"
                    : "border-[var(--border)] bg-[var(--background)]/60 hover:border-[var(--color-milet-amber)]/50"
                }`}
              >
                <Factory weight="duotone" className="w-6 h-6 text-[var(--color-milet-amber-dark)] dark:text-[var(--color-milet-amber-light)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Comercializadora Varejista</div>
                  <div className="text-xs text-[var(--foreground)]/65 mt-0.5">
                    Cotações ACL para consumidores do Grupo A com demanda contratada.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole("USINA")}
                className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  role === "USINA"
                    ? "border-[var(--color-milet-amber)] bg-[var(--background)] ring-2 ring-[var(--color-milet-amber)]/30"
                    : "border-[var(--border)] bg-[var(--background)]/60 hover:border-[var(--color-milet-amber)]/50"
                }`}
              >
                <SunHorizon weight="duotone" className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Usina / Consórcio GD</div>
                  <div className="text-xs text-[var(--foreground)]/65 mt-0.5">
                    Alocação de créditos de geração compartilhada para Grupo B e A.
                  </div>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs">
                <span className="font-semibold">Razão Social *</span>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex: Alvorada Energia S.A."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold">CNPJ</span>
                <input
                  type="text"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm font-mono"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold">Responsável Comercial *</span>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold">E-mail Corporativo *</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="comercial@parceiro.com.br"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm font-mono"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold">WhatsApp / Telefone</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold">Distribuidora Principal de Atuação</span>
                <input
                  type="text"
                  value={distributor}
                  onChange={(e) => setDistributor(e.target.value)}
                  placeholder="Cemig, CPFL Paulista, Enel SP..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm"
                />
              </label>
            </div>

            {role === "USINA" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold">Potência Instalada (kWp)</span>
                  <input
                    type="number"
                    min={10}
                    value={capacityKw}
                    onChange={(e) => setCapacityKw(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm font-mono"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold">Lastro Mensal Disponível (kWh/mês)</span>
                  <input
                    type="number"
                    min={1000}
                    value={availableKwhMonth}
                    onChange={(e) => setAvailableKwhMonth(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm font-mono"
                  />
                </label>
              </div>
            ) : null}

            {error ? (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
                <Warning weight="fill" className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-2 text-xs text-[var(--foreground)]/65">
                <ShieldCheck weight="fill" className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Taxa fixa explícita para todos os players · Sem leilão reverso predatório.</span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-white milet-amber-gradient shadow-sm cursor-pointer disabled:opacity-50"
              >
                <span>{submitting ? "Enviando cadastro..." : "Enviar para Verificação KYC"}</span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
