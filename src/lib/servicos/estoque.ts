import { proximoNumero, type Tx } from "../db";
import { exigir } from "../erros";

export type NovoCarretel = {
  materialId: string; lote: string | null; pesoG: number; taraG: number; precoCentavos: number; compradoEm: string; quantidade: number; lancarDespesa: boolean;
};

export async function criarCarreteis(tx: Tx, d: NovoCarretel) {
  const m = await tx.um("select tipo, cor from material where id = $1 and arquivado_em is null", [d.materialId]);
  exigir(m, "Material não encontrado.");
  exigir(d.quantidade >= 1 && d.quantidade <= 100, "Cadastre de 1 a 100 carretéis por vez.");
  const ids: string[] = [];
  for (let i = 0; i < d.quantidade; i++) {
    const c = (await tx.um<{ id: string }>(
      `insert into carretel (material_id, numero, lote, peso_inicial_g, peso_atual_g, tara_g, preco_centavos, comprado_em)
       values ($1,$2,$3,$4,$4,$5,$6,$7) returning id`,
      [d.materialId, await proximoNumero(tx, "carretel"), d.lote, d.pesoG, d.taraG, d.precoCentavos, d.compradoEm]))!;
    await tx.q("insert into movimento_estoque (carretel_id, tipo, gramas, observacao) values ($1,'entrada',$2,'Compra')", [c.id, d.pesoG]);
    ids.push(c.id);
  }
  if (d.lancarDespesa && d.precoCentavos > 0) {
    await tx.q(
      `insert into despesa (descricao, categoria, tipo, valor_centavos, vencimento, pago_em, ja_no_custo) values ($1,'Filamento','variavel',$2,$3,$3,true)`,
      [`${d.quantidade} carretel(éis) de ${m.tipo} ${m.cor}`, d.precoCentavos * d.quantidade, d.compradoEm]);
  }
  return ids;
}

/** EST-05: na balança vai o carretel inteiro; o sistema desconta o peso dele vazio. */
export async function pesar(tx: Tx, id: string, pesoNaBalanca: number) {
  const c = await tx.um("select peso_atual_g, tara_g from carretel where id = $1 and arquivado_em is null for update", [id]);
  exigir(c, "Carretel não encontrado.");
  const novo = pesoNaBalanca - c.tara_g;
  exigir(novo >= 0, `O peso é menor que o do carretel vazio (${c.tara_g} g). Confira a balança.`);
  const dif = novo - c.peso_atual_g;
  if (dif === 0) return { novo, dif };
  await tx.q("insert into movimento_estoque (carretel_id, tipo, gramas, observacao) values ($1,'ajuste',$2,'Pesagem')", [id, dif]);
  await tx.q("update carretel set peso_atual_g = $2 where id = $1", [id, novo]);
  return { novo, dif };
}

export async function arquivarCarretel(tx: Tx, id: string) {
  const uso = await tx.um("select 1 from trabalho where carretel_id = $1 and status in ('imprimindo','pausado')", [id]);
  exigir(!uso, "Este carretel está em uso agora.");
  await tx.q("update impressora set carretel_id = null where carretel_id = $1", [id]);
  await tx.q("update carretel set arquivado_em = now() where id = $1", [id]);
}

export const carreteisAtivos = (tx: Tx) =>
  tx.q<{ id: string; numero: number; material_id: string; tipo: string; nome: string; cor_hex: string; peso_atual_g: number }>(
    `select c.id, c.numero, c.material_id, m.tipo, concat_ws(' ', m.tipo, m.cor, nullif(m.marca,'')) as nome, m.cor_hex, c.peso_atual_g
     from carretel c join material m on m.id = c.material_id where c.arquivado_em is null order by m.tipo, m.cor, c.numero`);
