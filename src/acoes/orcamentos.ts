"use server";
import { acao } from "@/lib/acao";
import * as orc from "@/lib/servicos/orcamentos";
import { hojeISO } from "@/lib/formato";
import { exigir } from "@/lib/erros";
import type { Campos } from "@/lib/campos";

export const acaoSalvarOrcamento = acao(async ({ tx, c }) => {
  const r = await orc.salvar(tx, c.idOuNulo("id"), c.json<orc.EntradaOrcamento>("dados"));
  if (c.texto("enviar") === "1") {
    await orc.enviar(tx, r.id, c.marcado("confirmar"));
    return { ok: `Orçamento ${r.numero} marcado como enviado.`, ir: `/orcamentos/${r.id}` };
  }
  return { ok: `Orçamento ${r.numero} salvo.`, ir: `/orcamentos/${r.id}` };
});
export const acaoEnviarOrcamento = acao(async ({ tx, c }) => {
  await orc.enviar(tx, c.id("id"), c.marcado("confirmar"));
  return { ok: "Orçamento marcado como enviado. Os custos de hoje ficam guardados." };
});
export const acaoRevisar = acao(async ({ tx, c }) => {
  const id = c.id("id");
  await orc.revisar(tx, id);
  return { ok: "Orçamento reaberto. Confira os valores e salve.", ir: `/orcamentos/${id}/editar` };
});
export const acaoRecusar = acao(async ({ tx, c }) => {
  await orc.recusar(tx, c.id("id"), c.texto("motivo", "motivo"));
  return { ok: "Recusa registrada." };
});
export const acaoDuplicar = acao(async ({ tx, c }) => {
  const r = await orc.duplicar(tx, c.id("id"));
  return { ok: `Orçamento ${r.numero} criado com os custos de hoje.`, ir: `/orcamentos/${r.id}/editar` };
});
function condicaoDe(c: Campos) {
  return { sinal: c.dinheiro("sinal", "Sinal", { padrao: 0 }), parcelas: c.inteiro("parcelas", "Parcelas", { min: 1, max: 24, padrao: 1 }), vencimento: c.data("vencimento", "Vencimento do saldo") };
}
export const acaoAprovar = acao(async ({ tx, c }) => {
  const prazo = c.data("prazo", "Prazo de entrega");
  exigir(prazo >= hojeISO(), "O prazo não pode estar no passado.");
  const r = await orc.aprovar(tx, c.id("id"), { prazo, responsavelId: c.idOuNulo("responsavel"), condicao: condicaoDe(c) });
  return { ok: r.faltando.length ? `Pedido ${r.numero} criado. Falta filamento: ${r.faltando.map((f) => f.nome).join(", ")}.` : `Pedido ${r.numero} criado e filamento reservado.`, ir: `/pedidos/${r.id}` };
});
