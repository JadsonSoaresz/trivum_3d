import Link from "next/link";
import { acaoCadastrar } from "@/acoes/acesso";
import { Formulario } from "@/componentes/formulario";
import { Campo, Marcar } from "@/componentes/ui";
export const metadata = { title: "Cadastrar empresa" };
export default function Pagina() {
  return (
    <>
      <h1>Cadastre sua empresa</h1>
      <p className="mt-1 mb-5 text-suave">Depois você informa os custos e já faz o primeiro orçamento.</p>
      <Formulario acao={acaoCadastrar} botao="Criar conta" classeBotao="botao botao-grande w-full" className="space-y-4">
        <Campo rotulo="Nome da empresa" name="empresa" autoComplete="organization" required maxLength={120} />
        <Campo rotulo="Seu nome" name="nome" autoComplete="name" required maxLength={120} />
        <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required />
        <Campo rotulo="Senha" name="senha" type="password" autoComplete="new-password" minLength={8} required dica="Pelo menos 8 caracteres." />
        <Marcar name="privacidade" required>Li <Link className="link" href="/privacidade" target="_blank">como os dados são usados</Link></Marcar>
      </Formulario>
      <p className="mt-6 text-suave">Já tem conta? <Link className="link" href="/entrar">Entrar</Link></p>
    </>
  );
}
