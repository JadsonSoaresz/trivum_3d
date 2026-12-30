import { acaoRedefinir } from "@/acoes/acesso";
import { Formulario } from "@/componentes/formulario";
import { Campo } from "@/componentes/ui";
export const metadata = { title: "Nova senha", referrer: "no-referrer" as const };
export default async function Pagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <><h1 className="mb-5">Criar nova senha</h1><Formulario acao={acaoRedefinir} ocultos={{ token }} botao="Salvar senha" classeBotao="botao botao-grande w-full"><Campo rotulo="Nova senha" name="senha" type="password" autoComplete="new-password" minLength={8} required dica="Pelo menos 8 caracteres." /></Formulario></>;
}
