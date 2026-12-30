import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDown, MessageCircle } from "lucide-react";
import { acaoAprovar, acaoDuplicar, acaoEnviarOrcamento, acaoRecusar, acaoRevisar } from "@/acoes/orcamentos";
import { CobrancaCampos } from "@/componentes/cobranca-campos";
import { Composicao } from "@/componentes/composicao";
import { Formulario, Modal } from "@/componentes/formulario";
import { Campo, Cor, Selecao, Status, Titulo } from "@/componentes/ui";
import { abaixoDoMinimo, custoItem } from "@/lib/calculo";
import { ehId } from "@/lib/campos";
import { data, dinheiro, duracao, gramas, hojeISO, pct, somarDias, whatsapp } from "@/lib/formato";
import { STATUS_ORCAMENTO } from "@/lib/rotulos";
import { EXTRAS, vencerAntigos } from "@/lib/servicos/orcamentos";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Orçamento" };
export default async function Orcamento({ params }: { params: Promise<{ id: string }> }) {
  const { s, ler } = await pagina();
  const { id } = await params;
  if (!ehId(id)) notFound();
  const d = await ler(async (tx) => {
    await vencerAntigos(tx);
    const o = await tx.um("select o.*, c.nome, c.telefone, p.id as pedido_id, p.numero as pedido_numero, u.nome as liberador from orcamento o join cliente c on c.id = o.cliente_id left join pedido p on p.orcamento_id = o.id left join usuario u on u.id = o.liberado_por where o.id = $1", [id]);
    return o && { o, itens: await tx.q("select i.*, m.tipo, m.cor, m.cor_hex, p.nome as impressora from orcamento_item i join material m on m.id = i.material_id join impressora p on p.id = i.impressora_id where orcamento_id = $1 order by ordem", [id]),
      equipe: await tx.q("select id, nome from usuario where ativo order by nome"), emp: (await tx.um("select nome, margem_minima from empresa"))! };
  });
  if (!d) notFound();
  const { o, itens, emp } = d;
  const custos = itens.map((i) => custoItem({ quantidade: i.quantidade, modo: i.modo, pecasPorMesa: i.pecas_por_mesa, tempoMin: i.tempo_min, pesoG: i.peso_g, maoObraMin: i.mao_obra_min },
    { precoKg: i.preco_kg_centavos, potenciaW: i.potencia_w, tarifaKwh: i.tarifa_kwh_centavos, maquinaHora: i.maquina_hora_centavos, horaTrabalho: i.hora_trabalho_centavos, perdaPct: i.perda_pct, reservaPct: i.reserva_pct }));
  const soma = (k: "filamento" | "energia" | "maquina" | "maoObra" | "reserva") => custos.reduce((t, c) => t + c[k], 0);
  const impostos = (o.preco_final_centavos * o.impostos_pct) / 100;
  const baixo = abaixoDoMinimo(o.margem_real_pct, emp.margem_minima);
  const wa = whatsapp(o.telefone, `Olá, ${o.nome}! Segue o orçamento ${o.numero} da ${emp.nome}: ${dinheiro(o.preco_final_centavos)}, com entrega em ${o.prazo_dias} dias após a aprovação. Válido até ${data(o.validade)}. Envio o PDF em seguida.`);
  return (
    <>
      <Titulo sub={<span className="flex flex-wrap items-center gap-2"><Status de={STATUS_ORCAMENTO} valor={o.status} /><Link className="link" href={`/clientes/${o.cliente_id}`}>{o.nome}</Link>, válido até {data(o.validade)}</span>} acoes={<>
        <a className="botao-claro" href={`/api/orcamentos/${id}`} target="_blank"><FileDown size={17} />PDF</a>
        {wa && o.status !== "rascunho" && <a className="botao-claro" href={wa} target="_blank" rel="noopener"><MessageCircle size={17} />WhatsApp</a>}
        <Formulario acao={acaoDuplicar} ocultos={{ id }} botao="Duplicar" classeBotao="botao-claro" />
        {["enviado", "vencido", "recusado"].includes(o.status) && <Formulario acao={acaoRevisar} ocultos={{ id }} botao="Revisar" classeBotao="botao-claro" />}
        {["enviado", "vencido"].includes(o.status) && <Modal botao="Recusado" titulo="Registrar recusa"><Formulario acao={acaoRecusar} ocultos={{ id }} botao="Registrar recusa"><Campo rotulo="Por que o cliente recusou?" name="motivo" list="motivos" required /><datalist id="motivos">{["Preço", "Prazo", "Fechou com outro", "Desistiu do projeto", "Não respondeu"].map((m) => <option key={m} value={m} />)}</datalist></Formulario></Modal>}
        {o.status === "rascunho" && <><Link className="botao-claro" href={`/orcamentos/${id}/editar`}>Editar</Link><Formulario acao={acaoEnviarOrcamento} ocultos={{ id }} botao="Marcar como enviado" /></>}
        {o.status === "enviado" && <Modal botao="Aprovar e criar pedido" classeBotao="botao" titulo="Aprovar orçamento"><p className="mb-4 text-suave">Cria o pedido, reserva o filamento e gera a cobrança de {dinheiro(o.preco_final_centavos)}.</p><Formulario acao={acaoAprovar} ocultos={{ id }} botao="Criar pedido"><div className="mb-3.5 grid gap-3.5 sm:grid-cols-2"><Campo rotulo="Entregar até" name="prazo" type="date" min={hojeISO()} required defaultValue={somarDias(hojeISO(), o.prazo_dias)} /><Selecao rotulo="Responsável" name="responsavel" defaultValue={s.usuarioId} vazio="Ninguém" opcoes={d.equipe.map((u) => [u.id, u.nome])} /></div><CobrancaCampos total={o.preco_final_centavos} vencimento={somarDias(hojeISO(), o.prazo_dias)} /></Formulario></Modal>}
        {o.pedido_id && <Link className="botao" href={`/pedidos/${o.pedido_id}`}>Abrir pedido {o.pedido_numero}</Link>}</>}>Orçamento {o.numero}</Titulo>
      {o.status === "vencido" && <p className="mb-4 rounded-md bg-ambar-claro px-4 py-2.5">A validade terminou. Use Revisar para conferir os custos de hoje e enviar de novo.</p>}
      {o.motivo_recusa && <p className="mb-4 rounded-md bg-vermelho-claro px-4 py-2.5">Motivo da recusa: {o.motivo_recusa}</p>}
      {baixo && <p className="mb-4 rounded-md bg-ambar-claro px-4 py-2.5">A margem de {pct(o.margem_real_pct)} está abaixo do mínimo de {pct(emp.margem_minima)}.{o.liberador && ` Venda confirmada por ${o.liberador}.`}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_21rem]">
        <div className="space-y-5"><section className="cartao"><h2 className="mb-2">Itens</h2><table className="tabela"><thead><tr><th>Peça</th><th>Material</th><th className="d">Qtd.</th><th className="d">Peso e tempo</th><th className="d">Custo</th><th className="d">Preço</th></tr></thead><tbody>{itens.map((i, k) => (
          <tr key={i.id}><td data-l="Peça"><span className="flex items-center gap-3">{i.foto_arquivo_id && <img src={`/api/arquivos/${i.foto_arquivo_id}`} alt="" className="size-10 rounded border border-linha object-cover" />}<span>{i.descricao}<span className="block text-sm text-suave">{i.impressora}, {i.pecas_por_mesa} por mesa</span></span></span></td><td data-l="Material"><span><Cor hex={i.cor_hex} /> {i.tipo} {i.cor}</span></td><td className="d" data-l="Quantidade">{i.quantidade}</td><td className="d" data-l="Peso e tempo">{gramas(custos[k].pesoTotalG)}, {duracao(custos[k].horas * 60)}</td><td className="d" data-l="Custo">{dinheiro(i.custo_centavos)}</td><td className="d" data-l="Preço">{dinheiro(i.preco_centavos)}</td></tr>))}</tbody></table></section>
          {(o.condicoes || o.observacoes) && <section className="cartao space-y-3">{o.condicoes && <div><h2>Condições de pagamento</h2><p className="whitespace-pre-line">{o.condicoes}</p></div>}{o.observacoes && <div><h2>Observações</h2><p className="whitespace-pre-line">{o.observacoes}</p></div>}</section>}</div>
        <section className="cartao"><h2 className="mb-3">Preço</h2><Composicao impostosPct={o.impostos_pct} p={{ filamento: soma("filamento"), energia: soma("energia"), maquina: soma("maquina"), maoObra: soma("maoObra"), reserva: soma("reserva"), extras: EXTRAS.reduce((t, e) => t + o[`${e}_centavos`], 0) }}
          preco={{ custo: o.custo_centavos, precoBase: o.preco_base_centavos, desconto: o.preco_base_centavos - o.preco_final_centavos, precoFinal: o.preco_final_centavos, impostos, lucro: o.preco_final_centavos - impostos - o.custo_centavos, margemPct: o.margem_real_pct, markupPct: o.custo_centavos > 0 ? (o.preco_final_centavos / o.custo_centavos - 1) * 100 : 0 }} />{o.status !== "rascunho" && <p className="dica mt-2">Custos guardados no dia do envio. Mudanças de preço não alteram este orçamento.</p>}</section>
      </div>
    </>
  );
}
