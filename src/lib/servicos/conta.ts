import { comoServidor } from "../db";
import { ErroNegocio, exigir } from "../erros";
import { conferirSenha, conferirTotp, gerarHash, hashToken, liberar, limitar, novoToken } from "../seguranca";

export type Sessao = {
  usuarioId: string; empresaId: string; nome: string; email: string;
  empresaNome: string; empresaConfigurada: boolean; totpAtivo: boolean;
};

export const DIAS_SESSAO = 30;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function validarSenha(senha: string) {
  exigir(senha.length >= 8, "A senha precisa ter pelo menos 8 caracteres.");
  exigir(senha.length <= 200, "A senha é longa demais.");
}
export function validarEmail(email: string) {
  exigir(emailOk(email), "Informe um e-mail válido.");
}

export async function cadastrarEmpresa(d: { empresa: string; nome: string; email: string; senha: string }) {
  validarEmail(d.email);
  validarSenha(d.senha);
  const hash = await gerarHash(d.senha);
  return comoServidor(async (tx) => {
    exigir(!(await tx.um("select 1 from usuario where lower(email) = lower($1)", [d.email])), "Este e-mail já tem cadastro. Entre ou recupere a senha.");
    const e = await tx.um<{ id: string }>("insert into empresa (nome) values ($1) returning id", [d.empresa]);
    const u = await tx.um<{ id: string }>(
      "insert into usuario (empresa_id, nome, email, senha_hash) values ($1,$2,$3,$4) returning id",
      [e!.id, d.nome, d.email, hash],
    );
    return { empresaId: e!.id, usuarioId: u!.id };
  });
}

export async function abrirSessao(usuarioId: string) {
  const token = novoToken();
  await comoServidor(async (tx) => {
    await tx.q("delete from sessao where expira_em < now()");
    await tx.q(`insert into sessao values ($1, $2, now() + interval '${DIAS_SESSAO} days')`, [hashToken(token), usuarioId]);
  });
  return token;
}

// Conferida quando o e-mail não existe, para o tempo de resposta não revelar isso.
let hashFalso: Promise<string> | undefined;

export async function entrar(email: string, senha: string, codigo: string, origem: string) {
  const chaves = [`login:${email.toLowerCase()}:${origem}`, `login-ip:${origem}`];
  exigir(limitar(chaves[0], 8, 15 * 60e3) && limitar(chaves[1], 60, 15 * 60e3), "Muitas tentativas. Espere 15 minutos.");
  const u = await comoServidor((tx) =>
    tx.um("select id, senha_hash, ativo, totp_ativo, totp_segredo, totp_ultimo_passo from usuario where lower(email) = lower($1)", [email]),
  );
  hashFalso ??= gerarHash("senha-que-ninguem-usa");
  const ok = await conferirSenha(senha, u?.senha_hash ?? (await hashFalso));
  if (!u || !ok || !u.ativo) throw new ErroNegocio("E-mail ou senha não conferem.");
  if (u.totp_ativo) {
    if (!codigo) return { precisaCodigo: true as const };
    const passo = conferirTotp(u.totp_segredo, codigo, u.totp_ultimo_passo);
    exigir(passo, "Código de verificação incorreto ou já usado.");
    const usado = await comoServidor((tx) =>
      tx.um("update usuario set totp_ultimo_passo = $2 where id = $1 and totp_ultimo_passo < $2 returning id", [u.id, passo]),
    );
    exigir(usado, "Código de verificação já usado. Espere o próximo.");
  }
  liberar(chaves[0]);
  return { token: await abrirSessao(u.id) };
}

export async function lerSessao(token: string): Promise<Sessao | null> {
  const r = await comoServidor((tx) =>
    tx.um(
      `select u.id, u.empresa_id, u.nome, u.email, u.totp_ativo, e.nome as empresa_nome, e.configurada
       from sessao s join usuario u on u.id = s.usuario_id join empresa e on e.id = u.empresa_id
       where s.token_hash = $1 and s.expira_em > now() and u.ativo`,
      [hashToken(token)],
    ),
  );
  return r
    ? { usuarioId: r.id, empresaId: r.empresa_id, nome: r.nome, email: r.email, empresaNome: r.empresa_nome, empresaConfigurada: r.configurada, totpAtivo: r.totp_ativo }
    : null;
}

export const encerrarSessao = (token: string) =>
  comoServidor((tx) => tx.q("delete from sessao where token_hash = $1", [hashToken(token)]));

export async function pedirRecuperacao(email: string) {
  exigir(limitar(`rec:${email.toLowerCase()}`, 3, 60 * 60e3), "Muitos pedidos para este e-mail. Espere uma hora.");
  const token = novoToken();
  return comoServidor(async (tx) => {
    const u = await tx.um("select id, nome, email from usuario where lower(email) = lower($1) and ativo", [email]);
    if (!u) return null;
    await tx.q("delete from recuperacao_senha where usuario_id = $1 or expira_em < now()", [u.id]);
    await tx.q("insert into recuperacao_senha values ($1, $2, now() + interval '1 hour')", [hashToken(token), u.id]);
    return { token, nome: u.nome as string, email: u.email as string };
  });
}

export async function redefinirSenha(token: string, senha: string) {
  validarSenha(senha);
  const hash = await gerarHash(senha);
  await comoServidor(async (tx) => {
    const r = await tx.um("delete from recuperacao_senha where token_hash = $1 and expira_em > now() returning usuario_id", [hashToken(token)]);
    exigir(r, "Este link venceu ou já foi usado. Peça outro.");
    await tx.q("update usuario set senha_hash = $2 where id = $1", [r.usuario_id, hash]);
    // Trocar a senha derruba as sessões abertas.
    await tx.q("delete from sessao where usuario_id = $1", [r.usuario_id]);
  });
}

