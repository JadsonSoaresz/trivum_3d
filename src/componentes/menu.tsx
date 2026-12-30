"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ClipboardList, FileText, Layers, LayoutDashboard, LogOut, Menu as Icone, Package, Printer, Settings, UserRound, Users, Wallet, X } from "lucide-react";

const ICONES = { painel: LayoutDashboard, orcamentos: FileText, pedidos: ClipboardList, producao: Layers, impressoras: Printer, estoque: Package, clientes: Users, financeiro: Wallet, relatorios: BarChart3, configuracoes: Settings };
export type ItemMenu = { href: string; nome: string; icone: keyof typeof ICONES };

export function Marca() {
  return (
    <span className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><g fill="#57c7bd"><rect x="2" y="20" width="22" height="3.4" rx="1.2" /><rect x="4.5" y="15.3" width="17" height="3.4" rx="1.2" opacity=".85" /><rect x="7" y="10.6" width="12" height="3.4" rx="1.2" opacity=".7" /><rect x="9.5" y="5.9" width="7" height="3.4" rx="1.2" opacity=".55" /></g></svg>
      Trivum 3D
    </span>
  );
}

export function Menu({ itens, usuario, empresa, sair }: { itens: ItemMenu[]; usuario: string; empresa: string; sair: () => Promise<void> }) {
  const atual = usePathname();
  const [aberto, setAberto] = useState(false);
  useEffect(() => setAberto(false), [atual]);
  const ativo = (h: string) => (h === "/" ? atual === "/" : atual.startsWith(h));
  const lista = (
    <ul className="space-y-0.5">
      {itens.map((i) => { const I = ICONES[i.icone]; return (
        <li key={i.href}><Link href={i.href} aria-current={ativo(i.href) ? "page" : undefined}
          className="flex min-h-10 items-center gap-3 rounded-md px-3 text-white/75 hover:bg-white/8 hover:text-white aria-[current]:bg-white/12 aria-[current]:font-medium aria-[current]:text-white"><I size={18} />{i.nome}</Link></li>
      ); })}
    </ul>
  );
  const rodape = (
    <div className="border-t border-white/12 pt-3 text-sm">
      <Link href="/conta" className="flex items-center gap-3 rounded-md px-3 py-2 text-white/75 hover:bg-white/8 hover:text-white"><UserRound size={18} className="shrink-0" /><span className="min-w-0"><span className="block truncate text-white">{usuario}</span><span className="block truncate text-white/60">{empresa}</span></span></Link>
      <form action={sair}><button className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-white/75 hover:bg-white/8 hover:text-white"><LogOut size={18} />Sair</button></form>
    </div>
  );
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-6 overflow-y-auto bg-tinta p-4 text-white lg:flex">
        <Link href="/" className="px-2 pt-1"><Marca /></Link><nav className="flex-1" aria-label="Principal">{lista}</nav>{rodape}
      </aside>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-tinta pb-[env(safe-area-inset-bottom)] text-white lg:hidden" aria-label="Principal">
        {itens.slice(0, 4).map((i) => { const I = ICONES[i.icone]; return (
          <Link key={i.href} href={i.href} aria-current={ativo(i.href) ? "page" : undefined} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-white/70 aria-[current]:text-white"><I size={20} />{i.nome}</Link>
        ); })}
        <button onClick={() => setAberto(true)} aria-expanded={aberto} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-white/70"><Icone size={20} />Menu</button>
      </nav>
      {aberto && (
        <div className="fixed inset-0 z-40 flex flex-col gap-5 overflow-y-auto bg-tinta p-4 text-white lg:hidden" role="dialog" aria-label="Menu" onKeyDown={(e) => e.key === "Escape" && setAberto(false)}>
          <div className="flex items-center justify-between"><Marca /><button autoFocus aria-label="Fechar menu" className="p-2" onClick={() => setAberto(false)}><X /></button></div>
          <nav className="flex-1">{lista}</nav>{rodape}
        </div>
      )}
    </>
  );
}
