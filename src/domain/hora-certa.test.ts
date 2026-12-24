import { describe, expect, it } from "vitest";
import { averageOfMonths, classifyHoraCerta, formatHoraCertaDate, parseKwhInput } from "./hora-certa";

describe("Tarifa Hora Certa: quem entra e quando", () => {
  it("enrolls low-voltage units by the 12-month average, with inclusive thresholds", () => {
    const stageFor = (kwh: number) => classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: kwh }).stage?.startsAt;

    expect(stageFor(1800)).toBe("2028-04");
    expect(stageFor(1799.99)).toBe("2029-04");
    expect(stageFor(1000)).toBe("2029-04");
    expect(stageFor(999)).toBe("2031-04");
    expect(stageFor(500)).toBe("2031-04");
  });

  it("leaves units below 500 kWh out of the automatic enrollment", () => {
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 499 })).toEqual({
      status: "nao-entra-automaticamente",
      consideredAverageKwh: 499
    });
  });

  it("offers the temporary flat tariff for up to three years after the stage starts", () => {
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 2400 }).flatTariffUntil).toBe("2031-04");
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 600 }).flatTariffUntil).toBe("2034-04");
  });

  it("excludes social tariff, prepaid and public lighting units whatever they consume", () => {
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 3000, socialTariff: true })).toEqual({
      status: "excluida",
      exclusion: "tarifa-social"
    });
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 3000, prepaid: true }).exclusion).toBe("pre-pagamento");
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 3000, publicLighting: true }).exclusion).toBe(
      "iluminacao-publica"
    );
  });

  it("does not apply to medium and high voltage (Grupo A)", () => {
    expect(classifyHoraCerta({ connection: "media-alta", averageMonthlyKwh: 50000 })).toEqual({ status: "fora-baixa-tensao" });
  });

  it("uses grid energy before credits or injected energy for solar owners", () => {
    const byInjection = classifyHoraCerta({
      connection: "baixa",
      averageMonthlyKwh: 300,
      averageInjectedKwh: 1200,
      generation: "gd2-gd3"
    });
    expect(byInjection.stage?.startsAt).toBe("2029-04");
    expect(byInjection.enrolledByInjection).toBe(true);
    expect(byInjection.flatTariffUntil).toBe("2032-04");

    // Sem geração própria, a energia injetada informada não conta.
    expect(
      classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 300, averageInjectedKwh: 1200 }).status
    ).toBe("nao-entra-automaticamente");
  });

  it("lets GD I systems keep the flat tariff until the end of 2045", () => {
    const result = classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 2000, generation: "gd1" });
    expect(result.stage?.startsAt).toBe("2028-04");
    expect(result.flatTariffUntil).toBe("2045-12-31");
  });

  it("enrolls new solar systems automatically, whatever they consume", () => {
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 120, generation: "nova" })).toEqual({
      status: "entra-gd-nova"
    });
  });

  it("rejects missing or negative consumption", () => {
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: Number.NaN }).status).toBe("dados-invalidos");
    expect(classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: -1 }).status).toBe("dados-invalidos");
    expect(
      classifyHoraCerta({ connection: "baixa", averageMonthlyKwh: 800, averageInjectedKwh: -5, generation: "gd1" }).status
    ).toBe("dados-invalidos");
  });

  it("reads consumption typed the Brazilian way", () => {
    expect(parseKwhInput("1.200")).toBe(1200);
    expect(parseKwhInput("1200")).toBe(1200);
    expect(parseKwhInput("1.250,5")).toBe(1250.5);
    expect(parseKwhInput("980,75 kWh")).toBe(980.75);
    expect(parseKwhInput("1.5")).toBe(1.5);
    expect(parseKwhInput("")).toBeNaN();
    expect(parseKwhInput("abc")).toBeNaN();
  });

  it("averages the months typed from the bill and formats dates in Portuguese", () => {
    expect(averageOfMonths([600, 700, 500, Number.NaN])).toBe(600);
    expect(averageOfMonths([])).toBeNull();
    expect(formatHoraCertaDate("2029-04")).toBe("abril de 2029");
    expect(formatHoraCertaDate("2045-12-31")).toBe("31 de dezembro de 2045");
    // Mês fora do calendário: devolve o número em vez de quebrar.
    expect(formatHoraCertaDate("2029-13")).toBe("13 de 2029");
  });
});
