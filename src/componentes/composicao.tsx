import type { CustoItem, Preco } from "@/lib/calculo";
import { dinheiro, pct } from "@/lib/formato";
import { Dados } from "./ui";

export type Parcelas = Pick<CustoItem, "filamento" | "energia" | "maquina" | "maoObra" | "reserva"> & { extras: number };
const NOMES: [keyof Parcelas, string][] = [["filamento", "Filamento"], ["energia", "Energia"], ["maquina", "Uso da máquina"], ["maoObra", "Mão de obra"], ["reserva", "Reserva para falhas"], ["extras", "Serviços, embalagem e frete"]];

/** De onde vem o preço: cada custo com uma barra na mesma escala. */
export function Composicao({ p, preco, impostosPct }: { p: Parcelas; preco: Preco; impostosPct: number }) {
  const maior = Math.max(1, ...NOMES.map(([k]) => p[k]));
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5">{NOMES.filter(([k]) => p[k] > 0).map(([k, n]) => (
        <li key={k}><div className="flex justify-between gap-3 text-sm"><span className="text-suave">{n}</span><span className="num">{dinheiro(p[k])}</span></div><div className="mt-0.5 h-1 rounded-full bg-marca/70" style={{ width: `${Math.max(1, (p[k] / maior) * 100)}%` }} /></li>))}</ul>
      <div className="border-t border-linha pt-3"><Dados itens={[
        [`Custo total`, <b key="c">{dinheiro(preco.custo)}</b>],
        preco.desconto > 0 ? ["Preço sem desconto", dinheiro(preco.precoBase)] : ["", null],
        preco.desconto > 0 ? ["Desconto", `− ${dinheiro(preco.desconto)}`] : ["", null],
        [`Impostos e taxas (${pct(impostosPct)})`, dinheiro(preco.impostos)],
      ]} /></div>
      <div className="flex items-end justify-between border-t border-linha pt-3"><span className="font-medium">Preço final</span><span className="num text-3xl font-semibold tracking-tight">{dinheiro(preco.precoFinal)}</span></div>
      <div className={`grid grid-cols-3 gap-2 rounded-md p-3 text-center ${preco.lucro < 0 ? "bg-vermelho-claro" : "bg-marca-clara"}`}>
        {([["Lucro", dinheiro(preco.lucro)], ["Margem", pct(preco.margemPct)], ["Markup", pct(preco.markupPct, 0)]] as const).map(([n, v]) => <div key={n}><p className="text-[13px] text-suave">{n}</p><p className="num font-semibold">{v}</p></div>)}
      </div>
      <p className="dica">Margem é o lucro sobre o preço. Markup é quanto o preço passa do custo.</p>
    </div>
  );
}
