import { Titulo } from "@/componentes/ui";
import { custosDoDia } from "@/lib/servicos/orcamentos";
import { pagina } from "@/lib/sessao";
import { VendaRapida } from "./form";
export const metadata = { title: "Venda rápida" };
export default async function Novo() {
  const { s, ler } = await pagina();
  const d = await ler(async (tx) => ({ dia: await custosDoDia(tx), clientes: await tx.q("select id, nome from cliente where arquivado_em is null order by nome"), equipe: await tx.q("select id, nome from usuario where ativo order by nome") }));
  const par = (l: any[]) => l.map((x) => [x.id, x.nome] as [string, string]);
  return <><Titulo sub="Pedido sem orçamento, para preço já combinado.">Venda rápida</Titulo><VendaRapida eu={s.usuarioId} clientes={par(d.clientes)} equipe={par(d.equipe)} impressoras={par(d.dia.impressoras)} materiais={d.dia.materiais.filter((m) => m.preco_kg_centavos != null).map((m) => [m.id, `${m.tipo} ${m.cor} ${m.marca}`])} prazoDias={d.dia.empresa.prazo_dias} /></>;
}
