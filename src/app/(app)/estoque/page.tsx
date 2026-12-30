import Link from "next/link";
import { Modal } from "@/componentes/formulario";
import { MaterialForm } from "@/componentes/material-form";
import { Cor, Selo, Titulo, Vazio } from "@/componentes/ui";
import { dinheiro, gramas } from "@/lib/formato";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Estoque" };
export default async function Estoque() {
  const { ler } = await pagina();
  const ms = await ler((tx) => tx.q(`select id, tipo, cor, marca, cor_hex, saldo_g, reservado_g, disponivel_g, estoque_minimo_g, carreteis, preco_kg_centavos from material_saldo where arquivado_em is null order by tipo, cor, marca`));
  const novo = <Modal botao="Novo material" classeBotao="botao" titulo="Novo material e carretel"><MaterialForm /></Modal>;
  return <><Titulo sub="Disponível é o que sobra depois de separar o filamento dos pedidos aprovados." acoes={ms.length > 0 && <><a className="botao-claro" href="/api/exportar/estoque">Baixar CSV</a>{novo}</>}>Estoque</Titulo>
    {!ms.length ? <Vazio acao={novo}>Cadastre o primeiro filamento. O preço pago entra no custo dos orçamentos.</Vazio> : <div className="cartao py-2!"><table className="tabela"><thead><tr><th>Material</th><th className="d">Carretéis</th><th className="d">Saldo</th><th className="d">Reservado</th><th className="d">Disponível</th><th className="d">Mínimo</th><th className="d">Preço por kg</th></tr></thead><tbody>{ms.map((m) => (
      <tr key={m.id}><td data-l="Material"><span className="flex items-center gap-2.5"><Cor hex={m.cor_hex} tamanho={24} /><Link className="link" href={`/estoque/${m.id}`}>{m.tipo} {m.cor}</Link><span className="text-suave">{m.marca}</span></span></td><td className="d" data-l="Carretéis">{m.carreteis}</td><td className="d" data-l="Saldo">{gramas(m.saldo_g)}</td><td className="d" data-l="Reservado">{gramas(m.reservado_g)}</td><td className="d" data-l="Disponível">{m.disponivel_g < 0 ? <Selo tom="vermelho">Faltam {gramas(-m.disponivel_g)}</Selo> : m.disponivel_g < m.estoque_minimo_g ? <Selo tom="ambar">{gramas(m.disponivel_g)}, baixo</Selo> : gramas(m.disponivel_g)}</td><td className="d" data-l="Mínimo">{gramas(m.estoque_minimo_g)}</td><td className="d" data-l="Preço por kg">{dinheiro(m.preco_kg_centavos)}</td></tr>))}</tbody></table></div>}</>;
}
