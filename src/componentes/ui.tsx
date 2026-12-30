import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Tom } from "@/lib/rotulos";

export function Titulo({ children, sub, acoes }: { children: ReactNode; sub?: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h1>{children}</h1>{sub && <div className="mt-1 text-suave">{sub}</div>}</div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </header>
  );
}

const TONS: Record<Tom, string> = {
  neutro: "bg-[#e8ecec] text-[#44525a]", azul: "bg-azul-claro text-azul", verde: "bg-verde-claro text-verde",
  ambar: "bg-ambar-claro text-ambar", vermelho: "bg-vermelho-claro text-vermelho",
};
export const Selo = ({ tom = "neutro", children }: { tom?: Tom; children: ReactNode }) => (
  <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-[13px] font-medium ${TONS[tom]}`}>{children}</span>
);
export const Status = ({ de, valor }: { de: Record<string, { nome: string; tom: Tom }>; valor: string }) => <Selo tom={de[valor].tom}>{de[valor].nome}</Selo>;

/** Carretel visto de frente, na cor real do filamento. */
export const Cor = ({ hex, tamanho = 18 }: { hex?: string | null; tamanho?: number }) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 20 20" aria-hidden className="inline-block shrink-0 align-[-4px]">
    <circle cx="10" cy="10" r="6.5" fill="none" stroke={hex || "#999"} strokeWidth="6" />
    <circle cx="10" cy="10" r="9.5" fill="none" stroke="#14212b" strokeOpacity=".28" />
    <circle cx="10" cy="10" r="3.5" fill="#fff" stroke="#14212b" strokeOpacity=".28" />
  </svg>
);

export const Trilho = ({ valor, total, rotulo }: { valor: number; total: number; rotulo: string }) => (
  <div className="trilho" role="progressbar" aria-label={rotulo} aria-valuenow={valor} aria-valuemin={0} aria-valuemax={total}>
    <i style={{ width: `${total ? Math.min(100, (valor / total) * 100) : 0}%` }} />
  </div>
);

export const Vazio = ({ children, acao }: { children: ReactNode; acao?: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-[#b9c4c5] px-5 py-8 text-center text-suave">
    <p className="mx-auto max-w-md">{children}</p>{acao && <div className="mt-4 flex justify-center">{acao}</div>}
  </div>
);

type CampoProps = ComponentProps<"input"> & { rotulo: string; dica?: ReactNode; classe?: string; sufixo?: string };
export const Campo = ({ rotulo, dica, classe = "", sufixo, ...p }: CampoProps) => (
  <label className={`block min-w-0 ${classe}`}>
    <span className="rotulo">{rotulo}</span>
    {sufixo ? (
      <span className="relative block"><input className="campo pr-14" autoComplete="off" {...p} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-suave">{sufixo}</span></span>
    ) : <input className="campo" {...p} />}
    {dica && <span className="dica block">{dica}</span>}
  </label>
);
export const Decimal = (p: CampoProps) => <Campo inputMode="decimal" autoComplete="off" {...p} />;

type SelecaoProps = ComponentProps<"select"> & { rotulo: string; dica?: ReactNode; classe?: string; opcoes: [string, string][]; vazio?: string };
export const Selecao = ({ rotulo, dica, classe = "", opcoes, vazio, ...p }: SelecaoProps) => (
  <label className={`block min-w-0 ${classe}`}>
    <span className="rotulo">{rotulo}</span>
    <select className="campo" {...p}>
      {vazio !== undefined && <option value="">{vazio}</option>}
      {opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
    </select>
    {dica && <span className="dica block">{dica}</span>}
  </label>
);
export const Texto = ({ rotulo, dica, classe = "", ...p }: ComponentProps<"textarea"> & { rotulo: string; dica?: ReactNode; classe?: string }) => (
  <label className={`block min-w-0 ${classe}`}><span className="rotulo">{rotulo}</span><textarea className="campo" rows={3} {...p} />{dica && <span className="dica block">{dica}</span>}</label>
);
export const Marcar = ({ children, dica, ...p }: ComponentProps<"input"> & { dica?: ReactNode }) => (
  <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-marca" {...p} /><span>{children}{dica && <span className="dica block">{dica}</span>}</span></label>
);
export const Grade = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`grid gap-3.5 sm:grid-cols-2 ${className}`}>{children}</div>;

export function Filtros({ base, atual, opcoes, param = "status" }: { base: string; atual?: string; opcoes: [string, string][]; param?: string }) {
  return (
    <nav className="-mx-1 flex flex-wrap gap-1" aria-label="Filtros">
      {opcoes.map(([v, n]) => (
        <Link key={v} href={v ? `${base}?${param}=${v}` : base} aria-current={(atual ?? "") === v ? "page" : undefined}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-suave hover:bg-white aria-[current]:bg-tinta aria-[current]:text-white">{n}</Link>
      ))}
    </nav>
  );
}

export const Dados = ({ itens }: { itens: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
    {itens.filter(([, v]) => v != null && v !== "" && v !== false).map(([k, v]) => <div key={k} className="contents"><dt className="text-suave">{k}</dt><dd className="num min-w-0 text-right break-words">{v}</dd></div>)}
  </dl>
);
