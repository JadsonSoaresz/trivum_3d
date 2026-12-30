import Link from "next/link";
import { Titulo, Vazio } from "@/componentes/ui";
/** Sem impressora e material não há custo para calcular. */
export function FaltaBase({ impressora, material }: { impressora: boolean; material: boolean }) {
  return <><Titulo>Novo orçamento</Titulo><Vazio acao={<div className="flex flex-wrap justify-center gap-2">{impressora && <Link className="botao" href="/impressoras">Cadastrar impressora</Link>}{material && <Link className="botao" href="/estoque">Cadastrar filamento</Link>}</div>}>Para calcular o custo, o sistema precisa de {[impressora && "uma impressora", material && "um material com carretel"].filter(Boolean).join(" e ")}.</Vazio></>;
}
