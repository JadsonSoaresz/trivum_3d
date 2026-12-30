import Link from "next/link";
import { ClienteForm } from "@/componentes/cliente-form";
import { Modal } from "@/componentes/formulario";
import { Filtros, Titulo, Vazio } from "@/componentes/ui";
import { data, digitos, dinheiro, telefone } from "@/lib/formato";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Clientes" };
export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string }> }) {
  const { ler } = await pagina();
  const { q = "", ver } = await searchParams;
  const cs = await ler((tx) => tx.q(
    `select c.id, c.nome, c.telefone, count(p.id)::int as pedidos, coalesce(sum(p.total_centavos),0) as gasto, max(p.aprovado_em) as ultima
     from cliente c left join pedido p on p.cliente_id = c.id and p.status <> 'cancelado'
     where (c.arquivado_em is not null) = $1 and ($2 = '' or c.nome ilike '%' || $2 || '%' or c.email ilike '%' || $2 || '%' or ($3 <> '' and (c.telefone like '%' || $3 || '%' or c.documento like '%' || $3 || '%')))
     group by c.id order by c.nome limit 300`, [ver === "arquivados", q.trim().replace(/[%_\\]/g, "\\$&"), digitos(q)]));
  return (
    <>
      <Titulo acoes={<><a className="botao-claro" href="/api/exportar/clientes">Baixar CSV</a><Modal botao="Novo cliente" classeBotao="botao" titulo="Novo cliente"><p className="mb-4 text-suave">Só o nome é obrigatório. O resto pode ficar para depois.</p><ClienteForm /></Modal></>}>Clientes</Titulo>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><form className="w-full sm:w-80"><input className="campo" name="q" type="search" defaultValue={q} placeholder="Buscar por nome, telefone ou documento" aria-label="Buscar cliente" /></form><Filtros base="/clientes" param="ver" atual={ver} opcoes={[["", "Ativos"], ["arquivados", "Arquivados"]]} /></div>
      {!cs.length ? <Vazio>{q ? "Nenhum cliente com essa busca." : ver ? "Nenhum cliente arquivado." : "Cadastre o primeiro cliente para fazer um orçamento."}</Vazio> :
        <div className="cartao py-2!"><table className="tabela"><thead><tr><th>Nome</th><th>Telefone</th><th className="d">Pedidos</th><th className="d">Total gasto</th><th>Última compra</th></tr></thead><tbody>
          {cs.map((c) => <tr key={c.id}><td data-l="Nome"><Link className="link" href={`/clientes/${c.id}`}>{c.nome}</Link></td><td data-l="Telefone">{telefone(c.telefone)}</td><td className="d" data-l="Pedidos">{c.pedidos}</td><td className="d" data-l="Total gasto">{dinheiro(c.gasto)}</td><td data-l="Última compra">{data(c.ultima)}</td></tr>)}
        </tbody></table></div>}
    </>
  );
}
