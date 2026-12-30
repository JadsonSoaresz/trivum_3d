"use server";
import { acao } from "@/lib/acao";
import { exigir } from "@/lib/erros";
import { FORMAS } from "@/lib/rotulos";
import * as ped from "@/lib/servicos/pedidos";
import { conferir, redividir } from "@/lib/servicos/producao";
import { desfazerRecebimento, receber } from "@/lib/servicos/financeiro";
import { apagar } from "@/lib/arquivos";
import { dinheiro } from "@/lib/formato";

export const acaoPedidoDireto = acao(async ({ tx, c }) => {
  const r = await ped.criarDireto(tx, {
    clienteId: c.id("cliente", "Cliente"), prazo: c.data("prazo", "Prazo"), prioridade: c.inteiro("prioridade", "Prioridade", { max: 3, padrao: 1 }),
    responsavelId: c.idOuNulo("responsavel"), observacoes: c.textoOuNulo("observacoes"), itens: c.json("itens"),
    condicao: { sinal: c.dinheiro("sinal", "Sinal", { padrao: 0 }), parcelas: c.inteiro("parcelas", "Parcelas", { min: 1, max: 24, padrao: 1 }), vencimento: c.data("vencimento", "Vencimento") },
  }, c.marcado("confirmar"));
  return { ok: `Pedido ${r.numero} criado.`, ir: `/pedidos/${r.id}` };
});
export const acaoEditarPedido = acao(async ({ tx, c }) => {
  await ped.editar(tx, c.id("id"), { prazo: c.data("prazo", "Prazo"), prioridade: c.inteiro("prioridade", "Prioridade", { max: 3 }), responsavelId: c.idOuNulo("responsavel"), observacoes: c.textoOuNulo("observacoes") });
  return { ok: "Pedido atualizado." };
});
export const acaoStatusPedido = acao(async ({ tx, c }) => {
  await ped.mudarStatus(tx, c.id("id"), c.texto("status"));
  return { ok: "Status atualizado." };
});
export const acaoEntregar = acao(async ({ tx, c }) => {
  const r = await ped.entregar(tx, c.id("id"), { tipo: c.opcao("tipo", "Forma de entrega", ["retirada", "motoboy", "transportadora"]), rastreio: c.textoOuNulo("rastreio", 100), confirmarSaldo: c.marcado("confirmar") });
  return r.confirmar ? r : { ok: "Entrega registrada." };
});
export const acaoCancelarPedido = acao(async ({ tx, c }) => {
  const r = await ped.cancelar(tx, c.id("id"), c.texto("motivo", "motivo"));
  return { ok: r.recebido > 0 ? `Pedido cancelado. O cliente já pagou ${dinheiro(r.recebido)}; combine a devolução.` : "Pedido cancelado e filamento liberado." };
});
export const acaoConferir = acao(async ({ tx, c }) => {
  const ruins = c.inteiro("ruins", "Reprovadas", { padrao: 0 });
  await conferir(tx, c.id("item"), c.inteiro("boas", "Aprovadas", { padrao: 0 }), ruins);
  return { ok: ruins ? `Conferência registrada. ${ruins} peça(s) voltaram para a fila.` : "Conferência registrada." };
});
export const acaoRedividir = acao(async ({ tx, c }) => {
  await redividir(tx, c.id("item"), c.inteiro("porMesa", "Peças por mesa", { min: 1, max: 10000 }));
  return { ok: "Fila dividida de novo." };
});
export const acaoExcluirArquivo = acao(async ({ tx, s, c }) => {
  const id = c.id("id");
  const r = await tx.um("delete from arquivo where id = $1 and finalidade = 'pedido' returning nome", [id]);
  exigir(r, "Arquivo não encontrado.");
  apagar(s.empresaId, id);
  return { ok: `${r.nome} excluído.` };
});
export const acaoReceber = acao(async ({ tx, c }) => {
  await receber(tx, c.id("id"), { valor: c.dinheiro("valor", "Valor", { min: 1 }), data: c.data("data", "Data"), forma: c.opcao("forma", "Forma de pagamento", Object.keys(FORMAS)), taxa: c.dinheiro("taxa", "Taxa", { padrao: 0 }) });
  return { ok: "Recebimento registrado." };
});
export const acaoDesfazerRecebimento = acao(async ({ tx, c }) => {
  await desfazerRecebimento(tx, c.id("id"));
  return { ok: "Recebimento desfeito. A cobrança voltou a ficar em aberto." };
});
export const acaoVencimento = acao(async ({ tx, c }) => {
  const r = await tx.um("update pagamento set vencimento = $2 where id = $1 and recebido_em is null and not cancelado returning id", [c.id("id"), c.data("vencimento", "Vencimento")]);
  exigir(r, "Cobrança não encontrada.");
  return { ok: "Vencimento alterado." };
});
