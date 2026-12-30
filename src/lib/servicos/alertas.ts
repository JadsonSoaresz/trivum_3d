import type { Tx } from "../db";
import { data, dinheiro, gramas, prazoTexto } from "../formato";
import { vencerAntigos } from "./orcamentos";

export type Alerta = { grave: boolean; tipo: string; texto: string; detalhe: string; href: string };

/** DSH-06. */
export async function alertas(tx: Tx): Promise<Alerta[]> {
  await vencerAntigos(tx);
  const a: Alerta[] = [];
  for (const p of await tx.q(
    `select p.id, p.numero, p.prazo, c.nome, p.prazo < hoje() as atrasado from pedido p join cliente c on c.id = p.cliente_id
     where p.status not in ('entregue','cancelado') and p.prazo <= hoje() + 2 order by p.prazo limit 20`)) {
    a.push({ grave: p.atrasado, tipo: "Prazo", texto: `Pedido ${p.numero}, ${p.nome}`, detalhe: prazoTexto(p.prazo), href: `/pedidos/${p.id}` });
  }
  for (const m of await tx.q(
    `select id, concat_ws(' ', tipo, cor, nullif(marca,'')) as nome, disponivel_g, estoque_minimo_g from material_saldo
     where arquivado_em is null and (disponivel_g < 0 or disponivel_g < estoque_minimo_g) order by disponivel_g limit 20`)) {
    a.push({
      grave: m.disponivel_g < 0, tipo: "Estoque", texto: m.nome, href: `/estoque/${m.id}`,
      detalhe: m.disponivel_g < 0 ? `faltam ${gramas(-m.disponivel_g)} para os pedidos aprovados` : `${gramas(m.disponivel_g)} disponíveis, mínimo ${gramas(m.estoque_minimo_g)}`,
    });
  }
  for (const p of await tx.q("select impressora_id, impressora_nome, item, horas_desde, dias_desde, intervalo_horas from plano_situacao where vencido limit 20")) {
    a.push({
      grave: false, tipo: "Manutenção", texto: `${p.impressora_nome}: ${p.item}`, href: `/impressoras/${p.impressora_id}`,
      detalhe: p.intervalo_horas && p.horas_desde >= p.intervalo_horas ? `${Math.floor(p.horas_desde)} h desde a última` : `${p.dias_desde} dias desde a última`,
    });
  }
  for (const o of await tx.q(
    `select o.id, o.numero, o.validade, c.nome, floor(extract(epoch from now() - o.enviado_em) / 86400)::int as dias from orcamento o join cliente c on c.id = o.cliente_id
     where o.status = 'enviado' and (o.enviado_em < now() - interval '3 days' or o.validade <= hoje() + 1) order by o.validade limit 20`)) {
    a.push({ grave: false, tipo: "Orçamento", texto: `Orçamento ${o.numero}, ${o.nome}`, detalhe: `sem resposta há ${o.dias} dia${o.dias === 1 ? "" : "s"}, vale até ${data(o.validade)}`, href: `/orcamentos/${o.id}` });
  }
  for (const p of await tx.q(
    `select g.pedido_id, p.numero, c.nome, sum(g.valor_centavos) as valor, min(g.vencimento) as venc from pagamento g join pedido p on p.id = g.pedido_id join cliente c on c.id = p.cliente_id
     where g.recebido_em is null and not g.cancelado and g.vencimento < hoje() group by 1,2,3 order by venc limit 20`)) {
    a.push({ grave: true, tipo: "Pagamento", texto: `${dinheiro(p.valor)} de ${p.nome}`, detalhe: `pedido ${p.numero}, venceu em ${data(p.venc)}`, href: `/pedidos/${p.pedido_id}#pagamentos` });
  }
  return a.sort((x, y) => Number(y.grave) - Number(x.grave));
}
