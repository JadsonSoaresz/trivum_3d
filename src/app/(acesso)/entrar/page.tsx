import Link from "next/link";
import { redirect } from "next/navigation";
import { sessaoAtual } from "@/lib/sessao";
import { Entrar } from "./entrar";
export const metadata = { title: "Entrar" };
export default async function Pagina() {
  if (await sessaoAtual()) redirect("/");
  return <><h1 className="mb-5">Entrar</h1><Entrar /><p className="mt-6 text-suave">Ainda não usa? <Link className="link" href="/cadastrar">Cadastre sua empresa</Link></p></>;
}
