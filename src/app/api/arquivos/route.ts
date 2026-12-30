import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { apagar, gravar, tipoDe } from "@/lib/arquivos";
import { ehId } from "@/lib/campos";
import { naEmpresa } from "@/lib/db";
import { ErroNegocio, exigir } from "@/lib/erros";
import { sessaoAtual } from "@/lib/sessao";

export async function POST(req: NextRequest) {
  const s = await sessaoAtual();
  if (!s) return Response.json({ erro: "Entre de novo para enviar arquivos." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const finalidade = p.get("finalidade") ?? "", nome = (p.get("nome") ?? "").replace(/[\\/\r\n"]/g, "_").slice(0, 200), pedido = p.get("pedido") || null;
  const id = randomUUID();
  let gravado = false;
  try {
    exigir(["pedido", "foto", "logo"].includes(finalidade) && nome && req.body, "Envio inválido.");
    if (finalidade === "pedido") {
      exigir(pedido && ehId(pedido), "Pedido inválido.");
      exigir(await naEmpresa(s, (tx) => tx.um("select 1 from pedido where id = $1", [pedido])), "Pedido não encontrado.");
    }
    const imagem = finalidade !== "pedido";
    const tipo = tipoDe(nome, imagem);
    const tamanho = await gravar(s.empresaId, id, req.body, tipo, imagem ? 10 * 1024 * 1024 : undefined);
    gravado = true;
    await naEmpresa(s, async (tx) => {
      const v = await tx.um("select coalesce(max(versao),0)::int + 1 as v from arquivo where pedido_id = $1 and nome = $2", [pedido, nome]);
      await tx.q("insert into arquivo (id, finalidade, pedido_id, nome, tipo, tamanho, versao) values ($1,$2,$3,$4,$5,$6,$7)", [id, finalidade, finalidade === "pedido" ? pedido : null, nome, tipo, tamanho, v!.v]);
      if (finalidade === "logo") await tx.q("update empresa set logo_arquivo_id = $1", [id]);
    });
    revalidatePath("/", "layout");
    return Response.json({ id, nome });
  } catch (e) {
    if (gravado) apagar(s.empresaId, id);
    if (!(e instanceof ErroNegocio)) console.error("[envio]", e);
    return Response.json({ erro: e instanceof ErroNegocio ? e.message : "O envio falhou. Tente de novo." }, { status: 400 });
  }
}
