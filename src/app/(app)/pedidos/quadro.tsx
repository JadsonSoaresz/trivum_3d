"use client";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { acaoStatusPedido } from "@/acoes/pedidos";
import { avisar } from "@/componentes/formulario";
import { Selo, Trilho } from "@/componentes/ui";
import { data } from "@/lib/formato";
import { PRIORIDADES, STATUS_PEDIDO } from "@/lib/rotulos";
type P = { id: string; numero: number; nome: string; status: string; prazo: string; atrasado: boolean; prioridade: number; total: number; prontas: number; responsavel: string | null };
const COLUNAS = ["aprovado", "producao", "acabamento", "conferencia", "pronto"];
export function Quadro({ pedidos }: { pedidos: P[] }) {
  const [lista, mover] = useOptimistic(pedidos, (l, m: { id: string; status: string }) => l.map((p) => (p.id === m.id ? { ...p, status: m.status } : p)));
  const [sobre, setSobre] = useState("");
  const soltar = (id: string, status: string) => {
    setSobre("");
    if (!pedidos.some((p) => p.id === id && p.status !== status)) return;
    startTransition(async () => {
      mover({ id, status });
      const fd = new FormData(); fd.set("id", id); fd.set("status", status);
      const r = await acaoStatusPedido({}, fd);
      avisar(r.erro ?? r.ok ?? "");
    });
  };
  return (
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {COLUNAS.map((c) => { const ps = lista.filter((p) => p.status === c); return (
        <section key={c} aria-label={STATUS_PEDIDO[c].nome} onDragOver={(e) => { e.preventDefault(); setSobre(c); }} onDragLeave={() => setSobre("")} onDrop={(e) => { e.preventDefault(); soltar(e.dataTransfer.getData("text/plain"), c); }}
          className={`min-h-64 w-64 shrink-0 rounded-lg p-2.5 lg:w-auto lg:min-w-44 lg:flex-1 ${sobre === c ? "bg-marca-clara outline-2 outline-marca" : "bg-[#e6ebeb]"}`}>
          <h2 className="mb-2 flex justify-between px-1 text-[15px]">{STATUS_PEDIDO[c].nome}<span className="num font-normal text-suave">{ps.length}</span></h2>
          <ul className="space-y-2">{ps.map((p) => (
            <li key={p.id}><Link href={`/pedidos/${p.id}`} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }} className="block rounded-md border border-linha bg-white p-3 hover:border-marca">
              <span className="flex justify-between gap-2"><b className="font-semibold">Pedido {p.numero}</b>{p.prioridade > 1 && <Selo tom={p.prioridade === 3 ? "vermelho" : "ambar"}>{PRIORIDADES[p.prioridade]}</Selo>}</span><span className="block truncate">{p.nome}</span>
              <span className="mt-2 flex items-center gap-2 text-sm"><Trilho valor={p.prontas} total={p.total} rotulo="Peças prontas" /><span className="num">{p.prontas}/{p.total}</span></span>
              <span className="mt-1.5 flex justify-between gap-2 text-sm text-suave"><span className={p.atrasado ? "font-medium text-vermelho" : ""}>{p.atrasado ? "Venceu " : ""}{data(p.prazo).slice(0, 5)}</span><span className="truncate">{p.responsavel}</span></span></Link></li>))}</ul>
        </section>); })}
    </div>
  );
}
