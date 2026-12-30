import { proximoNumero, type Tx } from "../db";
import { exigir } from "../erros";
import { calcularPreco, custoItem } from "../calculo";
import { dinheiro } from "../formato";
import { avisarMargem, custosDoDia, custosPara } from "./orcamentos";
import { gerarCobrancas, saldoAberto, type Condicao } from "./financeiro";
import { gerarTrabalhos } from "./producao";

export type ItemDireto = {
  descricao: string; quantidade: number; imprimir: boolean; materialId: string | null; impressoraId: string | null;
  pecasPorMesa: number; tempoPecaMin: number; pesoPecaG: number; precoCentavos: number;
};
export type PedidoDireto = {
  clienteId: string; prazo: string; prioridade: number; responsavelId: string | null; observacoes: string | null;
  condicao: Condicao; itens: ItemDireto[];
};

async function responsavelValido(tx: Tx, id: string | null) {
  if (id) exigir(await tx.um("select 1 from usuario where id = $1 and ativo", [id]), "Responsável não encontrado.");
}

/** PED-01: venda rápida, sem orçamento. */
export async function criarDireto(tx: Tx, d: PedidoDireto, confirmado = false) {
  exigir(d.itens.length > 0 && d.itens.length <= 50, "Inclua de 1 a 50 itens.");
  const cli = await tx.um("select 1 from cliente where id = $1 and arquivado_em is null", [d.clienteId]);
  exigir(cli, "Escolha um cliente ativo.");
  await responsavelValido(tx, d.responsavelId);
  const dia = await custosDoDia(tx);
  let custo = 0, total = 0;
  for (const i of d.itens) {
    exigir(i.descricao.trim(), "Todo item precisa de uma descrição.");
    exigir(Number.isInteger(i.quantidade) && i.quantidade > 0 && i.quantidade <= 100_000, `${i.descricao}: quantidade inválida.`);
    exigir(Number.isInteger(i.precoCentavos) && i.precoCentavos >= 0 && i.precoCentavos <= 1_000_000_000, `${i.descricao}: preço inválido.`);
    total += i.precoCentavos;
    if (!i.imprimir) continue;
    exigir(Number.isInteger(i.pecasPorMesa) && i.pecasPorMesa > 0, `${i.descricao}: informe as peças por mesa.`);
    exigir(i.tempoPecaMin > 0 && i.pesoPecaG > 0, `${i.descricao}: informe tempo e peso por peça.`);
    custo += custoItem(
      { quantidade: i.quantidade, modo: "peca", pecasPorMesa: i.pecasPorMesa, tempoMin: i.tempoPecaMin, pesoG: i.pesoPecaG, maoObraMin: 0 },
      custosPara(dia, i.materialId ?? "", i.impressoraId ?? ""),
    ).total;
  }
  const { margemPct } = calcularPreco({ custo, margemPct: 0, impostosPct: dia.empresa.impostos_pct, precoManual: total });
  avisarMargem(margemPct, dia.empresa.margem_minima, confirmado);

  const numero = await proximoNumero(tx, "pedido");
  const p = (await tx.um<{ id: string }>(
    `insert into pedido (numero, cliente_id, prazo, prioridade, responsavel_id, total_centavos, impostos_pct, custo_orcado_centavos, observacoes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [numero, d.clienteId, d.prazo, d.prioridade, d.responsavelId, total, dia.empresa.impostos_pct, custo, d.observacoes]))!;
  for (const [k, i] of d.itens.entries()) {
    const it = (await tx.um<{ id: string }>(
      `insert into pedido_item (pedido_id, ordem, descricao, quantidade, material_id, impressora_id, precisa_imprimir, pecas_por_mesa, tempo_peca_min, peso_peca_g, preco_centavos)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [p.id, k, i.descricao.trim(), i.quantidade, i.imprimir ? i.materialId : null, i.imprimir ? i.impressoraId : null, i.imprimir,
        i.imprimir ? i.pecasPorMesa : 1, i.imprimir ? i.tempoPecaMin : 0, i.imprimir ? i.pesoPecaG : 0, i.precoCentavos]))!;
    await gerarTrabalhos(tx, it.id, i.quantidade);
  }
  if (total > 0) await gerarCobrancas(tx, p.id, total, d.condicao);
  return { id: p.id, numero };
}

async function travar(tx: Tx, id: string) {
  const p = await tx.um("select * from pedido where id = $1 for update", [id]);
  exigir(p, "Pedido não encontrado.");
  exigir(p.status !== "cancelado", "Este pedido foi cancelado.");
  exigir(p.status !== "entregue", "Este pedido já foi entregue.");
  return p;
}

async function conferirPecas(tx: Tx, id: string, novo: string) {
  const itens = await tx.q("select descricao, quantidade, prontas, conferidas from item_progresso where pedido_id = $1", [id]);
  const falta = itens.find((i) => i.prontas < i.quantidade);
  exigir(!falta, `Ainda faltam peças: ${falta?.descricao} (${falta?.prontas} de ${falta?.quantidade}).`);
  if (novo === "pronto") {
    const sem = itens.find((i) => i.conferidas < i.quantidade);
    exigir(!sem, `Falta conferir: ${sem?.descricao} (${sem?.conferidas} de ${sem?.quantidade} conferidas).`);
  }
}

export async function mudarStatus(tx: Tx, id: string, novo: string) {
  const p = await travar(tx, id);
  exigir(["aprovado", "producao", "acabamento", "conferencia", "pronto"].includes(novo), "Use Entregar ou Cancelar para encerrar o pedido.");
  if (p.status === novo) return;
  if (["acabamento", "conferencia", "pronto"].includes(novo)) await conferirPecas(tx, id, novo);
  await tx.q("update pedido set status = $2 where id = $1", [id, novo]);
}

/** RN-14: com saldo em aberto, pede confirmação; a cobrança continua ativa. */
export async function entregar(tx: Tx, id: string, d: { tipo: string; rastreio: string | null; confirmarSaldo: boolean }) {
  const p = await travar(tx, id);
  exigir(p.status === "pronto", "O pedido precisa estar pronto para ser entregue.");
  const aberto = await saldoAberto(tx, id);
  if (aberto > 0 && !d.confirmarSaldo) {
    return { confirmar: `Ainda há ${dinheiro(aberto)} em aberto. Se entregar agora, a cobrança continua ativa.` };
  }
  await tx.q("update pedido set status = 'entregue', entregue_em = now(), entrega_tipo = $2, entrega_rastreio = $3 where id = $1", [id, d.tipo, d.rastreio]);
  return {};
}

/** RN-12: a reserva some com o pedido; o que já foi impresso continua como custo. */
export async function cancelar(tx: Tx, id: string, motivo: string) {
  await travar(tx, id);
  const emAndamento = await tx.um(
    `select 1 from trabalho t join pedido_item i on i.id = t.pedido_item_id where i.pedido_id = $1 and t.status in ('imprimindo','pausado')`, [id]);
  exigir(!emAndamento, "Há um trabalho imprimindo. Conclua ou marque falha antes de cancelar.");
  await tx.q("update trabalho set status = 'cancelado' where status = 'fila' and pedido_item_id in (select id from pedido_item where pedido_id = $1)", [id]);
  await tx.q("update pagamento set cancelado = true where pedido_id = $1 and recebido_em is null", [id]);
  await tx.q("update pedido set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = $2 where id = $1", [id, motivo]);
  return (await tx.um<{ recebido: number }>("select coalesce(sum(valor_centavos),0) as recebido from pagamento where pedido_id = $1 and recebido_em is not null", [id]))!;
}

export async function editar(tx: Tx, id: string, d: { prazo: string; prioridade: number; responsavelId: string | null; observacoes: string | null }) {
  await travar(tx, id);
  await responsavelValido(tx, d.responsavelId);
  await tx.q("update pedido set prazo = $2, prioridade = $3, responsavel_id = $4, observacoes = $5 where id = $1", [id, d.prazo, d.prioridade, d.responsavelId, d.observacoes]);
}
