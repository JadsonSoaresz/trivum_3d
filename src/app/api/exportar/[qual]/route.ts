import type { NextRequest } from "next/server";
import { naEmpresa, type Tx } from "@/lib/db";
import { campoDinheiro, data, dinheiro, documento, hojeISO, numero, telefone } from "@/lib/formato";
import { pdfTabela } from "@/lib/pdf";
import { FORMAS, STATUS_ORCAMENTO, STATUS_PEDIDO } from "@/lib/rotulos";
import { resultado } from "@/lib/servicos/financeiro";
import { sessaoAtual } from "@/lib/sessao";

type Tipo = "texto" | "data" | "dinheiro" | "numero";
type Lista = { titulo: string; periodo?: boolean; colunas: [string, string, Tipo?, number?][]; ler: (tx: Tx, de: string, ate: string) => Promise<any[]> };
const dia = (c: string) => `(${c} at time zone 'America/Sao_Paulo')::date`;

const LISTAS: Record<string, Lista> = {
  clientes: { titulo: "Clientes", colunas: [["nome", "Nome", "texto", 2], ["documento", "CPF ou CNPJ", "texto", 1.4], ["telefone", "Telefone", "texto", 1.2], ["email", "E-mail", "texto", 1.8], ["pedidos", "Pedidos", "numero"], ["gasto", "Total gasto", "dinheiro"]],
    ler: async (tx) => (await tx.q("select c.nome, c.documento, c.telefone, c.email, count(p.id)::int as pedidos, coalesce(sum(p.total_centavos),0) as gasto from cliente c left join pedido p on p.cliente_id = c.id and p.status <> 'cancelado' where c.arquivado_em is null group by c.id order by c.nome")).map((c) => ({ ...c, documento: documento(c.documento), telefone: telefone(c.telefone) })) },
  orcamentos: { titulo: "Orçamentos", periodo: true, colunas: [["numero", "Número", "numero"], ["criado", "Criado em", "data"], ["nome", "Cliente", "texto", 2], ["status", "Status"], ["validade", "Validade", "data"], ["total", "Total", "dinheiro"]],
    ler: async (tx, de, ate) => (await tx.q(`select o.numero, ${dia("o.criado_em")} as criado, c.nome, o.status, o.validade, o.preco_final_centavos as total from orcamento o join cliente c on c.id = o.cliente_id where ${dia("o.criado_em")} between $1 and $2 order by o.numero`, [de, ate])).map((o) => ({ ...o, status: STATUS_ORCAMENTO[o.status].nome })) },
  pedidos: { titulo: "Pedidos", periodo: true, colunas: [["numero", "Número", "numero"], ["aprovado", "Aprovado em", "data"], ["nome", "Cliente", "texto", 2], ["status", "Status"], ["prazo", "Prazo", "data"], ["total", "Total", "dinheiro"], ["recebido", "Recebido", "dinheiro"]],
    ler: async (tx, de, ate) => (await tx.q(`select p.numero, ${dia("p.aprovado_em")} as aprovado, c.nome, p.status, p.prazo, p.total_centavos as total, coalesce((select sum(valor_centavos) from pagamento where pedido_id = p.id and recebido_em is not null),0) as recebido from pedido p join cliente c on c.id = p.cliente_id where ${dia("p.aprovado_em")} between $1 and $2 order by p.numero`, [de, ate])).map((p) => ({ ...p, status: STATUS_PEDIDO[p.status].nome })) },
  estoque: { titulo: "Estoque de filamento", colunas: [["tipo", "Material"], ["cor", "Cor"], ["marca", "Marca"], ["saldo_g", "Saldo (g)", "numero"], ["reservado_g", "Reservado (g)", "numero"], ["disponivel_g", "Disponível (g)", "numero"], ["estoque_minimo_g", "Mínimo (g)", "numero"]],
    ler: (tx) => tx.q("select * from material_saldo where arquivado_em is null order by tipo, cor") },
  recebimentos: { titulo: "Contas a receber", periodo: true, colunas: [["vencimento", "Vencimento", "data"], ["numero", "Pedido", "numero"], ["nome", "Cliente", "texto", 2], ["descricao", "Descrição", "texto", 1.5], ["valor", "Valor", "dinheiro"], ["recebido_em", "Recebido em", "data"], ["forma", "Forma"], ["taxa", "Taxa", "dinheiro"]],
    ler: async (tx, de, ate) => (await tx.q("select g.vencimento, p.numero, c.nome, g.descricao, g.valor_centavos as valor, g.recebido_em, g.forma, g.taxa_centavos as taxa from pagamento g join pedido p on p.id = g.pedido_id join cliente c on c.id = p.cliente_id where not g.cancelado and g.vencimento between $1 and $2 order by g.vencimento", [de, ate])).map((g) => ({ ...g, forma: FORMAS[g.forma] ?? "" })) },
  despesas: { titulo: "Despesas", periodo: true, colunas: [["vencimento", "Vencimento", "data"], ["descricao", "Descrição", "texto", 2], ["categoria", "Categoria", "texto", 1.3], ["tipo", "Tipo"], ["valor", "Valor", "dinheiro"], ["pago_em", "Pago em", "data"]],
    ler: async (tx, de, ate) => (await tx.q("select *, valor_centavos as valor from despesa where vencimento between $1 and $2 order by vencimento", [de, ate])).map((d) => ({ ...d, tipo: d.tipo === "fixa" ? "Fixa" : "Variável" })) },
  resultado: { titulo: "Resultado por pedido", periodo: true, colunas: [["numero", "Pedido", "numero"], ["aprovado", "Aprovado em", "data"], ["nome", "Cliente", "texto", 2], ["faturado", "Faturamento", "dinheiro"], ["impostos", "Impostos e taxas", "dinheiro"], ["custo", "Custo", "dinheiro"], ["lucro", "Lucro", "dinheiro"]],
    ler: async (tx, de, ate) => {
      const ls = await tx.q(`select r.numero, ${dia("r.aprovado_em")} as aprovado, c.nome, r.faturado, r.impostos, r.custo, r.faturado - r.impostos - r.custo as lucro from pedido_resultado r join cliente c on c.id = r.cliente_id where ${dia("r.aprovado_em")} between $1 and $2 order by r.numero`, [de, ate]);
      const t = await resultado(tx, de, ate);
      return [...ls, { nome: "Despesas gerais", lucro: -t.despesas }, { nome: "Total", faturado: t.faturamento, impostos: t.impostos, custo: t.custo, lucro: t.lucro }];
    } },
};

const mostrar = (v: any, tipo: Tipo = "texto", csv: boolean) => {
  if (v == null) return "";
  if (tipo === "dinheiro") return csv ? campoDinheiro(Math.round(v)) : dinheiro(v);
  if (tipo === "data") return data(v);
  if (tipo === "numero") return csv ? String(v).replace(".", ",") : numero(v, 1);
  return String(v);
};
/** Aspas quando preciso, e apóstrofo no que a planilha leria como fórmula. */
const celula = (v: string, tipo: Tipo = "texto") => {
  const s = tipo === "texto" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ qual: string }> }) {
  const { qual } = await params;
  const l = Object.hasOwn(LISTAS, qual) ? LISTAS[qual] : null;
  const s = await sessaoAtual();
  if (!l) return new Response("Lista não encontrada.", { status: 404 });
  if (!s) return new Response("Sem acesso.", { status: 403 });
  const p = req.nextUrl.searchParams;
  const ok = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
  const de = ok(p.get("de")) ?? "2000-01-01", ate = ok(p.get("ate")) ?? "2999-12-31";
  const linhas = await naEmpresa(s, (tx) => l.ler(tx, de, ate));
  const nome = `${qual}-${hojeISO()}`;
  if (p.get("formato") === "pdf") {
    const pdf = await pdfTabela({
      titulo: l.titulo, sub: l.periodo && ok(p.get("de")) ? `${data(de)} a ${data(ate)}` : `Emitido em ${data(hojeISO())}`,
      colunas: l.colunas.map(([, n, t, peso]) => ({ nome: n, direita: t === "dinheiro" || t === "numero", peso })),
      linhas: linhas.map((x) => l.colunas.map(([k, , t]) => mostrar(x[k], t, false))),
    }, s.empresaNome);
    return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nome}.pdf"`, "Cache-Control": "no-store" } });
  }
  const csv = [l.colunas.map(([, n]) => celula(n)).join(";"), ...linhas.map((x) => l.colunas.map(([k, , t]) => celula(mostrar(x[k], t, true), t)).join(";"))].join("\r\n");
  return new Response("\ufeff" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.csv"`, "Cache-Control": "no-store" } });
}
