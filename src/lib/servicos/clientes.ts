import type { Tx } from "../db";
import { exigir } from "../erros";
import { cnpjValido, cpfValido, digitos, limparDocumento } from "../formato";

export type DadosCliente = {
  tipo: "PF" | "PJ"; nome: string; documento: string | null; telefone: string | null; email: string | null;
  observacoes: string | null; preferencias: string | null;
};

/** CLI-06: avisa sobre telefone ou documento repetido; quem cadastra decide se continua. */
export async function salvarCliente(tx: Tx, id: string | null, d: DadosCliente, aceitarRepetido: boolean) {
  const doc = d.documento ? limparDocumento(d.documento) : null;
  const tel = d.telefone ? digitos(d.telefone) : null;
  if (doc) exigir(d.tipo === "PF" ? cpfValido(doc) : cnpjValido(doc), `${d.tipo === "PF" ? "CPF" : "CNPJ"} inválido. Confira os dígitos.`);
  if (tel) exigir(tel.length >= 10 && tel.length <= 15, "Telefone: inclua o DDD, por exemplo (81) 99999-0000.");
  if (d.email) exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email), "E-mail inválido.");
  if (!aceitarRepetido && (doc || tel)) {
    const r = await tx.um(
      "select id, nome, documento = $2 as mesmo_doc from cliente where id is distinct from $1::uuid and anonimizado_em is null and (documento = $2 or telefone = $3) limit 1",
      [id, doc, tel]);
    if (r) return { repetido: { id: r.id as string, nome: r.nome as string, campo: r.mesmo_doc ? "documento" : "telefone" } };
  }
  const v = [d.tipo, d.nome, doc, tel, d.email, d.observacoes, d.preferencias];
  if (id) {
    const u = await tx.um("update cliente set tipo=$1, nome=$2, documento=$3, telefone=$4, email=$5, observacoes=$6, preferencias=$7 where id=$8 and anonimizado_em is null returning id", [...v, id]);
    exigir(u, "Cliente não encontrado.");
    return { id };
  }
  const c = await tx.um<{ id: string }>("insert into cliente (tipo, nome, documento, telefone, email, observacoes, preferencias) values ($1,$2,$3,$4,$5,$6,$7) returning id", v);
  return { id: c!.id };
}

/** RN-15: com histórico, o cadastro fica e só os dados pessoais somem. */
export async function anonimizar(tx: Tx, id: string) {
  const aberto = await tx.um("select 1 from pedido where cliente_id = $1 and status not in ('entregue','cancelado')", [id]);
  exigir(!aberto, "Este cliente tem pedido em andamento. Entregue ou cancele antes de excluir os dados.");
  await tx.q("delete from cliente_endereco where cliente_id = $1", [id]);
  const c = await tx.um(
    `update cliente set nome = 'Cliente removido', documento = null, telefone = null, email = null, observacoes = null, preferencias = null,
       arquivado_em = coalesce(arquivado_em, now()), anonimizado_em = now() where id = $1 returning id`, [id]);
  exigir(c, "Cliente não encontrado.");
}

export const registrarAcesso = (tx: Tx, clienteId: string, acao: "abriu" | "exportou" | "anonimizou") =>
  tx.q("insert into acesso_cliente (cliente_id, acao) values ($1,$2)", [clienteId, acao]);
