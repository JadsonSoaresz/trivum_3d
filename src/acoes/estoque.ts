"use server";
import { acao } from "@/lib/acao";
import { exigir } from "@/lib/erros";
import { gramas } from "@/lib/formato";
import { arquivarCarretel, criarCarreteis, pesar } from "@/lib/servicos/estoque";
import type { Campos } from "@/lib/campos";

function carretelDe(c: Campos, materialId: string) {
  return { materialId, lote: c.textoOuNulo("lote", 60), pesoG: c.numero("peso", "Peso do filamento", { min: 1, max: 100000 }), taraG: c.numero("tara", "Peso do carretel vazio", { max: 10000, padrao: 200 }),
    precoCentavos: c.dinheiro("preco", "Preço pago"), compradoEm: c.data("comprado", "Data da compra"), quantidade: c.inteiro("quantidade", "Quantidade", { min: 1, max: 100, padrao: 1 }), lancarDespesa: c.marcado("despesa") };
}
export const acaoMaterial = acao(async ({ tx, c }) => {
  const id = c.idOuNulo("id");
  const hex = c.texto("hex");
  exigir(/^#[0-9a-f]{6}$/i.test(hex), "Escolha a cor na paleta.");
  const v = [c.texto("tipo", "tipo", 40), c.texto("marca", undefined, 60), c.texto("cor", "nome da cor", 60), hex, c.numero("minimo", "Estoque mínimo", { max: 1e6, padrao: 0 })];
  if (id) {
    await tx.q("update material set tipo=$2, marca=$3, cor=$4, cor_hex=$5, estoque_minimo_g=$6 where id=$1", [id, ...v]);
    return { ok: "Material salvo." };
  }
  const igual = await tx.um("select 1 from material where tipo=$1 and lower(marca)=lower($2) and lower(cor)=lower($3) and arquivado_em is null", v.slice(0, 3));
  exigir(!igual, "Este material já existe. Abra a ficha dele para incluir um carretel.");
  const m = (await tx.um("insert into material (tipo, marca, cor, cor_hex, estoque_minimo_g) values ($1,$2,$3,$4,$5) returning id", v))!;
  await criarCarreteis(tx, carretelDe(c, m.id));
  return { ok: "Material e carretel cadastrados.", id: m.id };
});
export const acaoCarretel = acao(async ({ tx, c }) => {
  const ids = await criarCarreteis(tx, carretelDe(c, c.id("material")));
  return { ok: ids.length > 1 ? `${ids.length} carretéis cadastrados.` : "Carretel cadastrado." };
});
export const acaoPesar = acao(async ({ tx, c }) => {
  const r = await pesar(tx, c.id("id"), c.numero("peso", "Peso na balança", { max: 100000 }));
  return { ok: `Saldo corrigido para ${gramas(r.novo)} (${r.dif >= 0 ? "+" : "−"}${gramas(Math.abs(r.dif))}).` };
});
export const acaoArquivarCarretel = acao(async ({ tx, c }) => { await arquivarCarretel(tx, c.id("id")); return { ok: "Carretel arquivado." }; });
