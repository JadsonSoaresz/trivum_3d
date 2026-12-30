"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Copy, Plus, Trash2 } from "lucide-react";
import { acaoSalvarOrcamento } from "@/acoes/orcamentos";
import { ClienteForm } from "@/componentes/cliente-form";
import { Composicao, type Parcelas } from "@/componentes/composicao";
import { Envio } from "@/componentes/envio";
import { Formulario, Modal } from "@/componentes/formulario";
import { Campo, Decimal, Grade, Selecao, Texto } from "@/componentes/ui";
import { abaixoDoMinimo, calcularPreco, custoItem, type Preco } from "@/lib/calculo";
import { campoDinheiro, campoNumero, campoTempo, dinheiro, duracao, gramas, lerNumero, lerTempo, pct } from "@/lib/formato";
import type { Dia, EntradaOrcamento, Extras } from "@/lib/servicos/orcamentos";

type Item = { chave: number; descricao: string; quantidade: string; materialId: string; impressoraId: string; modo: "peca" | "mesa"; pecasPorMesa: string; tempo: string; peso: string; maoObra: string; fotoId: string | null };
const EXTRAS: [keyof Extras, string][] = [["modelagem", "Modelagem 3D"], ["pintura", "Pintura"], ["acabamento", "Acabamento"], ["embalagem", "Embalagem"], ["frete", "Frete"]];
let chave = 0;
const reais = (v: string) => (v.trim() ? Math.round(lerNumero(v) * 100) : 0);

export function Editor({ id, inicial, clientes, dia }: { id?: string; inicial: EntradaOrcamento; clientes: { id: string; nome: string }[]; dia: Dia }) {
  const novo = (): Item => ({ chave: ++chave, descricao: "", quantidade: "1", materialId: dia.materiais[0]?.id ?? "", impressoraId: dia.impressoras[0]?.id ?? "", modo: "peca", pecasPorMesa: "1", tempo: "", peso: "", maoObra: "", fotoId: null });
  const [itens, setItens] = useState<Item[]>(() => inicial.itens.length ? inicial.itens.map((i) => ({
    chave: ++chave, descricao: i.descricao, quantidade: String(i.quantidade), materialId: i.materialId, impressoraId: i.impressoraId, modo: i.modo, pecasPorMesa: String(i.pecasPorMesa), tempo: campoTempo(i.tempoMin), peso: campoNumero(i.pesoG), maoObra: i.maoObraMin ? campoTempo(i.maoObraMin) : "", fotoId: i.fotoId })) : [novo()]);
  const [cliente, setCliente] = useState(inicial.clienteId);
  const [extras, setExtras] = useState(() => Object.fromEntries(EXTRAS.map(([k]) => [k, inicial.extras[k] ? campoDinheiro(inicial.extras[k]) : ""])) as Record<keyof Extras, string>);
  const [margem, setMargem] = useState(campoNumero(inicial.margemPct));
  const [manual, setManual] = useState<string | null>(inicial.precoManual === null ? null : campoDinheiro(inicial.precoManual));
  const [desconto, setDesconto] = useState(inicial.descontoPct ? campoNumero(inicial.descontoPct) : "");
  const [validade, setValidade] = useState(inicial.validade);
  const [prazo, setPrazo] = useState(String(inicial.prazoDias));
  const [condicoes, setCondicoes] = useState(inicial.condicoes);
  const [obs, setObs] = useState(inicial.observacoes ?? "");
  const enviar = useRef(false);
  const mudar = (k: number, m: Partial<Item>) => setItens((l) => l.map((i) => (i.chave === k ? { ...i, ...m } : i)));

  const c = useMemo(() => {
    const partes: Parcelas = { filamento: 0, energia: 0, maquina: 0, maoObra: 0, reserva: 0, extras: EXTRAS.reduce((s, [k]) => s + (reais(extras[k]) || 0), 0) };
    let falta = false;
    const linhas = itens.map((i) => {
      const m = dia.materiais.find((x) => x.id === i.materialId), p = dia.impressoras.find((x) => x.id === i.impressoraId);
      const med = { quantidade: Number(i.quantidade), modo: i.modo, pecasPorMesa: Number(i.pecasPorMesa), tempoMin: lerTempo(i.tempo), pesoG: lerNumero(i.peso), maoObraMin: i.maoObra ? lerTempo(i.maoObra) : 0 };
      if (!m || m.preco_kg_centavos == null || !p || !(med.quantidade > 0) || !(med.pecasPorMesa > 0) || !(med.tempoMin > 0) || !(med.pesoG > 0) || !(med.maoObraMin >= 0)) { falta = true; return null; }
      const r = custoItem(med, { precoKg: m.preco_kg_centavos, potenciaW: p.potencia_w, tarifaKwh: dia.empresa.tarifa_kwh_centavos, maquinaHora: p.hora, horaTrabalho: dia.empresa.hora_trabalho_centavos, perdaPct: dia.empresa.perda_filamento_pct, reservaPct: dia.empresa.reserva_falhas_pct });
      for (const k of ["filamento", "energia", "maquina", "maoObra", "reserva"] as const) partes[k] += r[k];
      return { ...r, sobra: m.disponivel_g - r.pesoTotalG };
    });
    const custo = Object.values(partes).reduce((a, b) => a + b, 0);
    let preco: Preco | null = null, erro = "";
    try {
      preco = calcularPreco({ custo, margemPct: lerNumero(margem) || 0, impostosPct: dia.empresa.impostos_pct, precoManual: manual === null ? null : reais(manual) || 0, descontoPct: lerNumero(desconto) || 0 });
    } catch (e) { erro = (e as Error).message; }
    return { partes, linhas, preco, erro, falta };
  }, [itens, extras, margem, manual, desconto, dia]);

  const dados: EntradaOrcamento = {
    clienteId: cliente, validade, prazoDias: Number(prazo), margemPct: lerNumero(margem), precoManual: manual === null ? null : reais(manual), descontoPct: desconto ? lerNumero(desconto) : 0,
    extras: Object.fromEntries(EXTRAS.map(([k]) => [k, reais(extras[k])])) as Extras, condicoes, observacoes: obs || null,
    itens: itens.map((i) => ({ descricao: i.descricao, quantidade: Number(i.quantidade), materialId: i.materialId, impressoraId: i.impressoraId, modo: i.modo, pecasPorMesa: Number(i.pecasPorMesa), tempoMin: lerTempo(i.tempo), pesoG: lerNumero(i.peso), maoObraMin: i.maoObra ? lerTempo(i.maoObra) : 0, fotoId: i.fotoId })),
  };
  const baixo = c.preco && !c.falta && abaixoDoMinimo(c.preco.margemPct, dia.empresa.margem_minima);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
      <div className="space-y-5">
        <section className="cartao">
          <div className="flex items-end gap-2"><Selecao classe="flex-1" rotulo="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} vazio="Escolha o cliente" opcoes={clientes.map((x) => [x.id, x.nome])} />
            <Modal botao={<><Plus size={17} />Novo</>} titulo="Cadastro rápido"><ClienteForm rapido aoCriar={setCliente} /></Modal></div>
        </section>
        {itens.map((i, n) => {
          const r = c.linhas[n], mesa = i.modo === "mesa";
          return (
            <section key={i.chave} className="cartao">
              <div className="mb-3 flex items-center justify-between"><h2>Item {n + 1}</h2><div className="flex gap-1">
                <button type="button" className="botao-texto" onClick={() => setItens((l) => [...l, { ...i, chave: ++chave }])}><Copy size={15} />Duplicar</button>
                {itens.length > 1 && <button type="button" className="botao-texto text-vermelho!" onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))}><Trash2 size={15} />Remover</button>}</div></div>
              <Grade>
                <Campo classe="sm:col-span-2" rotulo="Peça" placeholder="Suporte de parede para fone" value={i.descricao} onChange={(e) => mudar(i.chave, { descricao: e.target.value })} />
                <Selecao rotulo="Material e cor" value={i.materialId} onChange={(e) => mudar(i.chave, { materialId: e.target.value })} opcoes={dia.materiais.map((m) => [m.id, `${m.tipo} ${m.cor}${m.marca ? ` ${m.marca}` : ""} (${m.disponivel_g < 0 ? `faltam ${gramas(-m.disponivel_g)}` : gramas(m.disponivel_g)})`])} />
                <Selecao rotulo="Impressora" value={i.impressoraId} onChange={(e) => mudar(i.chave, { impressoraId: e.target.value })} opcoes={dia.impressoras.map((p) => [p.id, p.nome])} />
                <Campo rotulo="Quantidade" type="number" min={1} value={i.quantidade} onChange={(e) => mudar(i.chave, { quantidade: e.target.value })} />
                <Campo rotulo="Peças por mesa" type="number" min={1} value={i.pecasPorMesa} onChange={(e) => mudar(i.chave, { pecasPorMesa: e.target.value })} dica="Quantas saem em cada impressão." />
                <fieldset className="sm:col-span-2"><legend className="rotulo">O tempo e o peso do fatiador são</legend><div className="flex gap-5">{(["peca", "mesa"] as const).map((m) => <label key={m} className="flex min-h-8 items-center gap-2"><input type="radio" className="size-4 accent-marca" checked={i.modo === m} onChange={() => mudar(i.chave, { modo: m })} />{m === "peca" ? "de uma peça" : "da mesa cheia"}</label>)}</div></fieldset>
                <Campo rotulo={mesa ? "Tempo da mesa" : "Tempo por peça"} placeholder="3h30" value={i.tempo} onChange={(e) => mudar(i.chave, { tempo: e.target.value })} />
                <Decimal rotulo={mesa ? "Peso da mesa" : "Peso por peça"} sufixo="g" value={i.peso} onChange={(e) => mudar(i.chave, { peso: e.target.value })} />
                <Campo rotulo="Mão de obra do item todo" placeholder="0" value={i.maoObra} onChange={(e) => mudar(i.chave, { maoObra: e.target.value })} dica="Preparar, tirar suporte, montar. Ex.: 45min." />
                <div><span className="rotulo">Foto para o PDF</span><div className="flex items-center gap-3">{i.fotoId && <img src={`/api/arquivos/${i.fotoId}`} alt="Foto do item" className="size-12 rounded border border-linha object-cover" />}<Envio finalidade="foto" aceita=".png,.jpg,.jpeg" texto={i.fotoId ? "Trocar" : "Enviar foto"} aoEnviar={(a) => mudar(i.chave, { fotoId: a.id })} />{i.fotoId && <button type="button" className="botao-texto" onClick={() => mudar(i.chave, { fotoId: null })}>Tirar</button>}</div></div>
              </Grade>
              <p className="mt-3 border-t border-linha pt-3 text-sm text-suave">{r ? <>{gramas(r.pesoTotalG)} e {duracao(r.horas * 60)} em {r.mesas} mesa{r.mesas === 1 ? "" : "s"}. Custo {dinheiro(r.total)}.{r.sobra < 0 && <span className="text-ambar"> Faltam {gramas(-r.sobra)} deste filamento no estoque.</span>}</> : dia.materiais.find((m) => m.id === i.materialId)?.preco_kg_centavos == null ? "Este material não tem carretel cadastrado, então falta o preço por quilo." : "Preencha tempo e peso para calcular o custo."}</p>
            </section>
          );
        })}
        <button type="button" className="botao-claro w-full" onClick={() => setItens((l) => [...l, novo()])}><Plus size={17} />Incluir outro item</button>
        <section className="cartao"><h2 className="mb-3">Serviços e entrega</h2><div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">{EXTRAS.map(([k, n]) => <Decimal key={k} rotulo={n} sufixo="R$" value={extras[k]} placeholder="0,00" onChange={(e) => setExtras({ ...extras, [k]: e.target.value })} />)}</div></section>
        <section className="cartao"><h2 className="mb-3">Condições</h2><Grade>
          <Campo rotulo="Válido até" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} /><Campo rotulo="Prazo de entrega" type="number" min={0} sufixo="dias" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          <Texto classe="sm:col-span-2" rotulo="Condições de pagamento" value={condicoes} onChange={(e) => setCondicoes(e.target.value)} /><Texto classe="sm:col-span-2" rotulo="Observações para o cliente" value={obs} onChange={(e) => setObs(e.target.value)} dica="Aparecem no PDF." /></Grade></section>
      </div>
      <aside className="cartao space-y-4 lg:sticky lg:top-5">
        <h2>Preço</h2>
        <div className="grid grid-cols-2 gap-3">
          <Decimal rotulo="Margem" sufixo="%" value={manual === null ? margem : c.preco ? campoNumero(c.preco.margemPct, 1) : ""} disabled={manual !== null} onChange={(e) => setMargem(e.target.value)} />
          <Decimal rotulo="Desconto" sufixo="%" placeholder="0" value={desconto} onChange={(e) => setDesconto(e.target.value)} />
        </div>
        {manual === null ? <button type="button" className="botao-texto -ml-1.5" onClick={() => setManual(campoDinheiro(c.preco?.precoBase ?? 0))}>Digitar o preço em vez da margem</button> :
          <div><Decimal rotulo="Preço antes do desconto" sufixo="R$" value={manual} onChange={(e) => setManual(e.target.value)} /><button type="button" className="botao-texto mt-1 -ml-1.5" onClick={() => setManual(null)}>Voltar a calcular pela margem</button></div>}
        {c.erro ? <p role="alert" className="text-vermelho">{c.erro}</p> : c.preco && <Composicao p={c.partes} preco={c.preco} impostosPct={dia.empresa.impostos_pct} />}
        {baixo && <p role="alert" className="rounded-md bg-ambar-claro p-3 text-sm">A margem de {pct(c.preco!.margemPct)} está abaixo do mínimo de {pct(dia.empresa.margem_minima)}. Para enviar assim, o sistema pede confirmação.</p>}
        <Formulario acao={(a, fd) => { fd.set("dados", JSON.stringify(dados)); fd.set("enviar", enviar.current || fd.get("confirmar") ? "1" : ""); enviar.current = false; return acaoSalvarOrcamento(a, fd); }} ocultos={{ id }} botao="Salvar rascunho"
          ladoBotao={<button className="botao-claro" onClick={() => { enviar.current = true; }}>Salvar e marcar enviado</button>} />
        {id && <Link className="link text-sm" href={`/orcamentos/${id}`}>Sair sem salvar</Link>}
      </aside>
    </div>
  );
}
