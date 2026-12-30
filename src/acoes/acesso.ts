"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Retorno } from "@/lib/acao";
import { traduzirErro } from "@/lib/acao";
import { Campos } from "@/lib/campos";
import { enderecoPublico, enviarEmail } from "@/lib/email";
import { exigir } from "@/lib/erros";
import { limitar } from "@/lib/seguranca";
import { abrirSessao, cadastrarEmpresa, encerrarSessao, entrar, pedirRecuperacao, redefinirSenha } from "@/lib/servicos/conta";
import { COOKIE, guardarSessao } from "@/lib/sessao";

const origem = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";

export async function acaoEntrar(_: Retorno, fd: FormData): Promise<Retorno> {
  try {
    const c = new Campos(fd);
    const email = c.texto("email", "e-mail");
    const r = await entrar(email, String(fd.get("senha") ?? ""), c.texto("codigo"), await origem());
    if ("precisaCodigo" in r) return { valores: { codigo: "1" } };
    await guardarSessao(r.token!);
  } catch (e) { return traduzirErro(e); }
  redirect("/");
}

export async function acaoCadastrar(_: Retorno, fd: FormData): Promise<Retorno> {
  try {
    const c = new Campos(fd);
    exigir(limitar(`cad:${await origem()}`, 10, 60 * 60e3), "Muitos cadastros seguidos. Espere uma hora.");
    exigir(c.marcado("privacidade"), "Confirme que leu como os dados são usados.");
    const r = await cadastrarEmpresa({ empresa: c.texto("empresa", "nome da empresa", 120), nome: c.texto("nome", "seu nome", 120), email: c.texto("email", "e-mail", 200), senha: String(fd.get("senha") ?? "") });
    await guardarSessao(await abrirSessao(r.usuarioId));
  } catch (e) { return traduzirErro(e); }
  redirect("/primeiro-acesso");
}

export async function acaoRecuperar(_: Retorno, fd: FormData): Promise<Retorno> {
  try {
    const r = await pedirRecuperacao(new Campos(fd).texto("email", "e-mail"));
    if (r) {
      await enviarEmail(r.email, "Trivum 3D: criar nova senha",
        `Olá, ${r.nome}.\n\nPara criar uma nova senha, abra o link abaixo em até 1 hora:\n${enderecoPublico()}/redefinir/${r.token}\n\nSe você não pediu, ignore este e-mail.`);
    }
    return { valores: { enviado: "1" } };
  } catch (e) { return traduzirErro(e); }
}

export async function acaoRedefinir(_: Retorno, fd: FormData): Promise<Retorno> {
  try {
    await redefinirSenha(String(fd.get("token")), String(fd.get("senha") ?? ""));
    return { ok: "Senha trocada. Entre com a nova.", ir: "/entrar" };
  } catch (e) { return traduzirErro(e); }
}

export async function acaoSair() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await encerrarSessao(t);
  jar.delete(COOKIE);
  redirect("/entrar");
}
