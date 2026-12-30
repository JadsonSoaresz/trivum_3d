"use server";
import { acao } from "@/lib/acao";
import { exigir } from "@/lib/erros";
import { CATEGORIAS_DESPESA } from "@/lib/rotulos";

export const acaoDespesa = acao(async ({ tx, c }) => {
  const id = c.idOuNulo("id");
  const categoria = c.opcao("categoria", "Categoria", Object.keys(CATEGORIAS_DESPESA));
  const v = [c.texto("descricao", "descrição", 200), categoria, c.opcao("tipo", "Tipo", ["fixa", "variavel"]), c.dinheiro("valor", "Valor", { min: 1 }), c.data("vencimento", "Vencimento"), c.dataOuNulo("pago", "Pago em"), CATEGORIAS_DESPESA[categoria]];
  if (id) await tx.q("update despesa set descricao=$2, categoria=$3, tipo=$4, valor_centavos=$5, vencimento=$6, pago_em=$7, ja_no_custo=$8 where id=$1", [id, ...v]);
  else await tx.q("insert into despesa (descricao, categoria, tipo, valor_centavos, vencimento, pago_em, ja_no_custo) values ($1,$2,$3,$4,$5,$6,$7)", v);
  return { ok: "Despesa salva." };
});
export const acaoPagarDespesa = acao(async ({ tx, c }) => {
  const r = await tx.um("update despesa set pago_em = case when pago_em is null then hoje() end where id = $1 returning pago_em", [c.id("id")]);
  exigir(r, "Despesa não encontrada.");
  return { ok: r.pago_em ? "Despesa paga hoje." : "Despesa voltou a ficar em aberto." };
});
export const acaoExcluirDespesa = acao(async ({ tx, s, c }) => {
  const d = await tx.um("delete from despesa where id = $1 returning id, descricao, valor_centavos", [c.id("id")]);
  exigir(d, "Despesa não encontrada.");
  await tx.q("insert into auditoria (empresa_id, tabela, registro_id, campo, valor_anterior, valor_novo, usuario_id) values ($1,'despesa',$2,'excluida',$3,null,$4)", [s.empresaId, d.id, `${d.descricao} (${d.valor_centavos})`, s.usuarioId]);
  return { ok: "Despesa excluída." };
});
