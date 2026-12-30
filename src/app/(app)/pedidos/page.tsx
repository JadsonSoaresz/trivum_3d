import Link from "next/link";
import { Plus } from "lucide-react";
import { Filtros, Selo, Status, Titulo, Trilho, Vazio } from "@/componentes/ui";
import { data, dinheiro, prazoTexto } from "@/lib/formato";
import { PRIORIDADES, STATUS_PEDIDO } from "@/lib/rotulos";
import { pagina } from "@/lib/sessao";
import { Quadro } from "./quadro";
export const metadata = { title: "Pedidos" };
export default async function Pedidos({ searchParams }: { searchParams: Promise<{ modo?: string; status?: string }> }) {
  const { ler } = await pagina();
  const { modo, status } = await searchParams;
  const lista = modo === "lista", st = status && Object.hasOwn(STATUS_PEDIDO, status) ? status : null;
  const ps = await ler((tx) => tx.q<any>(
    `select p.id, p.numero, p.status, p.prazo, p.prioridade, p.total_centavos, (p.prazo < hoje() and p.status not in ('entregue','cancelado')) as atrasado, c.nome, split_part(u.nome,' ',1) as responsavel,
       coalesce(sum(i.quantidade),0)::int as total, coalesce(sum(i.prontas),0)::int as prontas
     from pedido p join cliente c on c.id = p.cliente_id left join usuario u on u.id = p.responsavel_id left join item_progresso i on i.pedido_id = p.id
     where ${lista ? "($1::text is null or p.status = $1)" : "$1::text is null and p.status not in ('entregue','cancelado')"} group by p.id, c.nome, u.nome
     order by ${lista ? "p.numero desc" : "p.prioridade desc, p.prazo"} limit 300`, [lista ? st : null]));
  return (
    <>
      <Titulo acoes={<><a className="botao-claro" href="/api/exportar/pedidos">Baixar CSV</a><Link className="botao" href="/pedidos/novo"><Plus size={18} />Venda rápida</Link></>}>Pedidos</Titulo>
      <div className="mb-4 flex flex-wrap justify-between gap-3"><Filtros base="/pedidos" param="modo" atual={modo} opcoes={[["", "Quadro"], ["lista", "Lista"]]} />
        {lista && <nav className="flex flex-wrap gap-x-3 gap-y-1 text-sm" aria-label="Status">{[["", "Todos"], ...Object.entries(STATUS_PEDIDO).map(([k, v]) => [k, v.nome])].map(([k, n]) => <Link key={k} aria-current={(st ?? "") === k ? "page" : undefined} className="py-1.5 text-suave hover:text-tinta aria-[current]:font-semibold aria-[current]:text-tinta" href={`/pedidos?modo=lista${k ? `&status=${k}` : ""}`}>{n}</Link>)}</nav>}</div>
      {!ps.length ? <Vazio>{lista && st ? "Nenhum pedido com este status." : "Nenhum pedido em andamento. Aprove um orçamento ou registre uma venda rápida."}</Vazio> : !lista ? <Quadro pedidos={ps} /> :
        <div className="cartao py-2!"><table className="tabela"><thead><tr><th>Pedido</th><th>Status</th><th>Peças</th><th>Prazo</th><th>Prioridade</th><th className="d">Total</th></tr></thead><tbody>{ps.map((p) => (
          <tr key={p.id}><td data-l="Pedido"><Link className="link" href={`/pedidos/${p.id}`}>{p.numero}, {p.nome}</Link></td><td data-l="Status"><Status de={STATUS_PEDIDO} valor={p.status} /></td><td data-l="Peças"><span className="flex w-32 items-center gap-2"><Trilho valor={p.prontas} total={p.total} rotulo="Peças prontas" /><span className="num text-sm">{p.prontas}/{p.total}</span></span></td>
            <td data-l="Prazo" className={p.atrasado ? "text-vermelho" : ""}>{data(p.prazo)}{p.atrasado && `, ${prazoTexto(p.prazo)}`}</td><td data-l="Prioridade">{p.prioridade > 1 ? <Selo tom={p.prioridade === 3 ? "vermelho" : "ambar"}>{PRIORIDADES[p.prioridade]}</Selo> : PRIORIDADES[p.prioridade]}</td><td data-l="Total" className="d">{dinheiro(p.total_centavos)}</td></tr>))}</tbody></table></div>}
    </>
  );
}
