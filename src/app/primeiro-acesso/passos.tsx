"use client";
import { useState } from "react";
import { acaoConfigurada } from "@/acoes/configuracoes";
import { CustosForm, EmpresaForm } from "@/componentes/config-forms";
import { Envio } from "@/componentes/envio";
import { Formulario } from "@/componentes/formulario";
import { ImpressoraForm } from "@/componentes/impressora-form";
import { MaterialForm } from "@/componentes/material-form";
const PASSOS = ["Empresa", "Custos", "Impressora", "Filamento"];
export function Passos({ e, inicio }: { e: any; inicio: number }) {
  const [p, setP] = useState(inicio);
  const seguir = () => { setP((x) => x + 1); window.scrollTo(0, 0); };
  return <><ol className="mb-6 grid grid-cols-4 gap-1.5">{PASSOS.map((n, i) => <li key={n} aria-current={i === p ? "step" : undefined} className={`border-t-4 pt-1.5 text-sm ${i <= p ? "border-marca" : "border-linha text-suave"} ${i === p ? "font-semibold" : ""}`}>{n}</li>)}</ol>
    <div className="cartao">
      {p === 0 && <><h2>Sua empresa</h2><p className="mb-4 text-suave">Estes dados saem no PDF do orçamento.</p><div className="mb-4"><Envio finalidade="logo" aceita=".png,.jpg,.jpeg" texto={e.logo_arquivo_id ? "Trocar logo" : "Enviar logo"} /></div><EmpresaForm e={e} botao="Continuar" aoConcluir={seguir} /></>}
      {p === 1 && <><h2>Seus custos</h2><p className="mb-4 text-suave">Deixamos valores de exemplo. Ajuste o que souber; dá para mudar depois.</p><CustosForm e={e} botao="Continuar" aoConcluir={seguir} /></>}
      {p === 2 && <><h2>Primeira impressora</h2><p className="mb-4 text-suave">O valor e a vida útil definem quanto custa cada hora de máquina.</p><ImpressoraForm ficar botao="Continuar" aoCriar={seguir} /></>}
      {p === 3 && <><h2>Primeiro filamento</h2><p className="mb-4 text-suave">O preço pago define o custo por grama.</p><MaterialForm botao="Continuar" aoCriar={seguir} /></>}
      {p >= 4 && <><h2>Tudo pronto</h2><p className="mb-4">Agora é só abrir Orçamentos e fazer o primeiro.</p><Formulario acao={acaoConfigurada} botao="Ir para o painel" classeBotao="botao botao-grande" /></>}
    </div>
    {p < 4 && <div className="mt-4 flex justify-between">{p > 0 ? <button className="botao-texto" onClick={() => setP(p - 1)}>Voltar</button> : <span />}<button className="botao-texto" onClick={seguir}>Pular esta etapa</button></div>}</>;
}
