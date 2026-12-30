"use client";
import Link from "next/link";
import { useState } from "react";
import { acaoRecuperar } from "@/acoes/acesso";
import { Formulario } from "@/componentes/formulario";
import { Campo } from "@/componentes/ui";
export default function Pagina() {
  const [enviado, setEnviado] = useState(false);
  if (enviado) return <><h1>Confira seu e-mail</h1><p className="mt-3">Se o endereço tiver cadastro, você recebe um link para criar outra senha. Ele vale por 1 hora.</p><p className="mt-6"><Link className="link" href="/entrar">Voltar para entrar</Link></p></>;
  return (
    <>
      <h1>Recuperar senha</h1><p className="mt-1 mb-5 text-suave">Enviamos um link para você criar outra.</p>
      <Formulario acao={acaoRecuperar} botao="Enviar link" classeBotao="botao botao-grande w-full" aoConcluir={() => setEnviado(true)}><Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required /></Formulario>
      <p className="mt-6"><Link className="link" href="/entrar">Voltar para entrar</Link></p>
    </>
  );
}
