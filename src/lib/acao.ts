import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Campos } from "./campos";
import { naEmpresa, type Tx } from "./db";
import { ErroNegocio, PrecisaConfirmar } from "./erros";
import type { Sessao } from "./servicos/conta";
import { sessaoAtual } from "./sessao";

export type Retorno = { ok?: string; erro?: string; confirmar?: string; ir?: string; id?: string; valores?: Record<string, string> };
export type Acao = (anterior: Retorno, fd: FormData) => Promise<Retorno>;

export function traduzirErro(e: unknown): Retorno {
  unstable_rethrow(e);
  if (e instanceof PrecisaConfirmar) return { confirmar: e.message };
  if (e instanceof ErroNegocio) return { erro: e.message };
  const { code, constraint, message } = (e ?? {}) as { code?: string; constraint?: string; message?: string };
  if (code === "23505") {
    if (constraint === "trabalho_em_andamento") return { erro: "Esta impressora já tem um trabalho em andamento." };
    if (constraint === "usuario_email") return { erro: "Já existe um usuário com este e-mail." };
    return { erro: "Este registro já existe." };
  }
  if (code === "23503") return { erro: "Este registro está em uso ou não existe mais. Recarregue a página." };
  console.error("[ação]", message ?? e);
  return { erro: "Algo deu errado ao salvar. Tente de novo." };
}

/** Toda gravação passa por aqui: sessão, transação e isolamento da empresa. */
export function acao(fn: (x: { tx: Tx; s: Sessao; c: Campos }) => Promise<Retorno | void>): Acao {
  return async (_anterior, fd) => {
    try {
      const s = await sessaoAtual();
      if (!s) return { erro: "Sua sessão terminou. Entre de novo.", ir: "/entrar" };
      const r = (await naEmpresa(s, (tx) => fn({ tx, s, c: new Campos(fd) }))) ?? { ok: "Salvo." };
      if (!r.erro && !r.confirmar) revalidatePath("/", "layout");
      return r;
    } catch (e) {
      return traduzirErro(e);
    }
  };
}
