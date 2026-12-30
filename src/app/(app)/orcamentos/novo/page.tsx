import { Titulo } from "@/componentes/ui";
import { hojeISO, somarDias } from "@/lib/formato";
import { custosDoDia } from "@/lib/servicos/orcamentos";
import { pagina } from "@/lib/sessao";
import { Editor } from "../editor";
import { FaltaBase } from "../falta-base";
export const metadata = { title: "Novo orçamento" };
export default async function Novo({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { ler } = await pagina();
  const { cliente } = await searchParams;
  const { dia, clientes } = await ler(async (tx) => ({ dia: await custosDoDia(tx), clientes: await tx.q<{ id: string; nome: string }>("select id, nome from cliente where arquivado_em is null order by nome") }));
  if (!dia.impressoras.length || !dia.materiais.length) return <FaltaBase impressora={!dia.impressoras.length} material={!dia.materiais.length} />;
  const e = dia.empresa;
  return <><Titulo>Novo orçamento</Titulo><Editor clientes={clientes} dia={dia} inicial={{ clienteId: clientes.some((c) => c.id === cliente) ? cliente! : "", validade: somarDias(hojeISO(), e.validade_dias), prazoDias: e.prazo_dias, margemPct: e.margem_padrao, precoManual: null, descontoPct: 0, extras: { modelagem: 0, pintura: 0, acabamento: 0, embalagem: 0, frete: 0 }, condicoes: e.texto_condicoes, observacoes: null, itens: [] }} /></>;
}
