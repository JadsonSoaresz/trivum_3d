import { ehId } from "@/lib/campos";
import { naEmpresa } from "@/lib/db";
import { pdfOrcamento } from "@/lib/pdf";
import { sessaoAtual } from "@/lib/sessao";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await sessaoAtual();
  if (!s) return new Response("Sem acesso.", { status: 403 });
  const r = ehId(id) ? await naEmpresa(s, (tx) => pdfOrcamento(tx, id)) : null;
  if (!r) return new Response("Orçamento não encontrado.", { status: 404 });
  return new Response(new Uint8Array(r.pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="orcamento-${r.numero}.pdf"`, "Cache-Control": "no-store" } });
}
