"use client";
import Link from "next/link";
import { useState } from "react";
import { acaoEntrar } from "@/acoes/acesso";
import { Formulario } from "@/componentes/formulario";
import { Campo } from "@/componentes/ui";
export function Entrar() {
  const [codigo, setCodigo] = useState(false);
  return (
    <Formulario acao={acaoEntrar} botao="Entrar" classeBotao="botao botao-grande w-full" className="space-y-4" aoConcluir={(r) => r.valores?.codigo && setCodigo(true)}>
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      {codigo && <Campo rotulo="Código de verificação" name="codigo" inputMode="numeric" autoComplete="one-time-code" autoFocus required dica="Os 6 números do aplicativo autenticador." />}
      <Link className="link inline-block text-sm" href="/recuperar">Esqueci a senha</Link>
    </Formulario>
  );
}
