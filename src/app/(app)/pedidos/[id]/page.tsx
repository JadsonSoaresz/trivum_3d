import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { acaoCancelarPedido, acaoConferir, acaoEditarPedido, acaoEntregar, acaoExcluirArquivo, acaoRedividir, acaoStatusPedido } from "@/acoes/pedidos";
import { Envio } from "@/componentes/envio";
import { Formulario, Modal } from "@/componentes/formulario";
import { AcoesCobranca, SituacaoCobranca } from "@/componentes/recebimento";
import { Campo, Cor, Dados, Grade, Selecao, Status, Texto, Titulo, Trilho } from "@/componentes/ui";
import { ehId } from "@/lib/campos";
import { data, dataHora, dinheiro, duracao, gramas, prazoTexto } from "@/lib/formato";
import { ENTREGAS, FLUXO_PEDIDO, MOTIVOS_FALHA, PRIORIDADES, STATUS_PEDIDO, STATUS_TRABALHO } from "@/lib/rotulos";
import { materiaisFaltando } from "@/lib/servicos/orcamentos";
import { filaComPrevisao, previsaoPedido } from "@/lib/servicos/producao";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Pedido" };
const CAMPOS: Record<string, string> = { status: "Status", prazo: "Prazo", prioridade: "Prioridade", responsavel_id: "Responsável", total_centavos: "Total", entrega_tipo: "Entrega", entrega_rastreio: "Rastreio" };

export default async function Pedido({ params }: { params: Promise<{ id: string }> }) {
  const { s, ler } = await pagina();
  const { id } = await params;
  if (!ehId(id)) notFound();
  const d = await ler(async (tx) => {
    const p = await tx.um(`select p.id, p.numero, p.cliente_id, p.orcamento_id, p.status, p.prazo, p.prioridade, p.responsavel_id, p.observacoes, p.entrega_tipo, p.entrega_rastreio, p.aprovado_em, p.entregue_em, p.motivo_cancelamento,
      p.total_centavos, p.custo_orcado_centavos, c.nome, u.nome as responsavel, o.numero as orcamento_numero from pedido p join cliente c on c.id = p.cliente_id left join usuario u on u.id = p.responsavel_id left join orcamento o on o.id = p.orcamento_id where p.id = $1`, [id]);
    if (!p) return null;
    const fila = await filaComPrevisao(tx);
    return { p, fila, previsao: previsaoPedido(fila, id), faltando: await materiaisFaltando(tx, id),
      itens: await tx.q("select i.id, i.descricao, i.quantidade, i.prontas, i.conferidas, i.reprovadas, i.na_fila, i.precisa_imprimir, i.pecas_por_mesa, i.tempo_peca_min, i.peso_peca_g, m.tipo, m.cor, m.cor_hex from item_progresso i left join material m on m.id = i.material_id where i.pedido_id = $1 order by i.ordem", [id]),
      trabalhos: await tx.q("select t.id, t.status, t.pecas, t.pecas_boas, t.tempo_previsto_min, t.peso_previsto_g, t.tempo_real_min, t.peso_real_g, t.motivo_falha, t.concluido_em, m.nome as impressora, i.descricao from trabalho t join pedido_item i on i.id = t.pedido_item_id left join impressora m on m.id = t.impressora_id where i.pedido_id = $1 order by (t.status = 'fila'), t.concluido_em nulls first, t.ordem", [id]),
      arquivos: await tx.q("select a.id, a.nome, a.tipo, a.tamanho, a.versao, a.criado_em from arquivo a where a.pedido_id = $1 order by a.nome, a.versao desc", [id]),
      equipe: await tx.q("select id, nome from usuario where ativo order by nome"),
      pagamentos: await tx.q("select g.*, p.numero, c.nome, c.telefone from pagamento g join pedido p on p.id = g.pedido_id join cliente c on c.id = p.cliente_id where g.pedido_id = $1 order by g.vencimento, g.criado_em", [id]),
      res: await tx.um("select * from pedido_resultado where id = $1", [id]),
      historico: await tx.q(`select a.campo, a.valor_anterior, a.valor_novo, a.criado_em, u.nome, u1.nome as antes, u2.nome as depois from auditoria a left join usuario u on u.id = a.usuario_id
        left join usuario u1 on a.campo = 'responsavel_id' and u1.id::text = a.valor_anterior left join usuario u2 on a.campo = 'responsavel_id' and u2.id::text = a.valor_novo
        where a.registro_id = $1 order by a.id desc limit 100`, [id]) };
  });
  if (!d) notFound();
  const { p } = d;
  const aberto = !["entregue", "cancelado"].includes(p.status), etapa = FLUXO_PEDIDO.indexOf(p.status);
  const proximo = aberto && etapa < 4 ? FLUXO_PEDIDO[etapa + 1] : null;
  const recebido = d.pagamentos.filter((g) => g.recebido_em).reduce((t, g) => t + g.valor_centavos, 0), devido = d.pagamentos.filter((g) => !g.recebido_em && !g.cancelado).reduce((t, g) => t + g.valor_centavos, 0);
  const mostrar = (campo: string, v: string | null, nome: string | null) => v == null ? "vazio" : campo === "status" ? STATUS_PEDIDO[v]?.nome : campo === "prazo" ? data(v) : campo === "prioridade" ? PRIORIDADES[Number(v)] : campo === "total_centavos" ? dinheiro(Number(v)) : campo === "responsavel_id" ? nome ?? "removido" : campo === "entrega_tipo" ? ENTREGAS[v] : v;
  return (
    <>
      <Titulo sub={<span className="flex flex-wrap items-center gap-2"><Status de={STATUS_PEDIDO} valor={p.status} /><Link className="link" href={`/clientes/${p.cliente_id}`}>{p.nome}</Link></span>} acoes={<>
        {aberto && <Modal botao="Editar" titulo={`Editar pedido ${p.numero}`}><Formulario acao={acaoEditarPedido} ocultos={{ id }} botao="Salvar"><Grade><Campo rotulo="Entregar até" name="prazo" type="date" required defaultValue={p.prazo} /><Selecao rotulo="Prioridade" name="prioridade" defaultValue={String(p.prioridade)} opcoes={PRIORIDADES.map((n, i) => [String(i), n])} /><Selecao classe="sm:col-span-2" rotulo="Responsável" name="responsavel" defaultValue={p.responsavel_id ?? ""} vazio="Ninguém" opcoes={d.equipe.map((u) => [u.id, u.nome])} /><Texto classe="sm:col-span-2" rotulo="Observações" name="observacoes" defaultValue={p.observacoes} /></Grade></Formulario></Modal>}
        {aberto && <Modal botao="Cancelar pedido" classeBotao="botao-perigo" titulo={`Cancelar pedido ${p.numero}?`}><p className="mb-4">O filamento reservado é liberado e as cobranças em aberto são canceladas. O material já usado continua como custo.</p><Formulario acao={acaoCancelarPedido} ocultos={{ id }} botao="Cancelar pedido" classeBotao="botao-perigo"><Campo rotulo="Motivo" name="motivo" required /></Formulario></Modal>}
        {proximo && <Formulario acao={acaoStatusPedido} ocultos={{ id, status: proximo }} botao={`Mover para ${STATUS_PEDIDO[proximo].nome.toLowerCase().replace("em ", "")}`} />}
        {p.status === "pronto" && <Modal botao="Entregar" classeBotao="botao" titulo="Registrar entrega"><Formulario acao={acaoEntregar} ocultos={{ id }} botao="Registrar entrega"><Grade><Selecao rotulo="Como foi entregue" name="tipo" opcoes={Object.entries(ENTREGAS)} /><Campo rotulo="Código de rastreio" name="rastreio" /></Grade></Formulario></Modal>}</>}>Pedido {p.numero}</Titulo>
      {p.status !== "cancelado" && <ol className="mb-5 grid grid-cols-6 gap-1" aria-label="Andamento">{FLUXO_PEDIDO.map((f, i) => <li key={f} aria-current={i === etapa ? "step" : undefined} className={`border-t-4 pt-1.5 text-[13px] ${i <= etapa ? "border-marca" : "border-linha text-suave"} ${i === etapa ? "font-semibold" : "max-sm:text-transparent"}`}><span className="block truncate max-sm:whitespace-nowrap max-sm:overflow-visible">{STATUS_PEDIDO[f].nome}</span></li>)}</ol>}
      {p.motivo_cancelamento && <p className="mb-4 rounded-md bg-vermelho-claro px-4 py-2.5">Cancelado: {p.motivo_cancelamento}</p>}
      {aberto && d.faltando.length > 0 && <p role="alert" className="mb-4 rounded-md bg-ambar-claro px-4 py-2.5">Falta comprar filamento: {d.faltando.map((f) => `${gramas(f.falta)} de ${f.nome}`).join("; ")}.</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <section className="cartao"><h2 className="mb-3">Itens</h2><ul className="divide-y divide-linha">{d.itens.map((i) => { const esperando = i.prontas - i.conferidas; return (
            <li key={i.id} className="py-3 first:pt-0 last:pb-0"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{i.descricao}</p>{i.precisa_imprimir ? <p className="text-sm text-suave"><Cor hex={i.cor_hex} tamanho={15} /> {i.tipo} {i.cor}, {gramas(i.peso_peca_g)} e {duracao(i.tempo_peca_min)} por peça</p> : <p className="text-sm text-suave">Sem impressão</p>}</div>
              <div className="flex flex-wrap gap-1.5">{aberto && i.na_fila > 0 && <Modal botao="Dividir em mesas" classeBotao="botao-texto" titulo="Dividir em mesas"><p className="mb-4 text-suave">Refaz só os trabalhos que ainda estão na fila.</p><Formulario acao={acaoRedividir} ocultos={{ item: i.id }} botao="Dividir de novo"><Campo rotulo="Peças por mesa" name="porMesa" type="number" min={1} required defaultValue={i.pecas_por_mesa} /></Formulario></Modal>}
                {aberto && esperando > 0 && <Modal botao={`Conferir ${esperando}`} classeBotao="botao-claro min-h-9! py-1!" titulo={`Conferir: ${i.descricao}`}><p className="mb-4 text-suave">{esperando} peça(s) esperando conferência. As reprovadas voltam para a fila.</p><Formulario acao={acaoConferir} ocultos={{ item: i.id }} botao="Registrar conferência"><Grade><Campo rotulo="Aprovadas" name="boas" type="number" min={0} max={esperando} defaultValue={esperando} /><Campo rotulo="Reprovadas" name="ruins" type="number" min={0} max={esperando} defaultValue={0} disabled={!i.precisa_imprimir} /></Grade></Formulario></Modal>}</div></div>
              <div className="mt-2 max-w-md"><Trilho valor={i.prontas} total={i.quantidade} rotulo={`Peças prontas de ${i.descricao}`} /><p className="mt-1 text-sm text-suave"><b className="text-tinta">{i.prontas} de {i.quantidade}</b> prontas, {i.conferidas} conferidas{i.reprovadas > 0 && `, ${i.reprovadas} reprovadas`}</p></div></li>); })}</ul></section>
          {d.trabalhos.length > 0 && <section className="cartao"><div className="mb-2 flex justify-between"><h2>Trabalhos de impressão</h2>{aberto && <Link className="link text-sm" href="/producao">Abrir fila</Link>}</div><table className="tabela"><thead><tr><th>Status</th><th>Peças</th><th>Impressora</th><th>Tempo e peso</th><th>Término</th></tr></thead><tbody>{d.trabalhos.slice(0, 60).map((t) => { const f = d.fila.find((x) => x.id === t.id); return (
            <tr key={t.id}><td data-l="Status"><Status de={STATUS_TRABALHO} valor={t.status} />{t.motivo_falha && <span className="block text-[13px] text-suave">{MOTIVOS_FALHA[t.motivo_falha]}</span>}</td><td data-l="Peças"><span>{t.status === "falha" ? `${t.pecas_boas} de ${t.pecas}` : t.pecas}{d.itens.length > 1 && <span className="block text-[13px] text-suave">{t.descricao}</span>}</span></td><td data-l="Impressora">{t.impressora ?? "Sem impressora"}</td>
              <td data-l="Tempo e peso"><span>{t.tempo_real_min != null ? <>{duracao(t.tempo_real_min)}, {gramas(t.peso_real_g)}<span className="block text-[13px] text-suave">previsto {duracao(t.tempo_previsto_min)}, {gramas(t.peso_previsto_g)}</span></> : `${duracao(t.tempo_previsto_min)}, ${gramas(t.peso_previsto_g)}`}</span></td><td data-l="Término">{t.concluido_em ? dataHora(t.concluido_em) : f?.fim ? `previsto ${dataHora(f.fim)}` : "–"}</td></tr>); })}</tbody></table>{d.trabalhos.length > 60 && <p className="mt-2 text-sm text-suave">Mostrando 60 de {d.trabalhos.length}.</p>}</section>}
          <section className="cartao" id="pagamentos"><h2 className="mb-2">Pagamentos</h2>{!d.pagamentos.length ? <p className="text-suave">Pedido sem cobrança.</p> : <table className="tabela"><thead><tr><th>Cobrança</th><th>Vencimento</th><th>Situação</th><th className="d">Valor</th><th /></tr></thead><tbody>{d.pagamentos.map((g) => <tr key={g.id}><td data-l="Cobrança">{g.descricao}</td><td data-l="Vencimento">{data(g.vencimento)}</td><td data-l="Situação"><SituacaoCobranca g={g} /></td><td data-l="Valor" className="d">{dinheiro(g.valor_centavos)}</td><td data-l="Ações" className="d"><AcoesCobranca g={g} empresa={s.empresaNome} /></td></tr>)}</tbody></table>}</section>
        </div>
        <div className="space-y-5">
          <section className="cartao"><h2 className="mb-3">Dados</h2><Dados itens={[["Prazo", <span key="p" className={aberto && prazoTexto(p.prazo).includes("atraso") ? "font-medium text-vermelho" : ""}>{data(p.prazo)}{aberto && `, ${prazoTexto(p.prazo)}`}</span>], ["Impressão termina", aberto && (d.previsao.fim ? dataHora(d.previsao.fim) : d.previsao.falta ? "sem previsão: há trabalho sem máquina disponível" : null)], ["Prioridade", PRIORIDADES[p.prioridade]], ["Responsável", p.responsavel], ["Aprovado em", data(p.aprovado_em)], ["Orçamento", p.orcamento_id && <Link key="o" className="link" href={`/orcamentos/${p.orcamento_id}`}>{p.orcamento_numero}</Link>], ["Entrega", p.entrega_tipo && `${ENTREGAS[p.entrega_tipo]} em ${data(p.entregue_em)}`], ["Rastreio", p.entrega_rastreio]]} />{p.observacoes && <p className="mt-3 border-t border-linha pt-3 whitespace-pre-line">{p.observacoes}</p>}</section>
          <section className="cartao"><h2 className="mb-3">Valores</h2><Dados itens={[["Total", <b key="t">{dinheiro(p.total_centavos)}</b>], ["Recebido", dinheiro(recebido)], ["Em aberto", dinheiro(devido)], ...(d.res ? [["Custo orçado", dinheiro(p.custo_orcado_centavos)], ["Gasto em impressão até agora", dinheiro(d.res.gasto_impressao)], ["Perdido em falhas", d.res.gasto_falhas > 0 && dinheiro(d.res.gasto_falhas)]] as [string, React.ReactNode][] : [])]} /></section>
          <section className="cartao"><h2 className="mb-3">Arquivos</h2>{d.arquivos.length > 0 && <ul className="mb-3 space-y-2">{d.arquivos.map((a) => <li key={a.id} className="flex items-center gap-2">{a.tipo.startsWith("image/") && <img src={`/api/arquivos/${a.id}`} alt="" loading="lazy" className="size-10 rounded border border-linha object-cover" />}<a className="link flex min-w-0 flex-1 items-center gap-1.5" href={`/api/arquivos/${a.id}`} target="_blank"><Download size={15} className="shrink-0" /><span className="truncate">{a.nome}</span></a><span className="text-[13px] whitespace-nowrap text-suave">{a.versao > 1 && `v${a.versao}, `}{a.tamanho > 1e6 ? `${(a.tamanho / 1e6).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(a.tamanho / 1000)} kB`}</span><Modal botao="Excluir" classeBotao="botao-texto" titulo="Excluir arquivo?"><p className="mb-4">{a.nome} será apagado e não volta.</p><Formulario acao={acaoExcluirArquivo} ocultos={{ id: a.id }} botao="Excluir arquivo" classeBotao="botao-perigo" /></Modal></li>)}</ul>}
            <Envio finalidade="pedido" pedidoId={id} varios aceita=".stl,.3mf,.step,.stp,.gcode,.png,.jpg,.jpeg,.webp" texto="Enviar arquivo" /><p className="dica">STL, 3MF, STEP, G-code ou imagem, até 200 MB.</p></section>
          <details className="cartao"><summary className="font-semibold">Histórico</summary><ul className="mt-3 space-y-2 text-sm">{d.historico.map((h, i) => <li key={i}><span className="text-suave">{dataHora(h.criado_em)}, {h.nome ?? "Sistema"}</span><br />{CAMPOS[h.campo] ?? h.campo}: {h.valor_anterior == null ? "" : `${mostrar(h.campo, h.valor_anterior, h.antes)} → `}{mostrar(h.campo, h.valor_novo, h.depois)}</li>)}</ul></details>
        </div>
      </div>
    </>
  );
}
