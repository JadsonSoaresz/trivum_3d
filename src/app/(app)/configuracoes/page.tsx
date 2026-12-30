import { acaoTirarLogo, acaoUsuario } from "@/acoes/configuracoes";
import { CustosForm, EmpresaForm, TextosForm } from "@/componentes/config-forms";
import { Envio } from "@/componentes/envio";
import { Formulario, Modal } from "@/componentes/formulario";
import { Campo, Grade, Marcar, Selo, Titulo } from "@/componentes/ui";
import { dataHora } from "@/lib/formato";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Configurações" };
const TABELAS: Record<string, string> = { empresa: "Custos padrão", usuario: "Usuário", orcamento: "Orçamento", pedido: "Pedido", carretel: "Carretel", impressora: "Impressora", trabalho: "Trabalho", pagamento: "Pagamento", despesa: "Despesa" };
const UsuarioForm = ({ u, eu }: { u?: any; eu?: boolean }) => <Formulario acao={acaoUsuario} ocultos={{ id: u?.id, ...(eu ? { ativo: "1" } : {}) }} botao="Salvar usuário"><Grade><Campo rotulo="Nome" name="nome" required defaultValue={u?.nome} /><Campo rotulo="E-mail" name="email" type="email" required defaultValue={u?.email} /><Campo rotulo={u ? "Nova senha" : "Senha inicial"} name="senha" type="password" autoComplete="new-password" minLength={8} required={!u} dica={u ? "Deixe vazio para manter a atual." : "Pelo menos 8 caracteres. A pessoa pode trocar depois."} /></Grade>{u && !eu && <div className="mt-3.5"><Marcar name="ativo" defaultChecked={u.ativo}>Pode entrar no sistema</Marcar></div>}</Formulario>;
export default async function Configuracoes() {
  const { s, ler } = await pagina();
  const d = await ler(async (tx) => ({ e: (await tx.um("select * from empresa"))!, us: await tx.q("select id, nome, email, ativo from usuario order by ativo desc, nome"), aud: await tx.q("select a.*, u.nome from auditoria a left join usuario u on u.id = a.usuario_id order by a.id desc limit 100") }));
  const { e } = d;
  return <><Titulo>Configurações</Titulo><div className="grid items-start gap-5 xl:grid-cols-2">
    <section className="cartao"><h2 className="mb-1">Custos padrão</h2><p className="mb-4 text-suave">Usados em todo orçamento novo. Os já enviados não mudam.</p><CustosForm e={e} /></section>
    <section className="cartao"><h2 className="mb-4">Empresa</h2><div className="mb-4 flex items-center gap-4">{e.logo_arquivo_id && <img src={`/api/arquivos/${e.logo_arquivo_id}`} alt="Logo da empresa" className="max-h-14 max-w-36 object-contain" />}<Envio finalidade="logo" aceita=".png,.jpg,.jpeg" texto={e.logo_arquivo_id ? "Trocar logo" : "Enviar logo"} />{e.logo_arquivo_id && <Formulario acao={acaoTirarLogo} botao="Tirar" classeBotao="botao-texto" />}</div><EmpresaForm e={e} /></section>
    <section className="cartao"><div className="mb-2 flex justify-between"><h2>Usuários</h2><Modal botao="Novo usuário" classeBotao="botao-texto" titulo="Novo usuário"><UsuarioForm /></Modal></div><p className="mb-3 text-suave">Todos usam o sistema inteiro. Um acesso por pessoa mostra quem fez cada mudança.</p><table className="tabela"><thead><tr><th>Nome</th><th /></tr></thead><tbody>{d.us.map((u) => <tr key={u.id}><td data-l="Nome"><span>{u.nome} {!u.ativo && <Selo>Sem acesso</Selo>}<span className="block text-sm text-suave">{u.email}</span></span></td><td className="d" data-l="Ações"><Modal botao="Editar" classeBotao="botao-texto" titulo="Editar usuário"><UsuarioForm u={u} eu={u.id === s.usuarioId} /></Modal></td></tr>)}</tbody></table>
</section>
    <section className="cartao"><h2 className="mb-4">Textos do orçamento</h2><TextosForm e={e} /></section>
    <details className="cartao xl:col-span-2"><summary className="font-semibold">Últimas mudanças no sistema</summary><table className="tabela mt-3"><thead><tr><th>Quando</th><th>Quem</th><th>Onde</th><th>Antes</th><th>Depois</th></tr></thead><tbody>{d.aud.map((a) => <tr key={a.id}><td data-l="Quando">{dataHora(a.criado_em)}</td><td data-l="Quem">{a.nome ?? "Sistema"}</td><td data-l="Onde">{TABELAS[a.tabela]}, {a.campo.replace(/_(centavos|id|em)$/, "").replace(/_/g, " ")}</td><td data-l="Antes">{a.valor_anterior ?? "–"}</td><td data-l="Depois">{a.valor_novo ?? "–"}</td></tr>)}</tbody></table><p className="dica mt-2">Valores em dinheiro aparecem em centavos.</p></details>
  </div></>;
}
