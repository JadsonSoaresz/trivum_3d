import { ehId } from "@/lib/campos";
import { naEmpresa } from "@/lib/db";
import { registrarAcesso } from "@/lib/servicos/clientes";
import { sessaoAtual } from "@/lib/sessao";

/** LGPD: entrega ao titular uma cópia dos dados dele. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await sessaoAtual();
  if (!s || !ehId(id)) return new Response("Sem acesso.", { status: 403 });
  const r = await naEmpresa(s, async (tx) => {
    const cliente = await tx.um("select tipo, nome, documento, telefone, email, observacoes, preferencias, criado_em from cliente where id = $1", [id]);
    if (!cliente) return null;
    await registrarAcesso(tx, id, "exportou");
    return {
      cliente,
      enderecos: await tx.q("select apelido, cep, logradouro, numero, complemento, bairro, cidade, uf from cliente_endereco where cliente_id = $1", [id]),
      orcamentos: await tx.q("select numero, status, criado_em, preco_final_centavos as total_centavos from orcamento where cliente_id = $1 order by numero", [id]),
      pedidos: await tx.q("select numero, status, aprovado_em, entregue_em, total_centavos from pedido where cliente_id = $1 order by numero", [id]),
    };
  });
  if (!r) return new Response("Cliente não encontrado.", { status: 404 });
  return new Response(JSON.stringify(r, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="dados-do-cliente.json"', "Cache-Control": "no-store" } });
}
