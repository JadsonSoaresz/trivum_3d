import QRCode from "qrcode";
import { acaoAtivarTotp, acaoDesativarTotp, acaoIniciarTotp, acaoTrocarSenha } from "@/acoes/configuracoes";
import { Formulario } from "@/componentes/formulario";
import { Campo, Titulo } from "@/componentes/ui";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Minha conta" };
export default async function Conta() {
  const { s, ler } = await pagina();
  const seg = s.totpAtivo ? null : (await ler((tx) => tx.um("select totp_segredo from usuario where id = $1", [s.usuarioId])))?.totp_segredo;
  const qr = seg && (await QRCode.toDataURL(`otpauth://totp/Trivum%203D:${encodeURIComponent(s.email)}?secret=${seg}&issuer=Trivum%203D`, { margin: 1, width: 200 }));
  return <><Titulo sub={s.email}>{s.nome}</Titulo><div className="grid items-start gap-5 md:grid-cols-2">
    <section className="cartao"><h2 className="mb-4">Trocar senha</h2><Formulario acao={acaoTrocarSenha} limpar botao="Trocar senha" className="space-y-3.5"><Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required /><Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" minLength={8} required dica="Pelo menos 8 caracteres." /></Formulario></section>
    <section className="cartao"><h2 className="mb-1">Verificação em duas etapas</h2>{s.totpAtivo ? <><p className="mb-4 text-suave">Ativa. Ao entrar, o sistema pede o código do aplicativo.</p><Formulario acao={acaoDesativarTotp} botao="Desativar" classeBotao="botao-perigo"><Campo rotulo="Confirme sua senha" name="senha" type="password" autoComplete="current-password" required /></Formulario></> :
      !qr ? <><p className="mb-4 text-suave">Além da senha, pede um código do seu celular para entrar.</p><Formulario acao={acaoIniciarTotp} botao="Configurar" classeBotao="botao-claro" /></> :
        <><p className="mb-3 text-suave">Leia o QR code com um aplicativo autenticador e digite o código que ele mostrar.</p><img src={qr} alt="QR code para o aplicativo autenticador" width={200} height={200} /><p className="dica mb-3 break-all">Ou digite a chave: {seg}</p><Formulario acao={acaoAtivarTotp} botao="Ativar"><Campo rotulo="Código de 6 números" name="codigo" inputMode="numeric" autoComplete="one-time-code" required /></Formulario></>}</section>
  </div></>;
}
