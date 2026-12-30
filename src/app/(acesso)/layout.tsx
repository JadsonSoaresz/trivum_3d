import Link from "next/link";
import { Marca } from "@/componentes/menu";
export default function Acesso({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-tinta">
      <div className="px-6 py-5 text-white"><Marca /></div>
      <main className="flex flex-1 items-start justify-center px-4 pt-[6vh] pb-10"><div className="w-full max-w-md rounded-xl bg-white p-6 sm:p-8">{children}</div></main>
      <p className="pb-6 text-center text-sm text-white/70"><Link href="/privacidade" className="underline underline-offset-2">Como os dados são usados</Link></p>
    </div>
  );
}
