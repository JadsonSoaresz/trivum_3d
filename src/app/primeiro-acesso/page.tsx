import { redirect } from "next/navigation";
import { Marca } from "@/componentes/menu";
import { pagina } from "@/lib/sessao";
import { Passos } from "./passos";
export const metadata = { title: "Primeiro acesso" };
export default async function PrimeiroAcesso() {
  const { s, ler } = await pagina();
  if (s.empresaConfigurada) redirect("/");
  const d = await ler(async (tx) => ({ e: await tx.um("select * from empresa"), i: await tx.um("select 1 from impressora limit 1"), m: await tx.um("select 1 from material limit 1") }));
  return <div className="min-h-dvh"><header className="bg-tinta px-6 py-4 text-white"><Marca /></header><main className="mx-auto max-w-2xl px-4 py-8"><h1 className="mb-1">Vamos preparar o sistema</h1><p className="mb-6 text-suave">Quatro passos rápidos e você já pode fazer orçamentos.</p><Passos e={d.e} inicio={d.m ? 4 : d.i ? 3 : 0} /></main></div>;
}
