import type { Tx } from "../db";
import { exigir } from "../erros";
import { hojeISO } from "../formato";

export async function mudarStatusImpressora(tx: Tx, id: string, status: string) {
  const i = await tx.um("select status from impressora where id = $1 for update", [id]);
  exigir(i, "Impressora não encontrada.");
  exigir(["livre", "erro", "manutencao", "desativada"].includes(status), "Status inválido.");
  exigir(!["imprimindo", "pausada"].includes(i.status), "Há um trabalho em andamento. Conclua ou marque falha antes.");
  await tx.q("update impressora set status = $2 where id = $1", [id, status]);
}

/** RN-11: o bico novo começa do zero e o anterior fica no histórico. */
export async function trocarBico(tx: Tx, impressoraId: string, d: { diametro: number; material: string; data: string }) {
  const i = await tx.um("select status from impressora where id = $1 for update", [impressoraId]);
  exigir(i, "Impressora não encontrada.");
  exigir(!["imprimindo", "pausada"].includes(i.status), "Há um trabalho em andamento. Troque o bico depois que ele terminar.");
  await tx.q("update bico set removido_em = $2 where impressora_id = $1 and removido_em is null", [impressoraId, d.data]);
  await tx.q("insert into bico (impressora_id, diametro, material, instalado_em) values ($1,$2,$3,$4)", [impressoraId, d.diametro, d.material, d.data]);
}

/** RN-10: a preventiva zera só o contador do item, nunca o total da máquina. */
export async function registrarManutencao(tx: Tx, impressoraId: string, d: {
  planoId: string | null; data: string; tipo: string; descricao: string; pecas: string | null; custo: number; responsavel: string | null; lancarDespesa: boolean;
}) {
  const i = await tx.um("select nome, minutos_totais from impressora where id = $1", [impressoraId]);
  exigir(i, "Impressora não encontrada.");
  exigir(d.data <= hojeISO(), "A data da manutenção não pode ser futura.");
  if (d.planoId) {
    const p = await tx.um("select id from manutencao_plano where id = $1 and impressora_id = $2", [d.planoId, impressoraId]);
    exigir(p, "Item do plano não encontrado.");
  }
  await tx.q(
    `insert into manutencao (impressora_id, plano_id, data, tipo, descricao, pecas, custo_centavos, responsavel, minutos_na_data)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [impressoraId, d.planoId, d.data, d.tipo, d.descricao, d.pecas, d.custo, d.responsavel, i.minutos_totais]);
  if (d.planoId) await tx.q("update manutencao_plano set minutos_base = $2, data_base = $3 where id = $1", [d.planoId, i.minutos_totais, d.data]);
  if (d.lancarDespesa && d.custo > 0) {
    await tx.q(
      `insert into despesa (descricao, categoria, tipo, valor_centavos, vencimento, pago_em, ja_no_custo) values ($1,'Manutenção','variavel',$2,$3,$3,true)`,
      [`${i.nome}: ${d.descricao}`.slice(0, 200), d.custo, d.data]);
  }
}

/** Horas somadas no mês atual, por impressora (IMP-03). */
export const HORAS_MES = `(select coalesce(sum(tempo_real_min),0) from trabalho t where t.impressora_id = i.id
  and t.concluido_em >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;
