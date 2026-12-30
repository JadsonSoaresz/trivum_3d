"use client";
import Link from "next/link";
import { startTransition, useOptimistic } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, Pause, Play, X } from "lucide-react";
import { acaoConcluir, acaoContinuar, acaoFalhar, acaoIniciar, acaoMover, acaoOrdenar, acaoPausar } from "@/acoes/producao";
import { Formulario, Modal, avisar } from "@/componentes/formulario";
import { Campo, Cor, Decimal, Grade, Marcar, Selecao, Selo, Status, Texto } from "@/componentes/ui";
import { Camadas } from "@/componentes/vivo";
import { campoNumero, campoTempo, data, dataHora, duracao, gramas, hojeISO } from "@/lib/formato";
import { MOTIVOS_FALHA, STATUS_IMPRESSORA } from "@/lib/rotulos";
import type { TrabalhoFila } from "@/lib/servicos/producao";

export type Maquina = { id: string; nome: string; status: string; carretel_id: string | null; carretel: string | null; cor_hex: string | null; peso_atual_g: number | null };
export type Carretel = { id: string; numero: number; material_id: string; tipo: string; nome: string; peso_atual_g: number };
const RECEBE = ["livre", "imprimindo", "pausada"];

function EmAndamento({ t }: { t: TrabalhoFila }) {
  const pausado = t.status === "pausado";
  return (
    <div className="rounded-lg border border-linha p-3">
      <div className="flex gap-4"><Camadas decorrido={t.decorrido_min} total={t.tempo_previsto_min} cor={t.cor_hex} parado={pausado} altura={72} />
        <div className="min-w-0"><p className="font-medium">{t.pecas}× {t.item}</p><p className="text-sm text-suave"><Link className="link" href={`/pedidos/${t.pedido_id}`}>Pedido {t.pedido_numero}</Link>, {t.cliente}</p><p className="mt-1 text-sm">{pausado ? "Pausado" : t.fim && `Termina ${dataHora(t.fim)}`}<span className="text-suave">, {duracao(t.decorrido_min)} de {duracao(t.tempo_previsto_min)}</span></p></div></div>
      <div className="mt-3 grid grid-cols-3 gap-2 [&>*>button]:w-full [&>button]:w-full [&_.botao-grande]:min-h-15 [&_.botao-grande]:flex-col [&_.botao-grande]:gap-0.5 [&_.botao-grande]:px-1.5 [&_.botao-grande]:text-[15px]">
        <Formulario acao={pausado ? acaoContinuar : acaoPausar} ocultos={{ id: t.id }} classeBotao="botao-claro botao-grande" botao={pausado ? <><Play size={18} />Retomar</> : <><Pause size={18} />Pausar</>} />
        <Modal classeBotao="botao-perigo botao-grande" botao={<><X size={18} />Falhou</>} titulo="Registrar falha"><Formulario acao={acaoFalhar} ocultos={{ id: t.id }} botao="Registrar falha" classeBotao="botao botao-grande w-full"><Grade>
          <Selecao classe="sm:col-span-2" rotulo="O que aconteceu" name="motivo" opcoes={Object.entries(MOTIVOS_FALHA)} />
          <Campo rotulo="Tempo gasto" name="tempo" required defaultValue={campoTempo(Math.max(1, t.decorrido_min))} /><Decimal rotulo="Filamento perdido" sufixo="g" name="peso" required defaultValue={campoNumero(Math.round(t.peso_previsto_g * Math.min(1, t.decorrido_min / Math.max(t.tempo_previsto_min, 0.01))))} dica="Estimado pelo tempo. Pese se puder." />
          {t.pecas > 1 && <Campo rotulo="Peças aproveitadas" name="boas" type="number" min={0} max={t.pecas - 1} defaultValue={0} dica={`Quantas das ${t.pecas} ficaram boas. As outras voltam para a fila.`} />}
          <Texto classe="sm:col-span-2" rotulo="Observação" name="observacao" rows={2} /></Grade><div className="mt-3.5"><Marcar name="erro" dica="Ela sai da fila até alguém liberar.">A impressora precisa de reparo</Marcar></div></Formulario></Modal>
        <Modal classeBotao="botao botao-grande" botao={<><Check size={18} />Concluir</>} titulo={`Concluir ${t.pecas}× ${t.item}`}><Formulario acao={acaoConcluir} ocultos={{ id: t.id }} botao="Concluir impressão" classeBotao="botao botao-grande w-full"><Grade><Campo rotulo="Tempo real" name="tempo" required defaultValue={campoTempo(Math.max(1, t.decorrido_min))} dica={`Previsto: ${duracao(t.tempo_previsto_min)}`} /><Decimal rotulo="Peso real" sufixo="g" name="peso" required defaultValue={campoNumero(t.peso_previsto_g, 1)} dica={`Previsto: ${gramas(t.peso_previsto_g)}`} /></Grade></Formulario></Modal>
      </div>
    </div>
  );
}

function NaFila({ t, maquina, maquinas, carreteis, primeiro }: { t: TrabalhoFila; maquina: Maquina | null; maquinas: Maquina[]; carreteis: Carretel[]; primeiro: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: t.id });
  const servem = carreteis.filter((c) => c.tipo === t.material_tipo).sort((a, b) => Number(b.material_id === t.material_id) - Number(a.material_id === t.material_id));
  const carregado = servem.find((c) => c.id === maquina?.carretel_id && c.material_id === t.material_id);
  const livre = maquina?.status === "livre", atrasado = t.prazo < hojeISO();
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex gap-2 rounded-lg border border-linha bg-white p-2.5 ${isDragging ? "relative z-10 shadow-lg" : ""}`}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="-my-1 -ml-1 flex w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-suave hover:bg-fundo" aria-label={`Reordenar ${t.item}`}><GripVertical size={18} /></button>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t.pecas}× {t.item} {t.repeticao && <Selo tom="ambar">Refazer</Selo>} {t.prioridade > 1 && <Selo tom={t.prioridade === 3 ? "vermelho" : "ambar"}>{t.prioridade === 3 ? "Urgente" : "Alta"}</Selo>}</p>
        <p className="text-sm"><Cor hex={t.cor_hex} tamanho={15} /> {t.material_nome}, {gramas(t.peso_previsto_g)}, {duracao(t.tempo_previsto_min)}</p>
        <p className="text-sm text-suave"><Link className="link" href={`/pedidos/${t.pedido_id}`}>Pedido {t.pedido_numero}</Link>, <span className={atrasado ? "text-vermelho" : ""}>entregar {data(t.prazo).slice(0, 5)}</span>{t.fim && `, pronto ${dataHora(t.fim)}`}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {livre && <Modal botao={<><Play size={16} />Iniciar</>} classeBotao={primeiro ? "botao" : "botao-claro"} titulo={`Iniciar em ${maquina!.nome}`}><p className="mb-4">{t.pecas}× {t.item}: {gramas(t.peso_previsto_g)} de {t.material_nome}, {duracao(t.tempo_previsto_min)}.</p>
            {servem.length ? <Formulario acao={acaoIniciar} ocultos={{ id: t.id }} botao="Iniciar impressão" classeBotao="botao botao-grande w-full"><Selecao rotulo="Carretel" name="carretel" required defaultValue={carregado?.id ?? servem.find((c) => c.peso_atual_g >= t.peso_previsto_g)?.id} opcoes={servem.map((c) => [c.id, `Nº ${c.numero}, ${c.nome}, ${gramas(c.peso_atual_g)}${c.peso_atual_g < t.peso_previsto_g ? " (não chega)" : ""}${c.id === maquina!.carretel_id ? ", já na máquina" : ""}`])} /></Formulario> : <p>Não há carretel de {t.material_tipo} no estoque. <Link className="link" href="/estoque">Cadastrar</Link></p>}</Modal>}
          <Modal botao="Mover" classeBotao={maquina ? "botao-texto" : "botao-claro"} titulo="Mover para outra impressora"><Formulario acao={acaoMover} ocultos={{ id: t.id }} botao="Mover trabalho"><Selecao rotulo="Impressora" name="impressora" defaultValue={maquina?.id ?? ""} vazio="Sem impressora" opcoes={maquinas.filter((m) => RECEBE.includes(m.status) || m.id === maquina?.id).map((m) => [m.id, m.nome])} /></Formulario></Modal>
        </div>
      </div>
    </li>
  );
}

export function Fila({ maquina, trabalhos, maquinas, carreteis }: { maquina: Maquina | null; trabalhos: TrabalhoFila[]; maquinas: Maquina[]; carreteis: Carretel[] }) {
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const atual = trabalhos.find((t) => t.status !== "fila");
  const [fila, ordenar] = useOptimistic(trabalhos.filter((t) => t.status === "fila"), (_, nova: TrabalhoFila[]) => nova);
  const soltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const nova = arrayMove(fila, fila.findIndex((t) => t.id === active.id), fila.findIndex((t) => t.id === over.id));
    startTransition(async () => {
      ordenar(nova);
      const fd = new FormData();
      fd.set("impressora", maquina?.id ?? ""); fd.set("ids", JSON.stringify(nova.map((t) => t.id)));
      const r = await acaoOrdenar({}, fd);
      if (r.erro) avisar(r.erro);
    });
  };
  const total = fila.reduce((s, t) => s + t.tempo_previsto_min, 0), visiveis = fila.slice(0, 40);
  return (
    <section className="cartao space-y-3 p-3.5!">
      <header className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="truncate">{maquina ? <Link href={`/impressoras/${maquina.id}`} className="hover:underline">{maquina.nome}</Link> : "Sem impressora"}</h2>{maquina && <p className="text-sm text-suave">{maquina.carretel ? <><Cor hex={maquina.cor_hex} tamanho={15} /> {maquina.carretel}, {gramas(maquina.peso_atual_g ?? 0)}</> : "Nenhum carretel carregado"}</p>}{!maquina && <p className="text-sm text-suave">Escolha uma máquina para cada trabalho.</p>}</div>{maquina && <Status de={STATUS_IMPRESSORA} valor={maquina.status} />}</header>
      {atual && <EmAndamento t={atual} />}
      {fila.length > 0 ? <><p className="text-sm text-suave">Na fila: {fila.length} trabalho{fila.length === 1 ? "" : "s"}, {duracao(total)}</p>
        <DndContext id={`fila-${maquina?.id ?? "sem"}`} sensors={sensores} collisionDetection={closestCenter} onDragEnd={soltar}><SortableContext items={visiveis.map((t) => t.id)} strategy={verticalListSortingStrategy}><ul className="space-y-2">{visiveis.map((t, i) => <NaFila key={t.id} t={t} maquina={maquina} maquinas={maquinas} carreteis={carreteis} primeiro={i === 0} />)}</ul></SortableContext></DndContext>
        {fila.length > 40 && <p className="text-sm text-suave">E mais {fila.length - 40}.</p>}</> : !atual && <p className="text-suave">Nada na fila.</p>}
    </section>
  );
}
