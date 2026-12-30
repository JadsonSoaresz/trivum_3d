"use server";
import { cookies } from "next/headers";
import { acao } from "@/lib/acao";
import { comoServidor } from "@/lib/db";
import { exigir } from "@/lib/erros";
import { conferirSenha, conferirTotp, gerarHash, hashToken, novoSegredoTotp } from "@/lib/seguranca";
import { validarEmail, validarSenha } from "@/lib/servicos/conta";
import { COOKIE } from "@/lib/sessao";

export const acaoEmpresa = acao(async ({ tx, c }) => {
  await tx.q("update empresa set nome=$1, documento=$2, telefone=$3, email=$4, endereco=$5", [c.texto("nome", "nome da empresa", 120), c.textoOuNulo("documento", 30), c.textoOuNulo("telefone", 30), c.textoOuNulo("email", 200), c.textoOuNulo("endereco", 300)]);
  return { ok: "Dados da empresa salvos." };
});
export const acaoTextos = acao(async ({ tx, c }) => {
  await tx.q("update empresa set validade_dias=$1, prazo_dias=$2, texto_condicoes=$3, texto_rodape=$4", [c.inteiro("validade", "Validade", { min: 1, max: 365 }), c.inteiro("prazo", "Prazo", { max: 365 }), c.texto("condicoes", undefined, 2000), c.texto("rodape", undefined, 2000)]);
  return { ok: "Textos salvos." };
});
export const acaoCustos = acao(async ({ tx, c }) => {
  const margem = c.numero("margem", "Margem padrão", { max: 95 }), minima = c.numero("minima", "Margem mínima", { max: 95 }), impostos = c.numero("impostos", "Impostos e taxas", { max: 95 });
  exigir(minima <= margem, "A margem mínima não pode passar da margem padrão.");
  exigir(margem + impostos < 100, "Margem e impostos somados precisam ficar abaixo de 100%.");
  await tx.q("update empresa set tarifa_kwh_centavos=$1, hora_trabalho_centavos=$2, margem_padrao=$3, margem_minima=$4, impostos_pct=$5, reserva_falhas_pct=$6, perda_filamento_pct=$7",
    [c.numero("tarifa", "Tarifa de energia", { max: 100 }) * 100, c.dinheiro("hora", "Hora de trabalho"), margem, minima, impostos, c.numero("reserva", "Reserva para falhas", { max: 100 }), c.numero("perda", "Perda de filamento", { max: 100 })]);
  return { ok: "Custos padrão salvos. Orçamentos já enviados não mudam." };
});
export const acaoConfigurada = acao(async ({ tx }) => { await tx.q("update empresa set configurada = true"); return { ir: "/" }; });
export const acaoTirarLogo = acao(async ({ tx }) => { await tx.q("update empresa set logo_arquivo_id = null"); return { ok: "Logo retirado." }; });

export const acaoUsuario = acao(async ({ tx, s, c }) => {
  const id = c.idOuNulo("id"), nome = c.texto("nome", "nome", 120), email = c.texto("email", "e-mail", 200);
  const senha = c.senha("senha");
  validarEmail(email);
  if (!id) {
    validarSenha(senha);
    await tx.q("insert into usuario (nome, email, senha_hash) values ($1,$2,$3)", [nome, email, await gerarHash(senha)]);
    return { ok: `${nome} já pode entrar com a senha que você definiu.` };
  }
  const ativo = c.marcado("ativo");
  exigir(id !== s.usuarioId || ativo, "Você não pode tirar o próprio acesso.");
  const u = await tx.um("update usuario set nome=$2, email=$3, ativo=$4 where id=$1 returning id", [id, nome, email, ativo]);
  exigir(u, "Usuário não encontrado.");
  if (senha) validarSenha(senha);
  const hash = senha ? await gerarHash(senha) : null;
  if (hash) await tx.q("update usuario set senha_hash=$2, totp_ativo=false, totp_segredo=null where id=$1", [id, hash]);
  // Fecha as sessões abertas quando a senha muda ou o acesso é retirado. A tabela de sessões fica fora do papel da empresa.
  if (hash || !ativo) depois(() => comoServidor((t) => t.q("delete from sessao where usuario_id = $1", [id])));
  return { ok: "Usuário salvo." };
});
/** Roda após a transação atual: o banco embutido atende uma transação por vez. */
const depois = (fn: () => Promise<unknown>) => void setTimeout(() => fn().catch((e) => console.error("[sessões]", e)), 0);

export const acaoTrocarSenha = acao(async ({ tx, s, c }) => {
  const u = (await tx.um("select senha_hash from usuario where id = $1", [s.usuarioId]))!;
  exigir(await conferirSenha(c.senha("atual"), u.senha_hash), "A senha atual não confere.");
  const nova = c.senha("nova");
  validarSenha(nova);
  const hash = await gerarHash(nova), token = (await cookies()).get(COOKIE)?.value;
  await tx.q("update usuario set senha_hash = $2 where id = $1", [s.usuarioId, hash]);
  depois(() => comoServidor((t) => t.q("delete from sessao where usuario_id = $1 and token_hash <> $2", [s.usuarioId, hashToken(token ?? "")])));
  return { ok: "Senha trocada. Os outros aparelhos foram desconectados." };
});
export const acaoIniciarTotp = acao(async ({ tx, s }) => {
  exigir(!s.totpAtivo, "A verificação já está ativa.");
  await tx.q("update usuario set totp_segredo = $2 where id = $1", [s.usuarioId, novoSegredoTotp()]);
  return { ok: "Leia o QR code com o aplicativo autenticador." };
});
export const acaoAtivarTotp = acao(async ({ tx, s, c }) => {
  const u = (await tx.um("select totp_segredo from usuario where id = $1", [s.usuarioId]))!;
  const passo = u.totp_segredo && conferirTotp(u.totp_segredo, c.texto("codigo"));
  exigir(passo, "Código incorreto. Confira o relógio do celular e tente de novo.");
  await tx.q("update usuario set totp_ativo = true, totp_ultimo_passo = $2 where id = $1", [s.usuarioId, passo]);
  return { ok: "Verificação em duas etapas ativada." };
});
export const acaoDesativarTotp = acao(async ({ tx, s, c }) => {
  const u = (await tx.um("select senha_hash from usuario where id = $1", [s.usuarioId]))!;
  exigir(await conferirSenha(c.senha("senha"), u.senha_hash), "A senha não confere.");
  await tx.q("update usuario set totp_ativo = false, totp_segredo = null where id = $1", [s.usuarioId]);
  return { ok: "Verificação em duas etapas desativada." };
});
