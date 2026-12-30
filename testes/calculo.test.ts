import { describe, expect, it } from "vitest";
import { calcularPreco, custoItem, ratear } from "@/lib/calculo";
import { cnpjValido, cpfValido, lerNumero, lerTempo, somarMeses, campoTempo, dinheiro } from "@/lib/formato";
import { codigoTotp, conferirTotp } from "@/lib/seguranca";

const custos = { precoKg: 10000, potenciaW: 150, tarifaKwh: 100, maquinaHora: 150, horaTrabalho: 2500, perdaPct: 5, reservaPct: 10 };

describe("exemplo do documento", () => {
  const c = custoItem({ quantidade: 10, modo: "peca", pecasPorMesa: 1, tempoMin: 240, pesoG: 80, maoObraMin: 120 }, custos);
  it("custos", () => {
    expect(c.filamento).toBeCloseTo(8400);
    expect(c.energia).toBeCloseTo(600);
    expect(c.maquina).toBeCloseTo(6000);
    expect(c.maoObra).toBeCloseTo(5000);
    expect(c.reserva).toBeCloseTo(2000);
  });
  it("preço, impostos e lucro", () => {
    const p = calcularPreco({ custo: c.total + 1000, margemPct: 40, impostosPct: 10 });
    expect(p.custo).toBeCloseTo(23000);
    expect([p.precoFinal, Math.round(p.impostos), Math.round(p.lucro)]).toEqual([46000, 4600, 18400]);
  });
  it("desconto de 10% leva a margem a 34,4%", () => {
    const p = calcularPreco({ custo: 23000, margemPct: 40, impostosPct: 10, descontoPct: 10 });
    expect(p.precoFinal).toBe(41400);
    expect(p.margemPct).toBeCloseTo(34.4, 1);
  });
  it("preço digitado recalcula a margem; 100% de markup = 50% de margem sem impostos", () => {
    const p = calcularPreco({ custo: 5000, margemPct: 10, impostosPct: 0, precoManual: 10000 });
    expect([p.margemPct, p.markupPct]).toEqual([50, 100]);
  });
  it("recusa margem impossível", () => expect(() => calcularPreco({ custo: 1, margemPct: 95, impostosPct: 10 })).toThrow());
});

it("mesa cheia divide tempo e peso pelas peças", () => {
  const c = custoItem({ quantidade: 25, modo: "mesa", pecasPorMesa: 10, tempoMin: 600, pesoG: 500, maoObraMin: 0 }, custos);
  expect([c.horas, c.pesoTotalG, c.mesas]).toEqual([25, 1250, 3]);
});
it("rateio nunca perde centavo", () => {
  expect(ratear(100, [1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
  expect(ratear(101, [0, 0]).reduce((a, b) => a + b)).toBe(101);
});
it("lê números e tempos como o brasileiro digita", () => {
  expect(["1.234,56", "1234.56", "R$ 1.500", "0.4", "0,15", "1.500"].map(lerNumero)).toEqual([1234.56, 1234.56, 1500, 0.4, 0.15, 1500]);
  expect(["3h30", "3:30", "45min", "3,5h", "2", "4h"].map(lerTempo)).toEqual([210, 210, 45, 210, 120, 240]);
  expect(lerTempo("abc")).toBeNaN();
  for (const m of [5, 59, 60, 61, 210]) expect(lerTempo(campoTempo(m))).toBe(m);
  expect(dinheiro(-1)).toContain("0,01");
});
it("parcela no dia 31 cai no fim do mês curto", () => {
  expect([1, 2, 12].map((n) => somarMeses("2026-12-31", n))).toEqual(["2027-01-31", "2027-02-28", "2027-12-31"]);
});
it("CPF e CNPJ, inclusive alfanumérico", () => {
  expect([cpfValido("52998224725"), cpfValido("52998224724"), cpfValido("11111111111")]).toEqual([true, false, false]);
  expect([cnpjValido("11222333000181"), cnpjValido("12ABC34501DE35"), cnpjValido("11222333000182")]).toEqual([true, true, false]);
});
it("TOTP segue o vetor da RFC 6238 e não aceita reuso", () => {
  const seg = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  expect(codigoTotp(seg, 1)).toBe("287082");
  expect(conferirTotp(seg, "287082", 0, 59000)).toBe(1);
  expect(conferirTotp(seg, "287082", 1, 59000)).toBeNull();
});
