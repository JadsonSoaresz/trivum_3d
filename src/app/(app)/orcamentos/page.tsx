import Link from "next/link";
import { Plus } from "lucide-react";
import { Filtros, Status, Titulo, Vazio } from "@/componentes/ui";
import { data, dinheiro, pct } from "@/lib/formato";
import { STATUS_ORCAMENTO } from "@/lib/rotulos";
import { vencerAntigos } from "@/lib/servicos/orcamentos";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Orçamentos" };
export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { ler } = await pagina();
  const { status } = await searchParams;
  const os = await ler(async (tx) => { await vencerAntigos(tx); return tx.q("select o.*, c.nome from orcamento o join cliente c on c.id = o.cliente_id where $1::text is null or o.status = $1 order by o.numero desc limit 300", [status && Object.hasOwn(STATUS_ORCAMENTO, status) ? status : null]); });
  return (
    <>
      <Titulo acoes={<><a className="botao-claro" href="/api/exportar/orcamentos">Baixar CSV</a><Link className="botao" href="/orcamentos/novo"><Plus size={18} />Novo orçamento</Link></>}>Orçamentos</Titulo>
      <div className="mb-4"><Filtros base="/orcamentos" atual={status} opcoes={[["", "Todos"], ...Object.entries(STATUS_ORCAMENTO).map(([k, v]) => [k, v.nome] as [string, string])]} /></div>
      {!os.length ? <Vazio acao={<Link className="botao" href="/orcamentos/novo">Fazer um orçamento</Link>}>{status ? "Nenhum orçamento com este status." : "Nenhum orçamento ainda. O sistema soma filamento, energia, máquina e mão de obra e mostra o lucro antes de você enviar."}</Vazio> :
        <div className="cartao py-2!"><table className="tabela"><thead><tr><th>Orçamento</th><th>Status</th><th>Validade</th><th className="d">Margem</th><th className="d">Total</th></tr></thead><tbody>{os.map((o) => (
          <tr key={o.id}><td data-l="Orçamento"><Link className="link" href={`/orcamentos/${o.id}`}>{o.numero}, {o.nome}</Link></td><td data-l="Status"><Status de={STATUS_ORCAMENTO} valor={o.status} /></td><td data-l="Validade">{data(o.validade)}</td><td data-l="Margem" className="d">{pct(o.margem_real_pct)}</td><td data-l="Total" className="d">{dinheiro(o.preco_final_centavos)}</td></tr>))}</tbody></table></div>}
    </>
  );
}
