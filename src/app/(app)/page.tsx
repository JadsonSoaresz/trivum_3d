import Link from "next/link";
import { AlertTriangle, Bell } from "lucide-react";
import { Status, Titulo, Trilho, Vazio } from "@/componentes/ui";
import { Atualizar, Camadas } from "@/componentes/vivo";
import { data, dataHora, dinheiro, hojeISO, pct, prazoTexto, somarMeses } from "@/lib/formato";
import { FLUXO_PEDIDO, STATUS_IMPRESSORA, STATUS_PEDIDO } from "@/lib/rotulos";
import { alertas } from "@/lib/servicos/alertas";
import { caixaMensal, resultado } from "@/lib/servicos/financeiro";
import { filaComPrevisao } from "@/lib/servicos/producao";
import { pagina } from "@/lib/sessao";

export const metadata = { title: "Painel" };

export default async function Painel() {
  const { ler } = await pagina();
  const inicio = `${hojeISO().slice(0, 7)}-01`, antes = somarMeses(inicio, -1);
  const d = await ler(async (tx) => ({
    avisos: await alertas(tx),
    // O mesmo número de dias do mês passado, para a comparação ser justa.
    mes: await resultado(tx, inicio, hojeISO()),
    anterior: await resultado(tx, antes, somarMeses(hojeISO(), -1)),
    caixa: (await caixaMensal(tx, 1))[0],
    pedidos: await tx.q(
      `select p.id, p.numero, p.status, p.prazo, p.prazo < hoje() as atrasado, c.nome, coalesce(sum(i.quantidade),0)::int as total, coalesce(sum(i.prontas),0)::int as prontas
       from pedido p join cliente c on c.id = p.cliente_id left join item_progresso i on i.pedido_id = p.id
       where p.status not in ('entregue','cancelado') group by p.id, c.nome order by (p.prazo < hoje()) desc, p.prazo, p.prioridade desc`),
    maquinas: await tx.q("select id, nome, status from impressora where arquivado_em is null and status <> 'desativada' order by nome"),
    fila: await filaComPrevisao(tx),
  }));
  const variacao = d.anterior.faturamento > 0 ? (d.mes.faturamento / d.anterior.faturamento - 1) * 100 : null;
  const trabalhando = d.maquinas.filter((m) => ["imprimindo", "pausada"].includes(m.status)), paradas = d.maquinas.filter((m) => !trabalhando.includes(m));
  const Numero = ({ href, nome, valor, nota, ruim }: { href: string; nome: string; valor: string; nota: string; ruim?: boolean }) => (
    <Link href={href} className="cartao block transition-colors hover:border-marca"><p className="text-sm text-suave">{nome}</p><p className={`mt-1 text-[26px] leading-tight font-semibold tracking-tight ${ruim ? "text-vermelho" : ""}`}>{valor}</p><p className="mt-1 text-[13px] text-suave">{nota}</p></Link>
  );
  return (
    <>
      <Atualizar />
      <Titulo sub={new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" })}>Painel</Titulo>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Numero href="/relatorios" nome="Faturamento do mês" valor={dinheiro(d.mes.faturamento)}
            nota={variacao === null ? `${d.mes.pedidos} pedido${d.mes.pedidos === 1 ? "" : "s"} aprovado${d.mes.pedidos === 1 ? "" : "s"}` : `${variacao >= 0 ? "▲" : "▼"} ${pct(Math.abs(variacao), 0)} sobre o mesmo período do mês passado (${dinheiro(d.anterior.faturamento)})`} />
          <Numero href="/relatorios" nome="Lucro do mês" valor={dinheiro(d.mes.lucro)} ruim={d.mes.lucro < 0} nota="faturamento menos custos, impostos e despesas" />
          <Numero href="/financeiro" nome="Caixa do mês" valor={dinheiro(d.caixa.entradas - d.caixa.saidas)} ruim={d.caixa.entradas < d.caixa.saidas} nota={`${dinheiro(d.caixa.entradas)} recebidos, ${dinheiro(d.caixa.saidas)} pagos`} />
          <Numero href="/pedidos" nome="Pedidos em andamento" valor={String(d.pedidos.length)} ruim={false} nota={d.pedidos.some((p) => p.atrasado) ? `${d.pedidos.filter((p) => p.atrasado).length} com prazo vencido` : "nenhum atrasado"} />
        </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          {d.maquinas.length > 0 && (
            <section className="cartao">
              <h2 className="mb-3">Impressoras</h2>
              {trabalhando.length > 0 && <ul className="grid gap-3 md:grid-cols-2">{trabalhando.map((m) => {
                const t = d.fila.find((x) => x.impressora_id === m.id && x.status !== "fila");
                return <li key={m.id}><Link href="/producao" className="flex gap-4 rounded-lg border border-linha p-3 hover:border-marca">
                  {t && <Camadas decorrido={t.decorrido_min} total={t.tempo_previsto_min} cor={t.cor_hex} parado={t.status === "pausado"} />}
                  <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><b className="truncate font-semibold">{m.nome}</b>{m.status === "pausada" && <Status de={STATUS_IMPRESSORA} valor={m.status} />}</span>
                    {t && <><span className="block truncate">{t.item}</span><span className="block text-sm text-suave">{m.status === "pausada" ? "parada até alguém retomar" : t.fim && `termina ${dataHora(t.fim)}`}</span></>}</span>
                </Link></li>;
              })}</ul>}
              {paradas.length > 0 && <div className={trabalhando.length ? "mt-4" : ""}><p className="mb-2 text-sm text-suave">Paradas</p><ul className="flex flex-wrap gap-2">{paradas.map((m) => {
                const n = d.fila.filter((x) => x.impressora_id === m.id).length;
                return <li key={m.id}><Link href={`/impressoras/${m.id}`} className="flex items-center gap-2 rounded-md border border-linha px-3 py-2 hover:border-marca">{m.nome}<Status de={STATUS_IMPRESSORA} valor={m.status} />{n > 0 && <span className="text-sm text-suave">{n} na fila</span>}</Link></li>;
              })}</ul></div>}
            </section>
          )}
          <section className="cartao">
            <h2 className="mb-2">Pedidos em andamento</h2>
            {!d.pedidos.length ? <Vazio acao={<Link className="botao" href="/orcamentos/novo">Fazer um orçamento</Link>}>Nenhum pedido em andamento.</Vazio> : <>
              <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-suave">{FLUXO_PEDIDO.map((f) => [f, d.pedidos.filter((p) => p.status === f).length] as const).filter(([, n]) => n).map(([f, n]) => <Link key={f} href={`/pedidos?modo=lista&status=${f}`} className="hover:text-tinta"><b className="text-tinta">{n}</b> {STATUS_PEDIDO[f].nome.toLowerCase()}</Link>)}</p>
              <table className="tabela"><thead><tr><th>Pedido</th><th>Status</th><th>Peças</th><th>Prazo</th></tr></thead><tbody>
                {d.pedidos.slice(0, 12).map((p) => <tr key={p.id}><td data-l="Pedido"><Link className="link" href={`/pedidos/${p.id}`}>{p.numero}, {p.nome}</Link></td><td data-l="Status"><Status de={STATUS_PEDIDO} valor={p.status} /></td>
                  <td data-l="Peças"><span className="flex w-36 items-center gap-2"><Trilho valor={p.prontas} total={p.total} rotulo="Peças prontas" /><span className="num text-sm whitespace-nowrap">{p.prontas}/{p.total}</span></span></td>
                  <td data-l="Prazo"><span className={p.atrasado ? "font-medium text-vermelho" : ""}>{data(p.prazo)}<span className="text-sm">, {prazoTexto(p.prazo)}</span></span></td></tr>)}
              </tbody></table>
              {d.pedidos.length > 12 && <Link href="/pedidos?modo=lista" className="link mt-2 inline-block">Ver os {d.pedidos.length} pedidos</Link>}
            </>}
          </section>
        </div>
        <section className="cartao order-first xl:order-none">
          <h2 className="mb-2">Precisa de atenção</h2>
          {!d.avisos.length ? <p className="text-suave">Nada pendente agora.</p> : <ul className="-mx-2">{d.avisos.slice(0, 15).map((a, i) => (
            <li key={i}><Link href={a.href} className="flex gap-3 rounded-md px-2 py-2 hover:bg-fundo">{a.grave ? <AlertTriangle size={18} className="mt-0.5 shrink-0 text-vermelho" aria-label="Urgente" /> : <Bell size={18} className="mt-0.5 shrink-0 text-ambar" aria-label="Aviso" />}<span className="min-w-0"><span className="block font-medium break-words">{a.texto}</span><span className="block text-sm text-suave">{a.detalhe}</span></span></Link></li>))}</ul>}
          {d.avisos.length > 15 && <p className="mt-2 text-sm text-suave">E mais {d.avisos.length - 15}.</p>}
        </section>
      </div>
    </>
  );
}
