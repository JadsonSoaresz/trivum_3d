"use server";
import { acao } from "@/lib/acao";
import { exigir } from "@/lib/erros";
import { digitos } from "@/lib/formato";
import { anonimizar, registrarAcesso, salvarCliente } from "@/lib/servicos/clientes";

export const acaoCliente = acao(async ({ tx, c }) => {
  const id = c.idOuNulo("id");
  const r = await salvarCliente(tx, id, {
    tipo: c.opcao("tipo", "Tipo", ["PF", "PJ"]), nome: c.texto("nome", "nome", 160), documento: c.textoOuNulo("documento", 30), telefone: c.textoOuNulo("telefone", 30),
    email: c.textoOuNulo("email", 200), observacoes: c.textoOuNulo("observacoes"), preferencias: c.textoOuNulo("preferencias"),
  }, c.marcado("confirmar"));
  if (r.repetido) return { confirmar: `${r.repetido.nome} já está cadastrado com este ${r.repetido.campo}.` };
  return { ok: "Cliente salvo.", id: r.id, ir: id || c.marcado("ficar") ? undefined : `/clientes/${r.id}` };
});

export const acaoEndereco = acao(async ({ tx, c }) => {
  const cep = digitos(c.texto("cep"));
  exigir(!cep || cep.length === 8, "O CEP tem 8 números.");
  await tx.q(
    "insert into cliente_endereco (cliente_id, apelido, cep, logradouro, numero, complemento, bairro, cidade, uf) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [c.id("cliente"), c.textoOuNulo("apelido", 60), cep || null, c.texto("logradouro", "rua"), c.textoOuNulo("numero", 20), c.textoOuNulo("complemento", 100), c.textoOuNulo("bairro", 100), c.texto("cidade", "cidade", 100), c.texto("uf", "UF", 2).toUpperCase()]);
  return { ok: "Endereço salvo." };
});
export const acaoExcluirEndereco = acao(async ({ tx, c }) => {
  await tx.q("delete from cliente_endereco where id = $1", [c.id("id")]);
  return { ok: "Endereço removido." };
});
export const acaoArquivarCliente = acao(async ({ tx, c }) => {
  const r = await tx.um("update cliente set arquivado_em = case when arquivado_em is null then now() end where id = $1 and anonimizado_em is null returning arquivado_em", [c.id("id")]);
  exigir(r, "Cliente não encontrado.");
  return { ok: r.arquivado_em ? "Cliente arquivado." : "Cliente reativado." };
});
export const acaoAnonimizar = acao(async ({ tx, c }) => {
  const id = c.id("id");
  await anonimizar(tx, id);
  await registrarAcesso(tx, id, "anonimizou");
  return { ok: "Dados pessoais removidos. O histórico de pedidos continua." };
});
