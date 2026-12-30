import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { naEmpresa, type Tx } from "./db";
import { DIAS_SESSAO, lerSessao, type Sessao } from "./servicos/conta";

export const COOKIE = "trivum_sessao";

export const sessaoAtual = cache(async (): Promise<Sessao | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? lerSessao(token) : null;
});

export async function guardarSessao(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DIAS_SESSAO * 86400,
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}

/** Porta de entrada de toda página: confere a sessão no servidor (RNF-06). Todos os usuários de uma empresa têm o mesmo acesso. */
export async function pagina() {
  const s = await sessaoAtual();
  if (!s) redirect("/entrar");
  return {
    s,
    ler: <T>(fn: (tx: Tx) => Promise<T>) => naEmpresa(s, fn),
  };
}
