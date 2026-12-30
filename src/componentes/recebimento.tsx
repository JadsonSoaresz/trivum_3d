import { MessageCircle } from "lucide-react";
import { acaoDesfazerRecebimento, acaoReceber, acaoVencimento } from "@/acoes/pedidos";
import { campoDinheiro, data, dinheiro, hojeISO, whatsapp } from "@/lib/formato";
import { FORMAS } from "@/lib/rotulos";
import { Formulario, Modal } from "./formulario";
import { Campo, Decimal, Grade, Selecao, Selo } from "./ui";
export const SituacaoCobranca = ({ g }: { g: any }) => g.cancelado ? <Selo>Cancelada</Selo> : g.recebido_em ? <Selo tom="verde">Recebida em {data(g.recebido_em)}</Selo> : g.vencimento < hojeISO() ? <Selo tom="vermelho">Vencida</Selo> : <Selo tom="azul">Em aberto</Selo>;
export function AcoesCobranca({ g, empresa }: { g: any; empresa: string }) {
  if (g.cancelado) return null;
  if (g.recebido_em) return <Formulario acao={acaoDesfazerRecebimento} ocultos={{ id: g.id }} botao="Desfazer" classeBotao="botao-texto" />;
  const vencida = g.vencimento < hojeISO();
  const wa = whatsapp(g.telefone, `Olá, ${g.nome}! ${vencida ? `O pagamento de ${dinheiro(g.valor_centavos)} do pedido ${g.numero} venceu em ${data(g.vencimento)}.` : `Lembrando do pagamento de ${dinheiro(g.valor_centavos)} do pedido ${g.numero}, com vencimento em ${data(g.vencimento)}.`} Se já pagou, pode me enviar o comprovante? Obrigado! ${empresa}`);
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {wa && <a className="botao-texto" href={wa} target="_blank" rel="noopener"><MessageCircle size={15} />Cobrar</a>}
      <Modal botao="Mudar data" classeBotao="botao-texto" titulo="Mudar vencimento"><Formulario acao={acaoVencimento} ocultos={{ id: g.id }} botao="Salvar"><Campo rotulo="Novo vencimento" name="vencimento" type="date" required defaultValue={g.vencimento} /></Formulario></Modal>
      <Modal botao="Receber" classeBotao="botao-claro min-h-9! py-1!" titulo={`Receber ${g.descricao.toLowerCase()}`}><Formulario acao={acaoReceber} ocultos={{ id: g.id }} botao="Registrar recebimento"><Grade><Decimal rotulo="Valor recebido" sufixo="R$" name="valor" required defaultValue={campoDinheiro(g.valor_centavos)} dica="Se for menor, o restante continua em aberto." /><Campo rotulo="Data" name="data" type="date" max={hojeISO()} required defaultValue={hojeISO()} /><Selecao rotulo="Forma" name="forma" defaultValue="pix" opcoes={Object.entries(FORMAS)} /><Decimal rotulo="Taxa cobrada" sufixo="R$" name="taxa" placeholder="0,00" dica="O que a maquininha ou o banco descontou." /></Grade></Formulario></Modal>
    </span>
  );
}
