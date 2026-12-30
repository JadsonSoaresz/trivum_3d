import type { Tx } from "../db";
import { exigir } from "../erros";
import { hojeISO, somarMeses } from "../formato";

export type Condicao = { sinal: number; parcelas: number; vencimento: string };

/** FIN-01: sinal vence hoje; o restante divide em parcelas mensais. */
export async function gerarCobrancas(tx: Tx, pedidoId: string, total: number, c: Condicao) {
  exigir(c.sinal >= 0 && c.sinal <= total, "O sinal não pode ser maior que o total do pedido.");
  exigir(c.parcelas >= 1 && c.parcelas <= 24, "Use de 1 a 24 parcelas.");
  const inserir = (desc: string, valor: number, venc: string) =>
    tx.q("insert into pagamento (pedido_id, descricao, valor_centavos, vencimento) values ($1,$2,$3,$4)", [pedidoId, desc, valor, venc]);
  if (c.sinal > 0) await inserir("Sinal", c.sinal, hojeISO());
  const resto = total - c.sinal;
  if (resto <= 0) return;
  exigir(resto >= c.parcelas, "O valor é baixo demais para tantas parcelas.");
  const base = Math.floor(resto / c.parcelas);
  for (let i = 0; i < c.parcelas; i++) {
    const valor = i === c.parcelas - 1 ? resto - base * (c.parcelas - 1) : base;
    const desc = c.parcelas > 1 ? `Parcela ${i + 1} de ${c.parcelas}` : c.sinal > 0 ? "Saldo" : "Pagamento único";
    await inserir(desc, valor, somarMeses(c.vencimento, i));
  }
}

/** Recebimento parcial quita o que entrou e deixa o restante em aberto. */
export async function receber(tx: Tx, id: string, d: { valor: number; data: string; forma: string; taxa: number }) {
  const p = await tx.um("select * from pagamento where id = $1 for update", [id]);
  exigir(p && !p.cancelado, "Cobrança não encontrada.");
  exigir(!p.recebido_em, "Esta cobrança já foi recebida.");
  exigir(d.valor > 0, "Informe o valor recebido.");
  exigir(d.valor <= p.valor_centavos, "O valor recebido é maior que o da cobrança.");
  exigir(d.taxa <= d.valor, "A taxa não pode ser maior que o valor.");
  exigir(d.data <= hojeISO(), "A data do recebimento não pode ser futura.");
  await tx.q("update pagamento set valor_centavos = $2, recebido_em = $3, forma = $4, taxa_centavos = $5 where id = $1", [id, d.valor, d.data, d.forma, d.taxa]);
  const resto = p.valor_centavos - d.valor;
  if (resto > 0) {
    await tx.q("insert into pagamento (pedido_id, descricao, valor_centavos, vencimento) values ($1,$2,$3,$4)", [
      p.pedido_id, `${String(p.descricao).replace(/ \(restante\)$/, "")} (restante)`, resto, p.vencimento,
    ]);
  }
}

export async function desfazerRecebimento(tx: Tx, id: string) {
  const r = await tx.um(
    `update pagamento p set recebido_em = null, forma = null, taxa_centavos = 0,
       cancelado = (select status = 'cancelado' from pedido where id = p.pedido_id)
     where p.id = $1 and p.recebido_em is not null returning id`, [id]);
  exigir(r, "Este recebimento não existe ou já foi desfeito.");
}

export async function saldoAberto(tx: Tx, pedidoId: string) {
  const r = await tx.um<{ aberto: number }>(
    "select coalesce(sum(valor_centavos),0) as aberto from pagamento where pedido_id = $1 and recebido_em is null and not cancelado", [pedidoId]);
  return r!.aberto;
}

export type Resultado = { pedidos: number; faturamento: number; impostos: number; custo: number; perdas: number; despesas: number; lucro: number };

/** RN-16: faturamento conta na data de aprovação do pedido; o caixa é outra conta. */
export async function resultado(tx: Tx, de: string, ate: string): Promise<Resultado> {
  const r = (await tx.um(
    `select count(*) filter (where status <> 'cancelado')::int as pedidos,
       coalesce(sum(faturado),0) as faturamento, coalesce(sum(impostos),0) as impostos,
       coalesce(sum(custo),0) as custo, coalesce(sum(gasto_falhas),0) as perdas
     from pedido_resultado where (aprovado_em at time zone 'America/Sao_Paulo')::date between $1 and $2`, [de, ate]))!;
  const d = (await tx.um(
    "select coalesce(sum(valor_centavos),0) as total from despesa where not ja_no_custo and vencimento between $1 and $2", [de, ate]))!;
  return { ...(r as any), despesas: d.total, lucro: r.faturamento - r.impostos - r.custo - d.total };
}

export async function caixaMensal(tx: Tx, meses = 6) {
  return tx.q<{ mes: string; entradas: number; saidas: number }>(
    `with m as (select generate_series(date_trunc('month', hoje()) - make_interval(months => $1::int - 1),
        date_trunc('month', hoje()), interval '1 month')::date as mes)
     select to_char(m.mes, 'YYYY-MM') as mes,
       coalesce((select sum(valor_centavos - taxa_centavos) from pagamento where recebido_em >= m.mes and recebido_em < (m.mes + interval '1 month')::date), 0) as entradas,
       coalesce((select sum(valor_centavos) from despesa where pago_em >= m.mes and pago_em < (m.mes + interval '1 month')::date), 0) as saidas
     from m order by m.mes`, [meses]);
}
