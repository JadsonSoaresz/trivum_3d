/**
 * Cálculo do orçamento. Usado na tela (ao vivo) e no servidor (valor que vale).
 * Tudo em centavos; custos mantêm a fração e só o preço é arredondado (RNF-12).
 */
export type CustosDia = {
  precoKg: number;
  potenciaW: number;
  tarifaKwh: number;
  maquinaHora: number;
  horaTrabalho: number;
  perdaPct: number;
  reservaPct: number;
};

export type MedidaItem = {
  quantidade: number;
  modo: "peca" | "mesa";
  pecasPorMesa: number;
  tempoMin: number;
  pesoG: number;
  maoObraMin: number;
};

export type CustoItem = {
  pesoTotalG: number;
  horas: number;
  mesas: number;
  filamento: number;
  energia: number;
  maquina: number;
  maoObra: number;
  reserva: number;
  total: number;
};

/** Tempo e peso de uma peça. No modo mesa, divide o valor da mesa cheia. */
export function porPeca(m: Pick<MedidaItem, "modo" | "pecasPorMesa" | "tempoMin" | "pesoG">) {
  const divisor = m.modo === "mesa" ? m.pecasPorMesa : 1;
  return { tempoMin: m.tempoMin / divisor, pesoG: m.pesoG / divisor };
}

export function custoItem(m: MedidaItem, c: CustosDia): CustoItem {
  const peca = porPeca(m);
  const pesoTotalG = peca.pesoG * m.quantidade;
  const horas = (peca.tempoMin * m.quantidade) / 60;
  const filamento = (pesoTotalG / 1000) * c.precoKg * (1 + c.perdaPct / 100);
  const energia = (c.potenciaW / 1000) * horas * c.tarifaKwh;
  const maquina = horas * c.maquinaHora;
  const maoObra = (m.maoObraMin / 60) * c.horaTrabalho;
  const reserva = ((filamento + energia + maquina + maoObra) * c.reservaPct) / 100;
  return {
    pesoTotalG, horas, mesas: Math.ceil(m.quantidade / m.pecasPorMesa),
    filamento, energia, maquina, maoObra, reserva,
    total: filamento + energia + maquina + maoObra + reserva,
  };
}

export type Preco = {
  custo: number;
  precoBase: number;
  desconto: number;
  precoFinal: number;
  impostos: number;
  lucro: number;
  margemPct: number;
  markupPct: number;
};

export function calcularPreco(e: {
  custo: number;
  margemPct: number;
  impostosPct: number;
  precoManual?: number | null;
  descontoPct?: number;
}): Preco {
  const sobra = 1 - e.margemPct / 100 - e.impostosPct / 100;
  if (e.precoManual == null && sobra <= 0) {
    throw new RangeError("Margem e impostos somados precisam ficar abaixo de 100%.");
  }
  const precoBase = e.precoManual ?? arredondar(e.custo / sobra);
  const precoFinal = arredondar(precoBase * (1 - (e.descontoPct ?? 0) / 100));
  const impostos = (precoFinal * e.impostosPct) / 100;
  const lucro = precoFinal - impostos - e.custo;
  return {
    custo: e.custo, precoBase, desconto: precoBase - precoFinal, precoFinal, impostos, lucro,
    margemPct: precoFinal > 0 ? (lucro / precoFinal) * 100 : e.custo > 0 ? -100 : 0,
    markupPct: e.custo > 0 ? (precoFinal / e.custo - 1) * 100 : 0,
  };
}

/** Evita que 0,5 centavo vire 0,49999 por erro de ponto flutuante. */
export const arredondar = (v: number) => Math.round(Number(v.toFixed(6)));

/** Compara margens sem reprovar 19,9999% quando o mínimo é 20%. */
export const abaixoDoMinimo = (margem: number, minimo: number) => margem < minimo - 0.005;

/** Divide um valor em partes proporcionais aos pesos, sem perder centavo. */
export function ratear(total: number, pesos: number[]): number[] {
  if (!pesos.length) return [];
  const soma = pesos.reduce((a, b) => a + b, 0);
  const base = soma > 0 ? pesos : pesos.map(() => 1);
  const divisor = soma > 0 ? soma : pesos.length;
  let acumulado = 0, usado = 0;
  return base.map((p) => {
    acumulado += p;
    const parte = Math.round((total * acumulado) / divisor) - usado;
    usado += parte;
    return parte;
  });
}
