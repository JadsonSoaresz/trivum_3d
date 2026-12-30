/** Cria uma empresa de exemplo com movimento. Rode com o sistema fechado: npm run demo */
import { banco, comoServidor, naEmpresa } from "../src/lib/db";
import { hojeISO, somarDias } from "../src/lib/formato";
import { cadastrarEmpresa } from "../src/lib/servicos/conta";
import { criarCarreteis } from "../src/lib/servicos/estoque";
import * as orc from "../src/lib/servicos/orcamentos";
import * as prod from "../src/lib/servicos/producao";
import { receber } from "../src/lib/servicos/financeiro";

const SENHA = "demo1234";
async function main() {
  const b = await banco(), hoje = hojeISO();
  if (await comoServidor((tx) => tx.um("select 1 from usuario where email = 'dono@demo.local'"))) { console.log("A empresa de exemplo já existe. Entre com dono@demo.local"); return b.fechar(); }
  const ctx = await cadastrarEmpresa({ empresa: "Camada Certa (exemplo)", nome: "Dono Exemplo", email: "dono@demo.local", senha: SENHA });
  await naEmpresa(ctx, async (tx) => {
    await tx.q("update empresa set configurada = true, telefone = '(81) 3333-0000', email = 'contato@demo.local', endereco = 'Rua do Exemplo, 100'");
    const cli: string[] = [];
    for (const [n, t, tipo] of [["Ana Exemplo", "81900000001", "PF"], ["Loja Modelo", "81900000002", "PJ"], ["Bruno Exemplo", "81900000003", "PF"]]) cli.push((await tx.um("insert into cliente (nome, telefone, tipo) values ($1,$2,$3) returning id", [n, t, tipo]))!.id);
    const mat: string[] = [], car: string[] = [];
    for (const [tipo, cor, hex, preco, q] of [["PLA", "Preto", "#1d1d1f", 9500, 3], ["PLA", "Laranja", "#f07a1a", 10500, 1], ["PETG", "Azul", "#1c5fb8", 12000, 1]] as const) {
      const m = (await tx.um("insert into material (tipo, marca, cor, cor_hex, estoque_minimo_g) values ($1,'Marca A',$2,$3,300) returning id", [tipo, cor, hex]))!.id; mat.push(m);
      car.push((await criarCarreteis(tx, { materialId: m, lote: null, pesoG: 1000, taraG: 200, precoCentavos: preco, compradoEm: somarDias(hoje, -20), quantidade: q, lancarDespesa: true }))[0]);
    }
    const imp: string[] = [];
    for (const [n, marca, modelo, valor, horas] of [["Impressora 1", "Bambu Lab", "P1S", 550000, 820], ["Impressora 2", "Creality", "Ender 3", 180000, 1900], ["Impressora 3", "Bambu Lab", "A1", 350000, 300]] as const) {
      const id = (await tx.um("insert into impressora (nome, marca, modelo, volume_x, volume_y, volume_z, valor_centavos, minutos_iniciais, minutos_totais) values ($1,$2,$3,256,256,256,$4,$5,$5) returning id", [n, marca, modelo, valor, horas * 60]))!.id; imp.push(id);
      await tx.q("insert into bico (impressora_id, diametro) values ($1,0.4)", [id]);
      await tx.q("insert into manutencao_plano (impressora_id, item, intervalo_horas, minutos_base) values ($1,'Lubrificar os eixos',300,$2)", [id, n === "Impressora 2" ? 1500 * 60 : horas * 60]);
    }
    await tx.q("update impressora set status = 'manutencao' where id = $1", [imp[2]]);
    const item = (descricao: string, quantidade: number, m: number, i: number, pecasPorMesa: number, tempoMin: number, pesoG: number) => ({ descricao, quantidade, materialId: mat[m], impressoraId: imp[i], modo: "peca" as const, pecasPorMesa, tempoMin, pesoG, maoObraMin: 45, fotoId: null });
    const novo = (c: number, itens: orc.ItemOrcamento[], extra: Partial<orc.EntradaOrcamento> = {}) => orc.salvar(tx, null, { clienteId: cli[c], validade: somarDias(hoje, 7), prazoDias: 7, margemPct: 40, precoManual: null, descontoPct: 0, extras: { modelagem: 0, pintura: 0, acabamento: 0, embalagem: 1000, frete: 0 }, condicoes: "50% de sinal na aprovação e saldo na entrega.", observacoes: null, itens, ...extra });
    const vender = async (o: { id: string; preco: { precoFinal: number } }, prazo: number) => { await orc.enviar(tx, o.id); return orc.aprovar(tx, o.id, { prazo: somarDias(hoje, prazo), responsavelId: ctx.usuarioId, condicao: { sinal: Math.round(o.preco.precoFinal / 2), parcelas: 1, vencimento: somarDias(hoje, prazo) } }); };
    const jobs = (p: string) => tx.q("select t.id, i.material_id from trabalho t join pedido_item i on i.id = t.pedido_item_id where i.pedido_id = $1 and t.status = 'fila' order by t.ordem", [p]);
    const sinal = async (p: string) => { const g = (await tx.um("select id, valor_centavos from pagamento where pedido_id = $1 and descricao = 'Sinal'", [p]))!; await receber(tx, g.id, { valor: g.valor_centavos, data: hoje, forma: "pix", taxa: 0 }); };

    const a = await vender(await novo(0, [item("Suporte de fone", 4, 0, 0, 2, 95, 62)]), 1); await sinal(a.id);
    for (const t of await jobs(a.id)) { await prod.iniciar(tx, t.id, car[0]); await prod.concluir(tx, t.id, { tempoMin: 200, pesoG: 128 }); }
    const b2 = await vender(await novo(1, [item("Chaveiro da loja", 60, 1, 0, 20, 14, 6), item("Placa de balcão", 2, 0, 1, 1, 260, 140)]), 6); await sinal(b2.id);
    const js = await jobs(b2.id);
    await prod.iniciar(tx, js[0].id, car[1]);
    await prod.falhar(tx, js[0].id, { motivo: "descolou", tempoMin: 70, pesoG: 35, pecasBoas: 0, observacao: null, impressoraComErro: false });
    const [primeiro] = await jobs(b2.id);
    await prod.iniciar(tx, primeiro.id, car[1]);
    await tx.q("update trabalho set iniciado_em = now() - interval '110 minutes' where id = $1", [primeiro.id]);
    const c = await vender(await novo(2, [item("Caixa para eletrônica", 6, 2, 1, 2, 180, 210)]), 9);
    await tx.q("update pagamento set vencimento = hoje() - 3 where pedido_id = $1 and descricao = 'Sinal'", [c.id]);
    const e = await novo(1, [item("Expositor de óculos", 8, 0, 1, 1, 330, 190)]); await orc.enviar(tx, e.id);
    await tx.q("update orcamento set enviado_em = now() - interval '5 days' where id = $1", [e.id]);
    await novo(0, [item("Vaso decorativo", 1, 1, 0, 1, 420, 230)]);
    await tx.q("insert into despesa (descricao, categoria, tipo, valor_centavos, vencimento, pago_em) values ('Internet','Internet e telefone','fixa',9990,$1,$1), ('Contador','Contabilidade','fixa',15000,$2,null)", [hoje, somarDias(hoje, 5)]);
  });
  await b.fechar();
  console.log(`Empresa de exemplo criada. Entre com dono@demo.local e a senha ${SENHA}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
