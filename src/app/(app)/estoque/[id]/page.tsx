import Link from "next/link";
import { notFound } from "next/navigation";
import { acaoArquivarCarretel, acaoPesar } from "@/acoes/estoque";
import { Formulario, Modal } from "@/componentes/formulario";
import { CarretelForm, MaterialForm } from "@/componentes/material-form";
import { Cor, Dados, Decimal, Selo, Titulo, Trilho } from "@/componentes/ui";
import { ehId } from "@/lib/campos";
import { data, dataHora, dinheiro, gramas } from "@/lib/formato";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Material" };
const MOV: Record<string, string> = { entrada: "Entrada", consumo: "Consumo", perda: "Perda em falha", ajuste: "Ajuste" };
export default async function Material({ params }: { params: Promise<{ id: string }> }) {
  const { ler } = await pagina();
  const { id } = await params;
  if (!ehId(id)) notFound();
  const d = await ler(async (tx) => { const m = await tx.um("select * from material_saldo where id = $1", [id]); return m && { m, cs: await tx.q("select c.*, i.nome as impressora from carretel c left join impressora i on i.carretel_id = c.id where c.material_id = $1 order by c.arquivado_em nulls first, c.numero", [id]),
    movs: await tx.q("select v.*, c.numero, u.nome, p.id as pedido_id, p.numero as pedido from movimento_estoque v join carretel c on c.id = v.carretel_id left join usuario u on u.id = v.usuario_id left join trabalho t on t.id = v.trabalho_id left join pedido_item i on i.id = t.pedido_item_id left join pedido p on p.id = i.pedido_id where c.material_id = $1 order by v.id desc limit 100", [id]) }; });
  if (!d) notFound();
  const { m } = d;
  return <><Titulo sub={m.marca} acoes={<><Modal botao="Editar" titulo="Editar material"><MaterialForm m={{ id: m.id, tipo: m.tipo, marca: m.marca, cor: m.cor, cor_hex: m.cor_hex, estoque_minimo_g: m.estoque_minimo_g }} /></Modal><Modal botao="Novo carretel" classeBotao="botao" titulo={`Novo carretel de ${m.tipo} ${m.cor}`}><CarretelForm material={id} /></Modal></>}><Cor hex={m.cor_hex} tamanho={26} /> {m.tipo} {m.cor}</Titulo>
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_20rem]"><div className="space-y-5">
      <section className="cartao"><h2 className="mb-2">Carretéis</h2><table className="tabela"><thead><tr><th>Número</th><th>Restante</th><th>Compra</th><th className="d">Preço</th><th /></tr></thead><tbody>{d.cs.map((c) => <tr key={c.id}><td data-l="Número"><span>Nº {c.numero} {c.arquivado_em && <Selo>Arquivado</Selo>}{c.impressora && <span className="block text-sm text-suave">na {c.impressora}</span>}</span></td><td data-l="Restante"><span className="block w-36"><Trilho valor={c.peso_atual_g} total={c.peso_inicial_g} rotulo="Filamento restante" /><span className="num text-sm">{gramas(c.peso_atual_g)} de {gramas(c.peso_inicial_g)}</span></span></td><td data-l="Compra">{data(c.comprado_em)}{c.lote && `, lote ${c.lote}`}</td><td className="d" data-l="Preço">{dinheiro(c.preco_centavos)}</td><td className="d" data-l="Ações">{!c.arquivado_em && <span className="flex justify-end gap-1"><Modal botao="Pesar" classeBotao="botao-claro min-h-9! py-1!" titulo={`Pesar carretel nº ${c.numero}`}><Formulario acao={acaoPesar} ocultos={{ id: c.id }} botao="Corrigir saldo"><Decimal rotulo="Peso na balança, com o carretel" sufixo="g" name="peso" required autoFocus dica={`O sistema desconta ${c.tara_g} g do carretel vazio. Saldo atual: ${gramas(c.peso_atual_g)}.`} /></Formulario></Modal><Formulario acao={acaoArquivarCarretel} ocultos={{ id: c.id }} botao="Arquivar" classeBotao="botao-texto" /></span>}</td></tr>)}</tbody></table></section>
      <section className="cartao"><h2 className="mb-2">Movimentos</h2><table className="tabela"><thead><tr><th>Quando</th><th>Tipo</th><th>Carretel</th><th className="d">Quantidade</th></tr></thead><tbody>{d.movs.map((v) => <tr key={v.id}><td data-l="Quando"><span>{dataHora(v.criado_em)}<span className="block text-sm text-suave">{v.nome}</span></span></td><td data-l="Tipo"><span>{MOV[v.tipo]}{v.pedido ? <span className="block text-sm"><Link className="link" href={`/pedidos/${v.pedido_id}`}>Pedido {v.pedido}</Link></span> : v.observacao && <span className="block text-sm text-suave">{v.observacao}</span>}</span></td><td data-l="Carretel">Nº {v.numero}</td><td className="d" data-l="Quantidade">{v.gramas > 0 ? "+" : "−"}{gramas(Math.abs(v.gramas))}</td></tr>)}</tbody></table></section></div>
      <section className="cartao"><h2 className="mb-3">Saldo</h2><Dados itens={[["Em estoque", gramas(m.saldo_g)], ["Reservado para pedidos", gramas(m.reservado_g)], ["Disponível", <b key="d" className={m.disponivel_g < 0 ? "text-vermelho" : ""}>{gramas(m.disponivel_g)}</b>], ["Mínimo", gramas(m.estoque_minimo_g)], ["Preço por kg", dinheiro(m.preco_kg_centavos)]]} /></section></div></>;
}
