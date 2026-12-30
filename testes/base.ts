import path from "node:path";
import { abrirEmbutido, migrar, naEmpresa, usarBanco, type Contexto, type Tx } from "@/lib/db";
import { cadastrarEmpresa } from "@/lib/servicos/conta";
import { criarCarreteis } from "@/lib/servicos/estoque";
import { hojeISO, somarDias } from "@/lib/formato";
import * as orc from "@/lib/servicos/orcamentos";
import type { EntradaOrcamento } from "@/lib/servicos/orcamentos";

export async function prepararBanco() {
  process.env.DADOS_DIR ??= path.join(process.cwd(), "node_modules/.cache/testes");
  if (process.env.TESTE_DATABASE_URL) {
    const { abrirPostgres } = await import("@/lib/db");
    const b = await abrirPostgres(process.env.TESTE_DATABASE_URL);
    await migrar(b);
    usarBanco(b);
    return b;
  }
  const b = await abrirEmbutido();
  await migrar(b);
  usarBanco(b);
  return b;
}

let n = 0;
/** Empresa com os números do exemplo do documento de requisitos. */
export async function novaEmpresa() {
  const ctx: Contexto = await cadastrarEmpresa({ empresa: "Teste", nome: "Dona", email: `u${Date.now()}-${++n}-${Math.random()}@teste.local`, senha: "senha-de-teste" });
  const rodar = <T>(fn: (tx: Tx) => Promise<T>) => naEmpresa(ctx, fn);
  const base = await rodar(async (tx) => {
    const cliente = (await tx.um("insert into cliente (nome, telefone) values ('Cliente', '81999990000') returning id"))!.id as string;
    const material = (await tx.um("insert into material (tipo, cor) values ('PLA','Preto') returning id"))!.id as string;
    const [carretel] = await criarCarreteis(tx, { materialId: material, lote: null, pesoG: 1000, taraG: 200, precoCentavos: 10000, compradoEm: hojeISO(), quantidade: 1, lancarDespesa: false });
    const impressora = (await tx.um("insert into impressora (nome, valor_centavos, vida_util_horas, manutencao_hora_centavos, potencia_w) values ('P1', 300000, 4000, 75, 150) returning id"))!.id as string;
    await tx.q("insert into bico (impressora_id, diametro) values ($1, 0.4)", [impressora]);
    return { cliente, material, carretel, impressora };
  });
  const entrada = (mudar: Partial<EntradaOrcamento> = {}): EntradaOrcamento => ({
    clienteId: base.cliente, validade: somarDias(hojeISO(), 7), prazoDias: 7, margemPct: 40, precoManual: null, descontoPct: 0,
    extras: { modelagem: 0, pintura: 0, acabamento: 0, embalagem: 1000, frete: 0 }, condicoes: "", observacoes: null,
    itens: [{ descricao: "Peça", quantidade: 10, materialId: base.material, impressoraId: base.impressora, modo: "peca", pecasPorMesa: 5, tempoMin: 240, pesoG: 80, maoObraMin: 120, fotoId: null }],
    ...mudar,
  });
  return { ctx, rodar, entrada, ...base };
}
export const condicao = { sinal: 0, parcelas: 1, vencimento: hojeISO() };

export type E = Awaited<ReturnType<typeof novaEmpresa>>;
export const aprovado = (e: E, mudar = {}, cond = condicao) =>
  e.rodar(async (tx) => {
    const o = await orc.salvar(tx, null, e.entrada(mudar));
    await orc.enviar(tx, o.id);
    return { orcamento: o.id, ...(await orc.aprovar(tx, o.id, { prazo: somarDias(hojeISO(), 7), responsavelId: null, condicao: cond })) };
  });
export const trabalhos = (e: E, pedido: string) =>
  e.rodar((tx) => tx.q("select t.* from trabalho t join pedido_item i on i.id = t.pedido_item_id where i.pedido_id = $1 order by t.ordem, t.criado_em", [pedido]));
export const saldo = (e: E) => e.rodar(async (tx) => (await tx.um("select saldo_g, reservado_g, disponivel_g from material_saldo where id = $1", [e.material]))!);
export const statusPedido = (e: E, id: string) => e.rodar(async (tx) => (await tx.um("select status from pedido where id = $1", [id]))!.status);

