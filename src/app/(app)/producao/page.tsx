import Link from "next/link";
import { Filtros, Selo, Status, Titulo, Vazio } from "@/componentes/ui";
import { Atualizar } from "@/componentes/vivo";
import { dataHora, duracao, gramas } from "@/lib/formato";
import { MOTIVOS_FALHA, STATUS_TRABALHO } from "@/lib/rotulos";
import { carreteisAtivos } from "@/lib/servicos/estoque";
import { filaComPrevisao } from "@/lib/servicos/producao";
import { pagina } from "@/lib/sessao";
import { Fila, type Maquina } from "./fila";
export const metadata = { title: "Produção" };
export default async function Producao({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ler } = await pagina();
  const { ver } = await searchParams;
  const abas = <div className="mb-4"><Filtros base="/producao" param="ver" atual={ver} opcoes={[["", "Fila"], ["historico", "Concluídos"], ["falhas", "Falhas"]]} /></div>;
  if (ver === "historico" || ver === "falhas") {
    const ts = await ler((tx) => tx.q(`select t.*, i.descricao, p.id as pedido_id, p.numero, m.nome as impressora from trabalho t join pedido_item i on i.id = t.pedido_item_id join pedido p on p.id = i.pedido_id left join impressora m on m.id = t.impressora_id where t.status = $1 order by t.concluido_em desc limit 200`, [ver === "falhas" ? "falha" : "concluido"]));
    return <><Titulo>Produção</Titulo>{abas}{!ts.length ? <Vazio>{ver === "falhas" ? "Nenhuma falha registrada." : "Nenhum trabalho concluído ainda."}</Vazio> : <div className="cartao py-2!"><table className="tabela"><thead><tr><th>Peça</th><th>Impressora</th><th>{ver === "falhas" ? "Motivo" : "Status"}</th><th className="d">{ver === "falhas" ? "Perdido" : "Real"}</th>{ver !== "falhas" && <th className="d">Previsto</th>}<th>Quando</th></tr></thead><tbody>{ts.map((t) => (
      <tr key={t.id}><td data-l="Peça"><span>{t.pecas}× {t.descricao}<span className="block text-sm"><Link className="link" href={`/pedidos/${t.pedido_id}`}>Pedido {t.numero}</Link></span></span></td><td data-l="Impressora">{t.impressora}</td><td data-l={ver === "falhas" ? "Motivo" : "Status"}>{t.motivo_falha ? <span><Selo tom="vermelho">{MOTIVOS_FALHA[t.motivo_falha]}</Selo>{t.observacao && <span className="block text-sm text-suave">{t.observacao}</span>}</span> : <Status de={STATUS_TRABALHO} valor={t.status} />}</td><td className="d" data-l="Real">{gramas(t.peso_real_g)}, {duracao(t.tempo_real_min)}</td>{ver !== "falhas" && <td className="d" data-l="Previsto">{gramas(t.peso_previsto_g)}, {duracao(t.tempo_previsto_min)}</td>}<td data-l="Quando">{dataHora(t.concluido_em)}</td></tr>))}</tbody></table></div>}</>;
  }
  const d = await ler(async (tx) => ({
    fila: await filaComPrevisao(tx), carreteis: await carreteisAtivos(tx),
    maquinas: await tx.q<Maquina>(`select i.id, i.nome, i.status, i.carretel_id, concat_ws(' ', m.tipo, m.cor) || ' nº ' || c.numero as carretel, m.cor_hex, c.peso_atual_g from impressora i left join carretel c on c.id = i.carretel_id left join material m on m.id = c.material_id where i.arquivado_em is null order by i.nome`),
  }));
  const sem = d.fila.filter((t) => !t.impressora_id);
  const visiveis = d.maquinas.filter((m) => m.status !== "desativada" || d.fila.some((t) => t.impressora_id === m.id));
  return (
    <><Atualizar /><Titulo>Produção</Titulo>{abas}
      {!d.maquinas.length ? <Vazio acao={<Link className="botao" href="/impressoras">Cadastrar impressora</Link>}>Cadastre uma impressora para montar a fila.</Vazio> :
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{sem.length > 0 && <Fila maquina={null} trabalhos={sem} maquinas={d.maquinas} carreteis={d.carreteis} />}{visiveis.map((m) => <Fila key={m.id} maquina={m} trabalhos={d.fila.filter((t) => t.impressora_id === m.id)} maquinas={d.maquinas} carreteis={d.carreteis} />)}</div>}
    </>
  );
}
