import { afterAll, beforeAll, expect, it } from "vitest";
import { comoServidor, naEmpresa, type Banco } from "@/lib/db";
import * as ped from "@/lib/servicos/pedidos";
import * as prod from "@/lib/servicos/producao";
import * as fin from "@/lib/servicos/financeiro";
import * as est from "@/lib/servicos/estoque";
import * as imp from "@/lib/servicos/impressoras";
import * as cli from "@/lib/servicos/clientes";
import { entrar, lerSessao, pedirRecuperacao, redefinirSenha } from "@/lib/servicos/conta";
import { hojeISO } from "@/lib/formato";
import { aprovado, novaEmpresa, prepararBanco, saldo, statusPedido, trabalhos } from "./base";

let b: Banco;
beforeAll(async () => { b = await prepararBanco(); });
afterAll(() => b.fechar());

it("RN-10 e RN-11: preventiva zera só o item; trocar o bico guarda o anterior", async () => {
  const e = await novaEmpresa();
  await e.rodar(async (tx) => {
    await tx.q("update impressora set minutos_totais = 6000");
    await tx.q("update bico set minutos = 6000");
    const plano = (await tx.um("insert into manutencao_plano (impressora_id, item, intervalo_horas) values ($1,'Lubrificar',100) returning id", [e.impressora]))!.id;
    expect((await tx.um("select vencido from plano_situacao"))!.vencido).toBe(true);
    await imp.registrarManutencao(tx, e.impressora, { planoId: plano, data: hojeISO(), tipo: "preventiva", descricao: "Lubrificar", pecas: null, custo: 0, responsavel: null, lancarDespesa: false });
    expect(await tx.um("select vencido, horas_desde from plano_situacao")).toEqual({ vencido: false, horas_desde: 0 });
    await imp.trocarBico(tx, e.impressora, { diametro: 0.6, material: "Aço", data: hojeISO() });
    expect(await tx.q("select diametro, minutos, removido_em is null as atual from bico order by minutos")).toEqual([
      { diametro: 0.6, minutos: 0, atual: true }, { diametro: 0.4, minutos: 6000, atual: false }]);
    expect((await tx.um("select minutos_totais from impressora"))!.minutos_totais).toBe(6000);
  });
});

it("IMP-10: depois de 200 h, a manutenção real substitui a estimativa", async () => {
  const e = await novaEmpresa();
  await e.rodar(async (tx) => {
    const custo = async () => { const k = (await tx.um("select depreciacao_hora + manutencao_hora as h from impressora_custo"))!; return k.h; };
    expect(await custo()).toBeCloseTo(150);
    await tx.q("update impressora set minutos_totais = 12000");
    await tx.q("insert into manutencao (impressora_id, tipo, descricao, custo_centavos, minutos_na_data) values ($1,'corretiva','x',20000,0)", [e.impressora]);
    expect(await custo()).toBeCloseTo(175);
  });
});

it("RN-12: cancelar libera a reserva, mantém o gasto e derruba a cobrança aberta", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e);
  const [a] = await trabalhos(e, p.id);
  await e.rodar((tx) => prod.iniciar(tx, a.id, e.carretel));
  await expect(e.rodar((tx) => ped.cancelar(tx, p.id, "x"))).rejects.toThrow(/imprimindo/);
  await e.rodar((tx) => prod.concluir(tx, a.id, { tempoMin: 60, pesoG: 400 }));
  await e.rodar((tx) => ped.cancelar(tx, p.id, "Desistiu"));
  expect(await saldo(e)).toEqual({ saldo_g: 600, reservado_g: 0, disponivel_g: 600 });
  const r = await e.rodar((tx) => fin.resultado(tx, hojeISO(), hojeISO()));
  expect(r.faturamento).toBe(0);
  expect(r.custo).toBeCloseTo(4000 + 15 + 150);
  expect(await e.rodar((tx) => fin.saldoAberto(tx, p.id))).toBe(0);
});

it("RN-13 e RN-14: conferência, reprovação e entrega com saldo em aberto", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e);
  const imprimir = async () => {
    for (const t of await trabalhos(e, p.id)) if (t.status === "fila") {
      await e.rodar((tx) => prod.iniciar(tx, t.id, e.carretel));
      await e.rodar((tx) => prod.concluir(tx, t.id, { tempoMin: 60, pesoG: 10 }));
    }
  };
  await expect(e.rodar((tx) => ped.mudarStatus(tx, p.id, "acabamento"))).rejects.toThrow(/faltam peças/);
  await imprimir();
  expect(await statusPedido(e, p.id)).toBe("acabamento");
  await expect(e.rodar((tx) => ped.mudarStatus(tx, p.id, "pronto"))).rejects.toThrow(/Falta conferir/);
  const item = (await e.rodar((tx) => tx.um("select id from pedido_item where pedido_id = $1", [p.id])))!.id;
  await e.rodar((tx) => prod.conferir(tx, item, 9, 1));
  expect(await statusPedido(e, p.id)).toBe("producao");
  await imprimir();
  await expect(e.rodar((tx) => prod.conferir(tx, item, 2, 0))).rejects.toThrow(/Só há 1/);
  await e.rodar((tx) => prod.conferir(tx, item, 1, 0));
  await e.rodar((tx) => ped.mudarStatus(tx, p.id, "pronto"));
  const entrega = { tipo: "retirada", rastreio: null };
  expect((await e.rodar((tx) => ped.entregar(tx, p.id, { ...entrega, confirmarSaldo: false }))).confirmar).toMatch(/460,00/);
  expect(await statusPedido(e, p.id)).toBe("pronto");
  await e.rodar((tx) => ped.entregar(tx, p.id, { ...entrega, confirmarSaldo: true }));
  expect(await statusPedido(e, p.id)).toBe("entregue");
  expect(await e.rodar((tx) => fin.saldoAberto(tx, p.id))).toBe(46000);
});

it("RN-15: anonimizar apaga os dados pessoais e mantém o histórico", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e);
  await expect(e.rodar((tx) => cli.anonimizar(tx, e.cliente))).rejects.toThrow(/em andamento/);
  await e.rodar((tx) => ped.cancelar(tx, p.id, "x"));
  await e.rodar((tx) => cli.anonimizar(tx, e.cliente));
  expect(await e.rodar((tx) => tx.um("select nome, telefone from cliente"))).toEqual({ nome: "Cliente removido", telefone: null });
  expect((await e.rodar((tx) => tx.q("select 1 from pedido"))).length).toBe(1);
});

it("CLI-06: avisa telefone repetido e deixa continuar", async () => {
  const e = await novaEmpresa();
  const d = { tipo: "PF" as const, nome: "Outro", documento: null, telefone: "(81) 99999-0000", email: null, observacoes: null, preferencias: null };
  expect(await e.rodar((tx) => cli.salvarCliente(tx, null, d, false))).toMatchObject({ repetido: { nome: "Cliente", campo: "telefone" } });
  expect(await e.rodar((tx) => cli.salvarCliente(tx, null, d, true))).toHaveProperty("id");
});

it("EST-05: pesagem desconta o carretel vazio", async () => {
  const e = await novaEmpresa();
  expect(await e.rodar((tx) => est.pesar(tx, e.carretel, 950))).toEqual({ novo: 750, dif: -250 });
  await expect(e.rodar((tx) => est.pesar(tx, e.carretel, 150))).rejects.toThrow(/carretel vazio/);
});

it("RN-16: faturamento na aprovação, caixa no recebimento, recebimento parcial e despesa sem contagem dupla", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e);
  const mes = async () => (await e.rodar((tx) => fin.caixaMensal(tx))).at(-1)!;
  const res = () => e.rodar((tx) => fin.resultado(tx, hojeISO(), hojeISO()));
  expect(await res()).toMatchObject({ faturamento: 46000, impostos: 4600, lucro: expect.closeTo(18400) });
  expect((await mes()).entradas).toBe(0);
  const g = (await e.rodar((tx) => tx.um("select id from pagamento where pedido_id = $1", [p.id])))!.id;
  await e.rodar((tx) => fin.receber(tx, g, { valor: 10000, data: hojeISO(), forma: "pix", taxa: 100 }));
  expect((await mes()).entradas).toBe(9900);
  expect(await e.rodar((tx) => fin.saldoAberto(tx, p.id))).toBe(36000);
  await e.rodar(async (tx) => {
    await tx.q("insert into despesa (descricao, categoria, tipo, valor_centavos, vencimento, pago_em, ja_no_custo) values ('Aluguel','Aluguel','fixa',5000,hoje(),hoje(),false), ('PLA','Filamento','variavel',9000,hoje(),hoje(),true)");
  });
  expect((await res()).lucro).toBeCloseTo(13400);
  expect((await mes()).saidas).toBe(14000);
});

it("RNF-04: uma empresa não lê, não altera e não referencia dados de outra", async () => {
  const a = await novaEmpresa(), c = await novaEmpresa();
  await c.rodar(async (tx) => {
    expect(await tx.q("select 1 from cliente where id = $1", [a.cliente])).toEqual([]);
    expect(await tx.q("select 1 from material_saldo where id = $1", [a.material])).toEqual([]);
    expect(await tx.q("update cliente set nome = 'x' where id = $1 returning id", [a.cliente])).toEqual([]);
    expect((await tx.q("select 1 from empresa")).length).toBe(1);
  });
  await expect(c.rodar((tx) => tx.q("insert into orcamento (numero, cliente_id, validade, margem_pct, impostos_pct) values (9,$1,hoje(),1,1)", [a.cliente]))).rejects.toThrow(/foreign key/);
  await expect(c.rodar((tx) => tx.q("insert into cliente (empresa_id, nome) values ($1,'x')", [a.ctx.empresaId]))).rejects.toThrow(/row-level security/);
  await expect(c.rodar((tx) => tx.q("select * from sessao"))).rejects.toThrow(/permission denied/);
  expect(await naEmpresa({ empresaId: "00000000-0000-0000-0000-000000000000", usuarioId: null }, (tx) => tx.q("select 1 from cliente"))).toEqual([]);
});

it("RNF-13: auditoria guarda quem, quando e o valor anterior, e não pode ser apagada", async () => {
  const e = await novaEmpresa();
  const p = await aprovado(e);
  await e.rodar((tx) => ped.editar(tx, p.id, { prazo: "2030-01-01", prioridade: 3, responsavelId: e.ctx.usuarioId, observacoes: null }));
  const h = await e.rodar((tx) => tx.um("select valor_anterior, valor_novo, usuario_id from auditoria where registro_id = $1 and campo = 'prioridade' order by id desc", [p.id]));
  expect(h).toEqual({ valor_anterior: "1", valor_novo: "3", usuario_id: e.ctx.usuarioId });
  await expect(e.rodar((tx) => tx.q("delete from auditoria"))).rejects.toThrow(/permission denied/);
});

it("RNF-05: login, bloqueio por tentativas e recuperação de senha de uso único", async () => {
  const e = await novaEmpresa();
  const { email } = (await comoServidor((tx) => tx.um("select email from usuario where id = $1", [e.ctx.usuarioId])))!;
  const r = await entrar(email, "senha-de-teste", "", "a");
  expect((await lerSessao((r as any).token))?.empresaId).toBe(e.ctx.empresaId);
  const rec = await pedirRecuperacao(email);
  await redefinirSenha(rec!.token, "outra-senha-1");
  expect(await lerSessao((r as any).token)).toBeNull();
  await expect(redefinirSenha(rec!.token, "outra-senha-2")).rejects.toThrow(/já foi usado/);
  for (let i = 0; i < 8; i++) await expect(entrar(email, "errada", "", "b")).rejects.toThrow(/não conferem/);
  await expect(entrar(email, "outra-senha-1", "", "b")).rejects.toThrow(/Muitas tentativas/);
});
