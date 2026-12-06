import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as postgresLib from "@/lib/postgres";
import {
  lookupAneelTariffs,
  mapCkanRecordsToTariffs,
  normalizeDistributorSigla,
  parsePtBrNumber
} from "./aneel-tariffs";

describe("aneel-tariffs", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDbUrl;
    vi.restoreAllMocks();
  });

  it("normalizes distributor names and parses pt-BR decimal numbers", () => {
    expect(normalizeDistributorSigla("Cemig")).toBe("CEMIG-D");
    expect(normalizeDistributorSigla("cpfl paulista")).toBe("CPFL-PAULISTA");
    expect(normalizeDistributorSigla("Energisa MS")).toBe("ENERGISA MS");

    expect(parsePtBrNumber("412,35")).toBeCloseTo(412.35, 2);
    expect(parsePtBrNumber("1.234,56")).toBeCloseTo(1234.56, 2);
    expect(parsePtBrNumber("")).toBe(0);
    expect(parsePtBrNumber("invalid")).toBe(0);
  });

  it("filters active Tarifa de Aplicacao records and maps fields", () => {
    const mapped = mapCkanRecordsToTariffs(
      [
        {
          SigAgente: "CEMIG-D",
          DscBaseTarifaria: "Base Econômica",
          DscSubGrupo: "A4",
          DscDetalhe: "Não se aplica",
          DatFimVigencia: "2027-05-27",
          VlrTUSD: "100,00",
          VlrTE: "200,00"
        },
        {
          SigAgente: "CEMIG-D",
          DscBaseTarifaria: "Tarifa de Aplicação",
          DscSubGrupo: "A4",
          DscModalidadeTarifaria: "Geração",
          DscDetalhe: "Não se aplica",
          DatFimVigencia: "2027-05-27",
          VlrTUSD: "13,57",
          VlrTE: ",00"
        },
        {
          SigAgente: "CEMIG-D",
          DscBaseTarifaria: "Tarifa de Aplicação",
          DscSubGrupo: "A4",
          DscModalidadeTarifaria: "Distribuição",
          DscDetalhe: "Não se aplica",
          DatFimVigencia: "2027-05-27",
          VlrTUSD: "24,91",
          VlrTE: ",00"
        },
        {
          SigAgente: "CEMIG-D",
          DscBaseTarifaria: "Tarifa de Aplicação",
          DscSubGrupo: "A4",
          DscModalidadeTarifaria: "Verde",
          DscDetalhe: "Não se aplica",
          NomPostoTarifario: "Ponta",
          DscUnidadeTerciaria: "MWh",
          DatInicioVigencia: "2026-05-28",
          DatFimVigencia: "2027-05-27",
          VlrTUSD: "1.450,50",
          VlrTE: "320,10",
          DscREH: "REH 3.333/2026"
        },
        {
          SigAgente: "",
          DscBaseTarifaria: "Tarifa de Aplicação",
          DscSubGrupo: "A4",
          DscDetalhe: "",
          DatFimVigencia: "2027-05-27",
          VlrTUSD: "0",
          VlrTE: "0"
        },
        {
          SigAgente: "ENEL SP",
          DscBaseTarifaria: "Tarifa de Aplicação",
          DscSubGrupo: "B3",
          DatFimVigencia: "2099-01-01",
          VlrTE: "250,00"
        },
        {
          DscBaseTarifaria: "Tarifa de Aplicação",
          DatFimVigencia: "2099-01-01",
          VlrTE: "100,00"
        },
        {}
      ],
      "2026-12-06"
    );

    expect(mapped).toHaveLength(2);
    expect(mapped[1]?.vlrTe).toBe(250);
    expect(mapCkanRecordsToTariffs([])).toEqual([]);
    expect(mapped[0]).toMatchObject({
      sigAgente: "CEMIG-D",
      subgrupo: "A4",
      modalidade: "Verde",
      vlrTusd: 1450.5,
      vlrTe: 320.1,
      resolucao: "REH 3.333/2026"
    });
  });

  it("reads cached tariffs from PostgreSQL, falls back to CKAN and caches results", async () => {
    process.env.DATABASE_URL = "postgresql://local:5432/milet";
    const querySpy = vi.spyOn(postgresLib, "runPostgresQuery").mockResolvedValue({ rows: [], rowCount: 0 } as never);

    querySpy.mockResolvedValueOnce({
      rows: [
        {
          id: "t-1",
          sig_agente: "CEMIG-D",
          subgrupo: "A4",
          modalidade: "Verde",
          posto_tarifario: "Ponta",
          unidade: "MWh",
          vlr_tusd: "1200.5",
          vlr_te: "300.2",
          vigencia_inicio: new Date("2026-05-28"),
          vigencia_fim: new Date("2027-05-27"),
          resolucao: "REH 3.333"
        }
      ],
      rowCount: 1
    } as never);

    const fromPg = await lookupAneelTariffs({ distributor: "Cemig", voltageGroup: "A4" });
    expect(fromPg.source).toBe("postgres");
    expect(fromPg.records).toHaveLength(1);

    querySpy
      .mockRejectedValueOnce(new Error("pg cache down"))
      .mockRejectedValueOnce(new Error("pg insert fail"));
    const okCkan = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        result: {
          records: [
            {
              SigAgente: "LIGHT",
              DscBaseTarifaria: "Tarifa de Aplicação",
              DscSubGrupo: "B3",
              DscModalidadeTarifaria: "Convencional",
              DscDetalhe: "Não se aplica",
              NomPostoTarifario: "Não se aplica",
              DscUnidadeTerciaria: "MWh",
              DatInicioVigencia: "2026-03-15",
              DatFimVigencia: "2099-03-14",
              VlrTUSD: "450,00",
              VlrTE: "350,00",
              DscREH: "REH 3.300"
            }
          ]
        }
      })
    });

    const fromCkan = await lookupAneelTariffs({
      distributor: "Light",
      voltageGroup: " ",
      httpFetch: okCkan as unknown as typeof fetch
    });
    expect(fromCkan.source).toBe("aneel_ckan");
    expect(fromCkan.records[0]?.vlrTusd).toBe(450);

    querySpy.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    const emptyCkan = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    expect(
      (await lookupAneelTariffs({ distributor: "Light", voltageGroup: "A4", httpFetch: emptyCkan as unknown as typeof fetch })).source
    ).toBe("unavailable");

    const httpErrCkan = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    expect(
      (await lookupAneelTariffs({ distributor: "Light", voltageGroup: "A4", httpFetch: httpErrCkan as unknown as typeof fetch })).source
    ).toBe("unavailable");

    const netErrCkan = vi.fn().mockRejectedValue(new Error("timeout"));
    expect(
      (await lookupAneelTariffs({ distributor: "Light", voltageGroup: "A4", httpFetch: netErrCkan as unknown as typeof fetch })).source
    ).toBe("unavailable");
  });
});
