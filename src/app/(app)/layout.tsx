import { redirect } from "next/navigation";
import { acaoSair } from "@/acoes/acesso";
import { Menu, type ItemMenu } from "@/componentes/menu";
import { pagina } from "@/lib/sessao";

export default async function App({ children }: { children: React.ReactNode }) {
  const { s } = await pagina();
  if (!s.empresaConfigurada) redirect("/primeiro-acesso");
  const itens: ItemMenu[] = [
    { href: "/", nome: "Painel", icone: "painel" },
    { href: "/orcamentos", nome: "Orçamentos", icone: "orcamentos" },
    { href: "/pedidos", nome: "Pedidos", icone: "pedidos" },
    { href: "/producao", nome: "Produção", icone: "producao" },
    { href: "/impressoras", nome: "Impressoras", icone: "impressoras" },
    { href: "/estoque", nome: "Estoque", icone: "estoque" },
    { href: "/clientes", nome: "Clientes", icone: "clientes" },
    { href: "/financeiro", nome: "Financeiro", icone: "financeiro" },
    { href: "/relatorios", nome: "Relatórios", icone: "relatorios" },
    { href: "/configuracoes", nome: "Configurações", icone: "configuracoes" },
  ];
  return (
    <>
      <Menu itens={itens} usuario={s.nome} empresa={s.empresaNome} sair={acaoSair} />
      <main className="px-4 pt-5 pb-24 sm:px-6 lg:ml-60 lg:px-8 lg:pt-7 lg:pb-12"><div className="mx-auto max-w-[1240px]">{children}</div></main>
    </>
  );
}
