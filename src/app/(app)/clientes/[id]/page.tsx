import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { acaoAnonimizar, acaoArquivarCliente, acaoExcluirEndereco } from "@/acoes/clientes";
import { ClienteForm, EnderecoForm } from "@/componentes/cliente-form";
import { Formulario, Modal } from "@/componentes/formulario";
import { Dados, Selo, Status, Titulo } from "@/componentes/ui";
import { ehId } from "@/lib/campos";
import { data, dataHora, dinheiro, documento, telefone, whatsapp } from "@/lib/formato";
import { STATUS_ORCAMENTO, STATUS_PEDIDO } from "@/lib/rotulos";
import { registrarAcesso } from "@/lib/servicos/clientes";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Cliente" };
export default async function Cliente({ params }: { params: Promise<{ id: string }> }) {
  const { ler } = await pagina();
  const { id } = await params;
  if (!ehId(id)) notFound();
  const d = await ler(async (tx) => {
    const c = await tx.um("select * from cliente where id = $1", [id]);
    if (!c) return null;
    await registrarAcesso(tx, id, "abriu");
    return { c, enderecos: await tx.q("select * from cliente_endereco where cliente_id = $1 order by criado_em", [id]),
      pedidos: await tx.q("select id, numero, status, total_centavos, aprovado_em from pedido where cliente_id = $1 order by numero desc", [id]),
      orcamentos: await tx.q("select id, numero, status, preco_final_centavos, criado_em from orcamento where cliente_id = $1 order by numero desc", [id]),
      acessos: await tx.q("select a.acao, a.criado_em, u.nome from acesso_cliente a left join usuario u on u.id = a.usuario_id where cliente_id = $1 order by a.id desc limit 30", [id]) };
  });
  if (!d) notFound();
  const { c } = d;
  const validos = d.pedidos.filter((p) => p.status !== "cancelado"), gasto = validos.reduce((t, p) => t + p.total_centavos, 0);
  const wa = whatsapp(c.telefone), editar = !c.anonimizado_em;
  return (
    <>
      <Titulo sub={<>{c.arquivado_em && <Selo>Arquivado</Selo>} {telefone(c.telefone)}</>} acoes={<>
        {wa && <a className="botao-claro" href={wa} target="_blank" rel="noopener"><MessageCircle size={17} />WhatsApp</a>}
        {editar && <Modal botao="Editar" titulo="Editar cliente"><ClienteForm cliente={c} /></Modal>}
        {!c.arquivado_em && <Link className="botao" href={`/orcamentos/novo?cliente=${id}`}>Novo orçamento</Link>}</>}>{c.nome}</Titulo>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <section className="cartao"><h2 className="mb-2">Pedidos</h2>{!d.pedidos.length ? <p className="text-suave">Nenhum pedido ainda.</p> : <table className="tabela"><thead><tr><th>Número</th><th>Status</th><th>Aprovado em</th><th className="d">Total</th></tr></thead><tbody>{d.pedidos.map((p) => <tr key={p.id}><td data-l="Número"><Link className="link" href={`/pedidos/${p.id}`}>Pedido {p.numero}</Link></td><td data-l="Status"><Status de={STATUS_PEDIDO} valor={p.status} /></td><td data-l="Aprovado em">{data(p.aprovado_em)}</td><td data-l="Total" className="d">{dinheiro(p.total_centavos)}</td></tr>)}</tbody></table>}</section>
          <section className="cartao"><h2 className="mb-2">Orçamentos</h2>{!d.orcamentos.length ? <p className="text-suave">Nenhum orçamento ainda.</p> : <table className="tabela"><thead><tr><th>Número</th><th>Status</th><th>Criado em</th><th className="d">Total</th></tr></thead><tbody>{d.orcamentos.map((o) => <tr key={o.id}><td data-l="Número"><Link className="link" href={`/orcamentos/${o.id}`}>Orçamento {o.numero}</Link></td><td data-l="Status"><Status de={STATUS_ORCAMENTO} valor={o.status} /></td><td data-l="Criado em">{data(o.criado_em)}</td><td data-l="Total" className="d">{dinheiro(o.preco_final_centavos)}</td></tr>)}</tbody></table>}</section>
        </div>
        <div className="space-y-5">
          <section className="cartao"><h2 className="mb-3">Resumo</h2><Dados itens={[["Total gasto", dinheiro(gasto)], ["Ticket médio", validos.length ? dinheiro(gasto / validos.length) : "–"], ["Última compra", data(validos[0]?.aprovado_em)], [c.tipo === "PF" ? "CPF" : "CNPJ", documento(c.documento)], ["E-mail", c.email]]} />
            {c.preferencias && <p className="mt-3"><span className="text-suave">Preferências: </span>{c.preferencias}</p>}{c.observacoes && <p className="mt-2 whitespace-pre-line"><span className="text-suave">Observações: </span>{c.observacoes}</p>}</section>
          <section className="cartao"><div className="mb-2 flex items-center justify-between"><h2>Endereços</h2>{editar && <Modal botao="Incluir" classeBotao="botao-texto" titulo="Novo endereço"><EnderecoForm clienteId={id} /></Modal>}</div>
            {!d.enderecos.length ? <p className="text-suave">Nenhum endereço.</p> : <ul className="space-y-3">{d.enderecos.map((e) => <li key={e.id}><b className="font-medium">{e.apelido || "Endereço"}</b><p>{[e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ")}<br />{[e.bairro, `${e.cidade}/${e.uf}`, e.cep].filter(Boolean).join(", ")}</p>{editar && <Formulario acao={acaoExcluirEndereco} ocultos={{ id: e.id }} botao="Remover" classeBotao="botao-texto -ml-1.5" />}</li>)}</ul>}</section>
          {editar && <section className="cartao space-y-3"><h2>Dados pessoais</h2><div className="flex flex-wrap gap-2"><a className="botao-claro" href={`/api/clientes/${id}`}>Baixar cópia dos dados</a><Formulario acao={acaoArquivarCliente} ocultos={{ id }} botao={c.arquivado_em ? "Reativar" : "Arquivar"} classeBotao="botao-claro" />
            <Modal botao="Excluir dados" classeBotao="botao-perigo" titulo="Excluir dados pessoais"><p className="mb-4">Nome, documento, contatos e endereços de {c.nome} serão apagados e não voltam. Os pedidos continuam no histórico, sem identificar a pessoa.</p><Formulario acao={acaoAnonimizar} ocultos={{ id }} botao="Excluir dados pessoais" classeBotao="botao-perigo" /></Modal></div></section>}
          {d.acessos.length > 0 && <details className="cartao"><summary className="font-semibold">Quem acessou estes dados</summary><ul className="mt-3 space-y-1 text-sm">{d.acessos.map((a, i) => <li key={i}>{dataHora(a.criado_em)}: {a.nome ?? "Sistema"} {a.acao}</li>)}</ul></details>}
        </div>
      </div>
    </>
  );
}
