import { notFound, redirect } from "next/navigation";
import { Titulo } from "@/componentes/ui";
import { ehId } from "@/lib/campos";
import { carregarEntrada, custosDoDia } from "@/lib/servicos/orcamentos";
import { pagina } from "@/lib/sessao";
import { Editor } from "../../editor";
export const metadata = { title: "Editar orçamento" };
export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { ler } = await pagina();
  const { id } = await params;
  if (!ehId(id)) notFound();
  const d = await ler(async (tx) => ({ o: await tx.um("select numero, status from orcamento where id = $1", [id]), entrada: await carregarEntrada(tx, id), dia: await custosDoDia(tx),
    clientes: await tx.q<{ id: string; nome: string }>("select id, nome from cliente where arquivado_em is null order by nome") }));
  if (!d.o || !d.entrada) notFound();
  if (d.o.status !== "rascunho") redirect(`/orcamentos/${id}`);
  return <><Titulo sub="Os valores já usam os custos de hoje.">Orçamento {d.o.numero}</Titulo><Editor id={id} inicial={d.entrada} clientes={d.clientes} dia={d.dia} /></>;
}
