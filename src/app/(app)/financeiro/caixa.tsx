"use client";
import { useState } from "react";
import { dinheiro } from "@/lib/formato";
const ENTRADA = "#2a78d6", SAIDA = "#eb6834";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const nome = (m: string) => `${MESES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`;
/** Entradas e saídas por mês, na mesma escala. A tabela ao lado traz os mesmos números. */
export function Caixa({ meses }: { meses: { mes: string; entradas: number; saidas: number }[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const L = 520, A = 190, base = 160, passo = L / meses.length;
  // Topo do eixo em número redondo, para a escala ser fácil de ler.
  const maior = Math.max(10000, ...meses.flatMap((m) => [m.entradas, m.saidas])), casa = 10 ** Math.floor(Math.log10(maior)), topo = [1, 2, 4, 6, 8, 10].map((n) => n * casa).find((n) => n >= maior)!;
  const y = (v: number) => (v / topo) * 140;
  const barra = (x: number, v: number, cor: string) => { const h = y(v); if (h <= 0) return null; const r = Math.min(4, h); return <path d={`M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${20 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} fill={cor} />; };
  const f = foco === null ? null : meses[foco];
  return (
    <figure><div className="mb-2 flex flex-wrap gap-4 text-sm"><span><i className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: ENTRADA }} />Entradas</span><span><i className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: SAIDA }} />Saídas</span></div>
      <div className="relative" onMouseLeave={() => setFoco(null)}><svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label="Entradas e saídas de caixa por mês">
        {[0, 0.5, 1].map((t) => <g key={t}><line x1="0" x2={L} y1={base - 140 * t} y2={base - 140 * t} stroke="#dbe2e2" />{t > 0 && <text x="0" y={base - 140 * t - 4} fontSize="11" fill="#55646e">{dinheiro(topo * t).replace(/,00$/, "")}</text>}</g>)}
        {meses.map((m, i) => { const c = passo * i + passo / 2; return <g key={m.mes} tabIndex={0} onFocus={() => setFoco(i)} onBlur={() => setFoco(null)} onMouseEnter={() => setFoco(i)} aria-label={`${nome(m.mes)}: entradas ${dinheiro(m.entradas)}, saídas ${dinheiro(m.saidas)}`}><rect x={passo * i} y="0" width={passo} height={A} fill={foco === i ? "#14212b" : "transparent"} fillOpacity=".05" />{barra(c - 21, m.entradas, ENTRADA)}{barra(c + 1, m.saidas, SAIDA)}<text x={c} y={180} textAnchor="middle" fontSize="13" fill="#55646e">{nome(m.mes)}</text></g>; })}</svg>
        {f && <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-md border border-linha bg-white px-3 py-2 text-sm shadow-md" style={foco! < meses.length / 2 ? { left: `${((foco! + 1) / meses.length) * 100}%` } : { right: `${(1 - foco! / meses.length) * 100}%` }}><b className="font-semibold">{nome(f.mes)}</b><br />Entradas {dinheiro(f.entradas)}<br />Saídas {dinheiro(f.saidas)}<br />Saldo {dinheiro(f.entradas - f.saidas)}</div>}</div>
      <details className="mt-2 text-sm"><summary className="text-suave">Ver em tabela</summary><table className="tabela mt-1"><thead><tr><th>Mês</th><th className="d">Entradas</th><th className="d">Saídas</th><th className="d">Saldo</th></tr></thead><tbody>{meses.map((m) => <tr key={m.mes}><td data-l="Mês">{nome(m.mes)}</td><td data-l="Entradas" className="d">{dinheiro(m.entradas)}</td><td data-l="Saídas" className="d">{dinheiro(m.saidas)}</td><td data-l="Saldo" className="d">{dinheiro(m.entradas - m.saidas)}</td></tr>)}</tbody></table></details></figure>
  );
}
