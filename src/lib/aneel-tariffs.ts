import { runPostgresQuery } from "@/lib/postgres";

export const ANEEL_TARIFFS_RESOURCE_ID = "fcf2906c-7c32-4b9b-a637-054e7a5234f4";
const ANEEL_CKAN_ENDPOINT = "https://dadosabertos.aneel.gov.br/api/3/action/datastore_search";

export interface AneelTariffRecord {
  id: string;
  sigAgente: string;
  subgrupo: string;
  modalidade: string;
  postoTarifario: string;
  unidade: string;
  vlrTusd: number;
  vlrTe: number;
  vigenciaInicio: string;
  vigenciaFim: string;
  resolucao: string;
}

const DISTRIBUTOR_ALIASES: Record<string, string> = {
  cemig: "CEMIG-D",
  "cemig-d": "CEMIG-D",
  "cpfl paulista": "CPFL-PAULISTA",
  cpfl: "CPFL-PAULISTA",
  "enel sp": "ELETROPAULO",
  enel: "ELETROPAULO",
  eletropaulo: "ELETROPAULO",
  light: "LIGHT SESA",
  copel: "COPEL-DIS",
  celesc: "CELESC",
  elektro: "ELEKTRO",
  coelba: "COELBA",
  celpe: "Neoenergia PE",
  "edp sp": "EDP SP"
};

export function normalizeDistributorSigla(distributor: string): string {
  const cleaned = distributor.trim().toLowerCase();
  return DISTRIBUTOR_ALIASES[cleaned] ?? distributor.trim().toUpperCase();
}

export function parsePtBrNumber(value: unknown): number {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const normalized = raw.replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

interface CkanRecord {
  _id?: number;
  SigAgente?: string;
  NumCNPJDistribuidora?: string;
  DscBaseTarifaria?: string;
  DscSubGrupo?: string;
  DscModalidadeTarifaria?: string;
  DscClasse?: string;
  DscDetalhe?: string;
  NomPostoTarifario?: string;
  DscUnidadeTerciaria?: string;
  VlrTUSD?: string;
  VlrTE?: string;
  DatInicioVigencia?: string;
  DatFimVigencia?: string;
  DscREH?: string;
}

export function mapCkanRecordsToTariffs(
  records: readonly CkanRecord[],
  referenceDate = new Date().toISOString().slice(0, 10)
): AneelTariffRecord[] {
  return records
    .filter((rec) => {
      const base = String(rec.DscBaseTarifaria ?? "");
      const detail = String(rec.DscDetalhe ?? "");
      const modalidade = String(rec.DscModalidadeTarifaria ?? "");
      const end = String(rec.DatFimVigencia ?? "");
      return (
        base === "Tarifa de Aplicação" &&
        (detail === "Não se aplica" || detail === "") &&
        modalidade !== "Geração" &&
        modalidade !== "Distribuição" &&
        end >= referenceDate
      );
    })
    .map((rec) => {
      const sigAgente = String(rec.SigAgente ?? "").trim();
      const subgrupo = String(rec.DscSubGrupo ?? "").trim();
      const modalidade = String(rec.DscModalidadeTarifaria ?? "").trim();
      const postoTarifario = String(rec.NomPostoTarifario ?? "").trim();
      const unidade = String(rec.DscUnidadeTerciaria ?? "").trim();
      const vigenciaInicio = String(rec.DatInicioVigencia ?? "").trim();
      const vigenciaFim = String(rec.DatFimVigencia).trim();
      return {
        id: `${sigAgente}|${subgrupo}|${modalidade}|${postoTarifario}|${unidade}|${vigenciaInicio}`.slice(0, 160),
        sigAgente,
        subgrupo,
        modalidade,
        postoTarifario,
        unidade,
        vlrTusd: parsePtBrNumber(rec.VlrTUSD),
        vlrTe: parsePtBrNumber(rec.VlrTE),
        vigenciaInicio,
        vigenciaFim,
        resolucao: String(rec.DscREH ?? "").trim()
      };
    })
    .filter((item) => item.sigAgente !== "" && item.subgrupo !== "" && (item.vlrTusd > 0 || item.vlrTe > 0));
}

export async function lookupAneelTariffs(params: {
  distributor: string;
  voltageGroup: string;
  httpFetch?: typeof fetch;
}): Promise<{ source: "postgres" | "aneel_ckan" | "unavailable"; sigAgente: string; records: AneelTariffRecord[] }> {
  const sigAgente = normalizeDistributorSigla(params.distributor);
  const subgrupo = params.voltageGroup.trim().toUpperCase() || "A4";
  const today = new Date().toISOString().slice(0, 10);

  if (process.env.DATABASE_URL) {
    try {
      const cached = await runPostgresQuery<{
        id: string;
        sig_agente: string;
        subgrupo: string;
        modalidade: string;
        posto_tarifario: string;
        unidade: string;
        vlr_tusd: string;
        vlr_te: string;
        vigencia_inicio: Date;
        vigencia_fim: Date;
        resolucao: string;
      }>(
        `SELECT id, sig_agente, subgrupo, modalidade, posto_tarifario, unidade, vlr_tusd, vlr_te, vigencia_inicio, vigencia_fim, resolucao
         FROM aneel_tariffs
         WHERE sig_agente = $1 AND subgrupo = $2 AND vigencia_fim >= $3::date
         ORDER BY vigencia_inicio DESC LIMIT 12`,
        [sigAgente, subgrupo, today]
      );
      if (cached && cached.rows.length > 0) {
        return {
          source: "postgres",
          sigAgente,
          records: cached.rows.map((row) => ({
            id: row.id,
            sigAgente: row.sig_agente,
            subgrupo: row.subgrupo,
            modalidade: row.modalidade,
            postoTarifario: row.posto_tarifario,
            unidade: row.unidade,
            vlrTusd: Number(row.vlr_tusd),
            vlrTe: Number(row.vlr_te),
            vigenciaInicio: new Date(row.vigencia_inicio).toISOString().slice(0, 10),
            vigenciaFim: new Date(row.vigencia_fim).toISOString().slice(0, 10),
            resolucao: row.resolucao
          }))
        };
      }
    } catch {
      // Fallback gracefully to live ANEEL CKAN query
    }
  }

  const httpFetch = params.httpFetch ?? fetch;
  try {
    const filters = JSON.stringify({
      SigAgente: sigAgente,
      DscSubGrupo: subgrupo,
      DscBaseTarifaria: "Tarifa de Aplicação",
      DscDetalhe: "Não se aplica"
    });
    const url = `${ANEEL_CKAN_ENDPOINT}?resource_id=${ANEEL_TARIFFS_RESOURCE_ID}&filters=${encodeURIComponent(filters)}&sort=${encodeURIComponent("DatInicioVigencia desc")}&limit=25`;
    const res = await httpFetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      return { source: "unavailable", sigAgente, records: [] };
    }
    const json = (await res.json()) as { result?: { records?: CkanRecord[] } };
    const mapped = mapCkanRecordsToTariffs(json.result?.records ?? [], today);

    if (mapped.length > 0 && process.env.DATABASE_URL) {
      for (const item of mapped.slice(0, 12)) {
        await runPostgresQuery(
          `INSERT INTO aneel_tariffs (id, sig_agente, subgrupo, modalidade, posto_tarifario, unidade, vlr_tusd, vlr_te, vigencia_inicio, vigencia_fim, resolucao)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::date,$11)
           ON CONFLICT (id) DO UPDATE SET vlr_tusd = EXCLUDED.vlr_tusd, vlr_te = EXCLUDED.vlr_te, synced_at = now()`,
          [
            item.id,
            item.sigAgente,
            item.subgrupo,
            item.modalidade,
            item.postoTarifario,
            item.unidade,
            item.vlrTusd,
            item.vlrTe,
            item.vigenciaInicio,
            item.vigenciaFim,
            item.resolucao
          ]
        ).catch(() => {});
      }
    }

    return {
      source: mapped.length > 0 ? "aneel_ckan" : "unavailable",
      sigAgente,
      records: mapped.slice(0, 12)
    };
  } catch {
    return { source: "unavailable", sigAgente, records: [] };
  }
}
