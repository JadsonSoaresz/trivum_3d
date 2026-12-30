import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrecisaConfirmar } from "../src/lib/erros";
import { type Banco } from "@/lib/db";
import * as orc from "@/lib/servicos/orcamentos";
import * as ped from "@/lib/servicos/pedidos";
import * as prod from "@/lib/servicos/producao";
import * as imp from "@/lib/servicos/impressoras";
import { alertas } from "@/lib/servicos/alertas";
import { hojeISO } from "@/lib/formato";
import { aprovado, condicao, novaEmpresa, prepararBanco, saldo, statusPedido, trabalhos } from "./base";

let b: Banco;
beforeAll(async () => { b = await prepararBanco(); });
afterAll(() => b.fechar());

it("o orçamento salvo no banco bate com o exemplo do documento (R$ 460,00)", async () => {
  const e = await novaEmpresa();
  const o = await e.rodar((tx) => orc.salvar(tx, null, e.entrada()));
  expect(o.preco.precoFinal).toBe(46000);
  expect(o.preco.custo).toBeCloseTo(23000);
});

it("RN-01: mudar o preço do filamento não altera orçamento enviado, e rascunho antigo pede conferência", async () => {
  const e = await novaEmpresa();
  const [enviado, rascunho] = await e.rodar(async (tx) => {
    const a = await orc.salvar(tx, null, e.entrada());
    await orc.enviar(tx, a.id);
    const r = await orc.salvar(tx, null, e.entrada());
    await tx.q("update carretel set preco_centavos = 20000");
    return [a.id, r.id];
  });
  const o = await e.rodar((tx) => tx.um("select o.preco_final_centavos, i.preco_kg_centavos from orcamento o join orcamento_item i on i.orcamento_id = o.id where o.id = $1", [enviado]));
  expect(o).toEqual({ preco_final_centavos: 46000, preco_kg_centavos: 10000 });
  await expect(e.rodar((tx) => orc.enviar(tx, rascunho))).rejects.toThrow(/custos mudaram/);
  const copia = await e.rodar((tx) => orc.duplicar(tx, enviado));
  expect(copia.preco.precoFinal).toBeGreaterThan(46000);
});

it("RN-02: orçamento vencido só é aprovado depois de revisado", async () => {
  const e = await novaEmpresa();
  const id = await e.rodar(async (tx) => {
    const o = await orc.salvar(tx, null, e.entrada());
    await orc.enviar(tx, o.id);
    await tx.q("update orcamento set validade = hoje() - 1 where id = $1", [o.id]);
    return o.id;
  });
  const aprovar = () => e.rodar((tx) => orc.aprovar(tx, id, { prazo: hojeISO(), responsavelId: null, condicao }));
  await expect(aprovar()).rejects.toThrow(/venceu/);
  await e.rodar(async (tx) => {
    await orc.revisar(tx, id);
    await orc.salvar(tx, id, (await orc.carregarEntrada(tx, id))!);
    await orc.enviar(tx, id);
  });
  expect((await aprovar()).numero).toBe(1);
});

it("RN-03: abaixo da margem mínima, a venda pede confirmação e nada fica gravado sem ela", async () => {
  const e = await novaEmpresa();
  const id = (await e.rodar((tx) => orc.salvar(tx, null, e.entrada({ precoManual: 26000 })))).id;
  await expect(e.rodar((tx) => orc.enviar(tx, id))).rejects.toThrow(PrecisaConfirmar);
  await expect(e.rodar((tx) => orc.salvar(tx, null, e.entrada({ precoManual: 26000 })).then((o) => orc.enviar(tx, o.id)))).rejects.toThrow(PrecisaConfirmar);
  expect(await e.rodar((tx) => tx.q("select status, liberado_por from orcamento"))).toEqual([{ status: "rascunho", liberado_por: null }]);
  await e.rodar((tx) => orc.enviar(tx, id, true));
  expect((await e.rodar((tx) => tx.um("select status, liberado_por from orcamento")))).toMatchObject({ status: "enviado", liberado_por: expect.any(String) });
  const direto = { clienteId: e.cliente, prazo: hojeISO(), prioridade: 1, responsavelId: null, observacoes: null, condicao,
    itens: [{ descricao: "X", quantidade: 1, imprimir: true, materialId: e.material, impressoraId: e.impressora, pecasPorMesa: 1, tempoPecaMin: 240, pesoPecaG: 80, precoCentavos: 100 }] };
  await expect(e.rodar((tx) => ped.criarDireto(tx, direto))).rejects.toThrow(/abaixo do mínimo/);
  expect((await e.rodar((tx) => ped.criarDireto(tx, direto, true))).numero).toBe(1);
});

it("RN-04 e RN-05: aprovar cria pedido, mesas, reserva e cobranças; faltar filamento só alerta", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e, {}, { sinal: 20000, parcelas: 3, vencimento: "2027-01-31" });
  expect(p.faltando).toEqual([]);
  expect((await trabalhos(e, p.id)).map((t) => t.pecas)).toEqual([5, 5]);
  expect(await saldo(e)).toEqual({ saldo_g: 1000, reservado_g: 800, disponivel_g: 200 });
  const g = await e.rodar((tx) => tx.q("select descricao, valor_centavos, vencimento from pagamento where pedido_id = $1 order by vencimento, descricao", [p.id]));
  expect(g.map((x) => x.valor_centavos)).toEqual([20000, 8666, 8666, 8668]);
  expect(g[2].vencimento).toBe("2027-02-28");
  const p2 = await aprovado(e);
  expect(p2.faltando[0].falta).toBe(600);
  expect((await e.rodar((tx) => alertas(tx))).some((a) => a.tipo === "Estoque" && a.grave)).toBe(true);
  await expect(e.rodar((tx) => orc.aprovar(tx, p2.orcamento, { prazo: hojeISO(), responsavelId: null, condicao }))).rejects.toThrow();
});

describe("produção", () => {
  it("RN-06, RN-07, RN-08: um trabalho por vez, máquina parada não recebe, concluir soma horas e baixa estoque", async () => {
    const e = await novaEmpresa();
    const p = await aprovado(e);
    const [a, c] = await trabalhos(e, p.id);
    await e.rodar((tx) => imp.mudarStatusImpressora(tx, e.impressora, "manutencao"));
    await expect(e.rodar((tx) => prod.iniciar(tx, a.id, e.carretel))).rejects.toThrow(/em manutenção/);
    await e.rodar((tx) => imp.mudarStatusImpressora(tx, e.impressora, "livre"));
    await e.rodar((tx) => prod.iniciar(tx, a.id, e.carretel));
    expect(await statusPedido(e, p.id)).toBe("producao");
    await expect(e.rodar((tx) => prod.iniciar(tx, c.id, e.carretel))).rejects.toThrow(/já tem um trabalho/);
    // O próprio banco impede, mesmo que a tela erre.
    await expect(e.rodar((tx) => tx.q("update trabalho set status = 'imprimindo' where id = $1", [c.id]))).rejects.toThrow(/trabalho_em_andamento/);
    await expect(e.rodar((tx) => imp.mudarStatusImpressora(tx, e.impressora, "livre"))).rejects.toThrow();
    await e.rodar((tx) => prod.pausar(tx, a.id));
    await e.rodar((tx) => prod.continuar(tx, a.id));
    await e.rodar((tx) => prod.concluir(tx, a.id, { tempoMin: 1200, pesoG: 420 }));
    const i = await e.rodar((tx) => tx.um("select i.status, i.minutos_totais, b.minutos from impressora i join bico b on b.impressora_id = i.id where i.id = $1", [e.impressora]));
    expect(i).toEqual({ status: "livre", minutos_totais: 1200, minutos: 1200 });
    expect(await saldo(e)).toEqual({ saldo_g: 580, reservado_g: 400, disponivel_g: 180 });
    const t = (await trabalhos(e, p.id))[0];
    // 420 g × 10 + 0,15 kW × 20 h × 100 + 20 h × 150
    expect(t.custo_real_centavos).toBeCloseTo(4200 + 300 + 3000);
  });

  it("RN-09: falha soma horas, vira perda, entra no custo e devolve só as peças ruins", async () => {
    const e = await novaEmpresa();
    const p = await aprovado(e);
    const [a] = await trabalhos(e, p.id);
    await e.rodar((tx) => prod.iniciar(tx, a.id, e.carretel));
    const r = await e.rodar((tx) => prod.falhar(tx, a.id, { motivo: "descolou", tempoMin: 60, pesoG: 100, pecasBoas: 2, observacao: null, impressoraComErro: true }));
    expect(r.pecas).toBe(3);
    const ts = await trabalhos(e, p.id);
    const volta = ts.find((t) => t.origem_id === a.id)!;
    expect(volta).toMatchObject({ status: "fila", pecas: 3, impressora_id: null, tempo_previsto_min: 720, peso_previsto_g: 240 });
    expect((await saldo(e)).reservado_g).toBe(640);
    const m = await e.rodar((tx) => tx.q("select tipo, gramas from movimento_estoque order by id"));
    expect(m).toEqual([{ tipo: "entrada", gramas: 1000 }, { tipo: "perda", gramas: -100 }]);
    const res = await e.rodar((tx) => tx.um("select gasto_falhas from pedido_resultado where id = $1", [p.id]));
    expect(res!.gasto_falhas).toBeCloseTo(1000 + 15 + 150);
    expect((await e.rodar((tx) => tx.um("select status, minutos_totais from impressora")))).toEqual({ status: "erro", minutos_totais: 60 });
  });

  it("consumo maior que o saldo zera o carretel e o extrato continua fechando", async () => {
    const e = await novaEmpresa();
    const p = await aprovado(e);
    const [a] = await trabalhos(e, p.id);
    await e.rodar((tx) => prod.iniciar(tx, a.id, e.carretel));
    expect((await e.rodar((tx) => prod.concluir(tx, a.id, { tempoMin: 10, pesoG: 1100 }))).faltou).toBe(100);
    expect((await saldo(e)).saldo_g).toBe(0);
    expect((await e.rodar((tx) => tx.um("select sum(gramas) as s from movimento_estoque")))!.s).toBe(0);
  });

  it("fila: redivide, reordena e prevê o término em sequência", async () => {
    const e = await novaEmpresa();
    const p = await aprovado(e);
    const item = (await e.rodar((tx) => tx.um("select id from pedido_item where pedido_id = $1", [p.id])))!.id;
    await e.rodar((tx) => prod.redividir(tx, item, 4));
    const ts = await trabalhos(e, p.id);
    expect(ts.map((t) => t.pecas)).toEqual([4, 4, 2]);
    await e.rodar((tx) => prod.ordenarFila(tx, e.impressora, [ts[2].id, ts[0].id, ts[1].id]));
    const agora = Date.now();
    const fila = await e.rodar((tx) => prod.filaComPrevisao(tx, agora));
    expect(fila.map((t) => t.pecas)).toEqual([2, 4, 4]);
    expect(fila.map((t) => (Date.parse(t.fim!) - agora) / 3600e3)).toEqual([8, 24, 40]);
    expect(prod.previsaoPedido(fila, p.id).fim).toBe(fila[2].fim);
  });
});

