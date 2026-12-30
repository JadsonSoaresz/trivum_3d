import fs from "node:fs";
import { Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { caminho, linkAssinado } from "@/lib/arquivos";
import { ehId } from "@/lib/campos";
import { comoServidor, naEmpresa } from "@/lib/db";
import { assinaturaConfere } from "@/lib/seguranca";
import { sessaoAtual } from "@/lib/sessao";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nao = (t: string, status: number) => new Response(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!ehId(id)) return nao("Arquivo não encontrado.", 404);
  const exp = req.nextUrl.searchParams.get("exp"), sig = req.nextUrl.searchParams.get("sig");

  if (!exp || !sig) {
    // Quem tem sessão e enxerga o arquivo ganha um link que expira.
    const s = await sessaoAtual();
    if (!s) return nao("Entre no sistema para abrir este arquivo.", 401);
    const a = await naEmpresa(s, (tx) => tx.um("select 1 from arquivo where id = $1", [id]));
    if (!a) return nao("Arquivo não encontrado.", 404);
    return new Response(null, { status: 307, headers: { Location: linkAssinado(id), "Cache-Control": "no-store" } });
  }
  if (!assinaturaConfere(`${id}.${exp}`, sig)) return nao("Link inválido.", 403);
  if (Number(exp) * 1000 < Date.now()) return nao("Este link expirou. Volte ao sistema e abra o arquivo de novo.", 410);
  const a = await comoServidor((tx) => tx.um("select empresa_id, nome, tipo, tamanho from arquivo where id = $1", [id]));
  if (!a || !fs.existsSync(caminho(a.empresa_id, id))) return nao("Arquivo não encontrado.", 404);
  const modo = a.tipo.startsWith("image/") ? "inline" : "attachment";
  return new Response(Readable.toWeb(fs.createReadStream(caminho(a.empresa_id, id))) as ReadableStream, {
    headers: {
      "Content-Type": a.tipo, "Content-Length": String(a.tamanho), "Cache-Control": "private, max-age=300",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": `${modo}; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
    },
  });
}
