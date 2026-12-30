import { proximoNumero, type Tx } from "../db";
import { exigir, PrecisaConfirmar } from "../erros";
import { abaixoDoMinimo, calcularPreco, custoItem, porPeca, ratear, type CustosDia, type MedidaItem } from "../calculo";
import { hojeISO, somarDias } from "../formato";
import { gerarCobrancas, type Condicao } from "./financeiro";
import { gerarTrabalhos } from "./producao";

export const EXTRAS = ["modelagem", "pintura", "acabamento", "embalagem", "frete"] as const;
export type Extras = Record<(typeof EXTRAS)[number], number>;
export type ItemOrcamento = MedidaItem & { descricao: string; materialId: string; impressoraId: string; fotoId: string | null };
export type EntradaOrcamento = {
  clienteId: string; validade: string; prazoDias: number; margemPct: number; precoManual: number | null; descontoPct: number;
  extras: Extras; condicoes: string; observacoes: string | null; itens: ItemOrcamento[];
};

export type Dia = {
  empresa: Record<string, any>;
  materiais: { id: string; tipo: string; cor: string; marca: string; cor_hex: string; preco_kg_centavos: number | null; disponivel_g: number }[];
  impressoras: { id: string; nome: string; potencia_w: number; hora: number; status: string }[];
};

/** Preços e tarifas valendo agora. */
export async function custosDoDia(tx: Tx): Promise<Dia> {
  const empresa = (await tx.um(
    `select tarifa_kwh_centavos, hora_trabalho_centavos, margem_padrao, margem_minima, impostos_pct, reserva_falhas_pct,
       perda_filamento_pct, validade_dias, prazo_dias, texto_condicoes from empresa`))!;
  return {
    empresa,
    materiais: await tx.q("select id, tipo, cor, marca, cor_hex, preco_kg_centavos, disponivel_g from material_saldo where arquivado_em is null order by tipo, cor, marca"),
    impressoras: await tx.q(
      `select i.id, i.nome, i.potencia_w, k.depreciacao_hora + k.manutencao_hora as hora, i.status
       from impressora i join impressora_custo k on k.impressora_id = i.id where i.arquivado_em is null order by i.nome`),
  };
}

export function custosPara(dia: Dia, materialId: string, impressoraId: string): CustosDia {
  const m = dia.materiais.find((x) => x.id === materialId);
  const i = dia.impressoras.find((x) => x.id === impressoraId);
  exigir(m, "Escolha o material de cada item.");
  exigir(i, "Escolha a impressora de cada item.");
  exigir(m.preco_kg_centavos != null, `Cadastre um carretel de ${m.tipo} ${m.cor} para o sistema saber o preço do quilo.`);
  return {
    precoKg: m.preco_kg_centavos, potenciaW: i.potencia_w, tarifaKwh: dia.empresa.tarifa_kwh_centavos, maquinaHora: i.hora,
    horaTrabalho: dia.empresa.hora_trabalho_centavos, perdaPct: dia.empresa.perda_filamento_pct, reservaPct: dia.empresa.reserva_falhas_pct,
  };
}

function validar(d: EntradaOrcamento) {
  const n = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(d.validade), "Informe a validade.");
  exigir(d.validade >= hojeISO(), "A validade não pode estar no passado.");
  exigir(n(d.prazoDias, 0, 3650) && Number.isInteger(d.prazoDias), "Prazo de entrega inválido.");
  exigir(n(d.margemPct, 0, 99), "A margem precisa ficar entre 0% e 99%.");
  exigir(n(d.descontoPct, 0, 99.99), "O desconto precisa ficar entre 0% e 99%.");
  exigir(d.precoManual === null || (n(d.precoManual, 0, 1e9) && Number.isInteger(d.precoManual)), "Preço final inválido.");
  for (const e of EXTRAS) exigir(n(d.extras?.[e], 0, 1e9) && Number.isInteger(d.extras[e]), `Valor de ${e} inválido.`);
  exigir(Array.isArray(d.itens) && d.itens.length > 0 && d.itens.length <= 50, "Inclua de 1 a 50 itens.");
  exigir(String(d.condicoes ?? "").length <= 2000 && String(d.observacoes ?? "").length <= 2000, "Texto longo demais.");
  d.itens.forEach((i, k) => {
    const nome = i.descricao?.trim() || `Item ${k + 1}`;
    exigir(i.descricao?.trim() && i.descricao.length <= 300, `${nome}: escreva uma descrição.`);
    exigir(n(i.quantidade, 1, 100_000) && Number.isInteger(i.quantidade), `${nome}: quantidade inválida.`);
    exigir(i.modo === "peca" || i.modo === "mesa", `${nome}: escolha medida por peça ou por mesa.`);
    exigir(n(i.pecasPorMesa, 1, 10_000) && Number.isInteger(i.pecasPorMesa), `${nome}: peças por mesa inválido.`);
    exigir(n(i.tempoMin, 0.01, 600_000), `${nome}: informe o tempo de impressão, por exemplo 3h30.`);
    exigir(n(i.pesoG, 0.001, 1_000_000), `${nome}: informe o peso em gramas.`);
    exigir(n(i.maoObraMin, 0, 600_000), `${nome}: mão de obra inválida.`);
  });
}

function calcular(dia: Dia, d: EntradaOrcamento) {
  const itens = d.itens.map((i) => {
    const custos = custosPara(dia, i.materialId, i.impressoraId);
    return { ...i, custos, custo: custoItem(i, custos) };
  });
  const extras = EXTRAS.reduce((s, e) => s + d.extras[e], 0);
  const custo = itens.reduce((s, i) => s + i.custo.total, 0) + extras;
  exigir(d.precoManual !== null || d.margemPct + dia.empresa.impostos_pct < 100, "Margem e impostos somados precisam ficar abaixo de 100%.");
  const preco = calcularPreco({ custo, margemPct: d.margemPct, impostosPct: dia.empresa.impostos_pct, precoManual: d.precoManual, descontoPct: d.descontoPct });
  exigir(preco.precoBase <= 1e9, "O valor do orçamento é alto demais.");
  return {
    itens, preco, custo,
    custoFixo: extras + itens.reduce((s, i) => s + i.custo.maoObra, 0),
    partes: ratear(preco.precoBase, itens.map((i) => i.custo.total)),
  };
}

export async function salvar(tx: Tx, id: string | null, d: EntradaOrcamento) {
  validar(d);
  exigir(await tx.um("select 1 from cliente where id = $1 and arquivado_em is null", [d.clienteId]), "Escolha um cliente ativo.");
  const dia = await custosDoDia(tx);
  const c = calcular(dia, d);
  let numero: number;
  if (id) {
    const o = await tx.um("select status, numero from orcamento where id = $1 for update", [id]);
    exigir(o, "Orçamento não encontrado.");
    exigir(o.status === "rascunho", "Só dá para editar um rascunho. Use Revisar para reabrir o orçamento.");
    numero = o.numero;
  } else {
    numero = await proximoNumero(tx, "orcamento");
    id = (await tx.um<{ id: string }>(
      "insert into orcamento (numero, cliente_id, validade, margem_pct, impostos_pct) values ($1,$2,$3,$4,$5) returning id",
      [numero, d.clienteId, d.validade, d.margemPct, dia.empresa.impostos_pct]))!.id;
  }
  await tx.q(
    `update orcamento set cliente_id=$2, validade=$3, prazo_dias=$4, margem_pct=$5, impostos_pct=$6, preco_manual_centavos=$7, desconto_pct=$8,
       modelagem_centavos=$9, pintura_centavos=$10, acabamento_centavos=$11, embalagem_centavos=$12, frete_centavos=$13,
       custo_centavos=$14, custo_fixo_centavos=$15, preco_base_centavos=$16, preco_final_centavos=$17, margem_real_pct=$18,
       condicoes=$19, observacoes=$20, liberado_por=null where id=$1`,
    [id, d.clienteId, d.validade, d.prazoDias, d.margemPct, dia.empresa.impostos_pct, d.precoManual, d.descontoPct,
      ...EXTRAS.map((e) => d.extras[e]), c.custo, c.custoFixo, c.preco.precoBase, c.preco.precoFinal, c.preco.margemPct,
      d.condicoes, d.observacoes]);
  await tx.q("delete from orcamento_item where orcamento_id = $1", [id]);
  for (const [k, i] of c.itens.entries()) {
    if (i.fotoId) exigir(await tx.um("select 1 from arquivo where id = $1 and finalidade = 'foto'", [i.fotoId]), "Foto não encontrada. Envie de novo.");
    await tx.q(
      `insert into orcamento_item (orcamento_id, ordem, descricao, quantidade, material_id, impressora_id, modo, pecas_por_mesa, tempo_min, peso_g,
         mao_obra_min, foto_arquivo_id, preco_kg_centavos, potencia_w, tarifa_kwh_centavos, maquina_hora_centavos, hora_trabalho_centavos,
         perda_pct, reserva_pct, custo_centavos, preco_centavos)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [id, k, i.descricao.trim(), i.quantidade, i.materialId, i.impressoraId, i.modo, i.pecasPorMesa, i.tempoMin, i.pesoG, i.maoObraMin, i.fotoId,
        i.custos.precoKg, i.custos.potenciaW, i.custos.tarifaKwh, i.custos.maquinaHora, i.custos.horaTrabalho, i.custos.perdaPct, i.custos.reservaPct,
        i.custo.total, c.partes[k]]);
  }
  return { id, numero, preco: c.preco };
}

/** Lê um orçamento salvo no formato do editor. */
export async function carregarEntrada(tx: Tx, id: string): Promise<EntradaOrcamento | null> {
  const o = await tx.um("select * from orcamento where id = $1", [id]);
  if (!o) return null;
  const itens = await tx.q("select * from orcamento_item where orcamento_id = $1 order by ordem", [id]);
  return {
    clienteId: o.cliente_id, validade: o.validade, prazoDias: o.prazo_dias, margemPct: o.margem_pct, precoManual: o.preco_manual_centavos,
    descontoPct: o.desconto_pct, condicoes: o.condicoes, observacoes: o.observacoes,
    extras: Object.fromEntries(EXTRAS.map((e) => [e, o[`${e}_centavos`]])) as Extras,
    itens: itens.map((i) => ({
      descricao: i.descricao, quantidade: i.quantidade, materialId: i.material_id, impressoraId: i.impressora_id, modo: i.modo,
      pecasPorMesa: i.pecas_por_mesa, tempoMin: i.tempo_min, pesoG: i.peso_g, maoObraMin: i.mao_obra_min, fotoId: i.foto_arquivo_id,
    })),
  };
}

/** RN-02: passou da validade, vira vencido. */
export const vencerAntigos = (tx: Tx) =>
  tx.q("update orcamento set status = 'vencido' where status = 'enviado' and validade < hoje()");

async function travar(tx: Tx, id: string) {
  await vencerAntigos(tx);
  const o = await tx.um("select * from orcamento where id = $1 for update", [id]);
  exigir(o, "Orçamento não encontrado.");
  return o;
}

/** RN-03: abaixo da margem mínima, a venda pede confirmação. */
export function avisarMargem(margemPct: number, minima: number, confirmado: boolean) {
  if (!abaixoDoMinimo(margemPct, minima) || confirmado) return;
  const n = (v: number) => v.toFixed(1).replace(".", ",");
  throw new PrecisaConfirmar(`A margem desta venda é de ${n(margemPct)}%, abaixo do mínimo de ${n(minima)}% que você definiu.`);
}

/** RN-01: ao enviar, os custos ficam congelados. Se mudaram desde o rascunho, pede conferência antes. */
export async function enviar(tx: Tx, id: string, confirmado = false) {
  const o = await travar(tx, id);
  exigir(o.status === "rascunho", "Este orçamento já foi enviado.");
  exigir(o.validade >= hojeISO(), "A validade já passou. Edite o orçamento e escolha outra data.");
  const entrada = (await carregarEntrada(tx, id))!;
  const agora = calcular(await custosDoDia(tx), entrada);
  exigir(Math.abs(agora.custo - o.custo_centavos) < 0.5 && agora.preco.precoFinal === o.preco_final_centavos,
    "Os custos mudaram desde que este rascunho foi salvo. Abra em Editar, confira o valor novo e salve.");
  const { margem_minima } = (await tx.um("select margem_minima from empresa"))!;
  avisarMargem(o.margem_real_pct, margem_minima, confirmado);
  // Fica registrado quem confirmou a venda abaixo do mínimo.
  await tx.q(`update orcamento set status = 'enviado', enviado_em = now(), liberado_por = ${abaixoDoMinimo(o.margem_real_pct, margem_minima) ? "usuario_atual()" : "null"} where id = $1`, [id]);
}

/** Reabre para edição; ao salvar, os custos passam a ser os de hoje. */
export async function revisar(tx: Tx, id: string) {
  const o = await travar(tx, id);
  exigir(["enviado", "vencido", "recusado"].includes(o.status), "Este orçamento não pode ser revisado.");
  const { validade_dias } = (await tx.um("select validade_dias from empresa"))!;
  await tx.q("update orcamento set status = 'rascunho', enviado_em = null, decidido_em = null, motivo_recusa = null, liberado_por = null, validade = greatest(validade, $2::date) where id = $1",
    [id, somarDias(hojeISO(), validade_dias)]);
}

export async function recusar(tx: Tx, id: string, motivo: string) {
  const o = await travar(tx, id);
  exigir(["enviado", "vencido"].includes(o.status), "Só dá para recusar um orçamento enviado.");
  await tx.q("update orcamento set status = 'recusado', motivo_recusa = $2, decidido_em = now() where id = $1", [id, motivo]);
}

export async function duplicar(tx: Tx, id: string) {
  const e = await carregarEntrada(tx, id);
  exigir(e, "Orçamento não encontrado.");
  const { validade_dias } = (await tx.um("select validade_dias from empresa"))!;
  // Preço digitado à mão não é copiado: o novo valor sai dos custos atuais (ORC-11).
  return salvar(tx, null, { ...e, precoManual: null, validade: somarDias(hojeISO(), validade_dias) });
}

/** RN-04: cria o pedido, os trabalhos (que reservam o filamento) e a conta a receber. */
export async function aprovar(tx: Tx, id: string, d: { prazo: string; responsavelId: string | null; condicao: Condicao }) {
  const o = await travar(tx, id);
  exigir(o.status !== "vencido", "Este orçamento venceu. Revise os custos antes de aprovar.");
  exigir(o.status === "enviado", "Só um orçamento enviado pode ser aprovado.");
  if (d.responsavelId) exigir(await tx.um("select 1 from usuario where id = $1 and ativo", [d.responsavelId]), "Responsável não encontrado.");
  await tx.q("update orcamento set status = 'aprovado', decidido_em = now() where id = $1", [id]);
  const numero = await proximoNumero(tx, "pedido");
  const p = (await tx.um<{ id: string }>(
    `insert into pedido (numero, cliente_id, orcamento_id, prazo, responsavel_id, total_centavos, impostos_pct, custo_orcado_centavos, custo_fixo_centavos, observacoes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [numero, o.cliente_id, id, d.prazo, d.responsavelId, o.preco_final_centavos, o.impostos_pct, o.custo_centavos, o.custo_fixo_centavos, o.observacoes]))!;
  const itens = await tx.q("select * from orcamento_item where orcamento_id = $1 order by ordem", [id]);
  const partes = ratear(o.preco_final_centavos, itens.map((i) => i.preco_centavos));
  for (const [k, i] of itens.entries()) {
    const peca = porPeca({ modo: i.modo, pecasPorMesa: i.pecas_por_mesa, tempoMin: i.tempo_min, pesoG: i.peso_g });
    const it = (await tx.um<{ id: string }>(
      `insert into pedido_item (pedido_id, ordem, descricao, quantidade, material_id, impressora_id, pecas_por_mesa, tempo_peca_min, peso_peca_g, preco_centavos)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [p.id, k, i.descricao, i.quantidade, i.material_id, i.impressora_id, i.pecas_por_mesa, peca.tempoMin, peca.pesoG, partes[k]]))!;
    await gerarTrabalhos(tx, it.id, i.quantidade);
  }
  if (o.preco_final_centavos > 0) await gerarCobrancas(tx, p.id, o.preco_final_centavos, d.condicao);
  return { id: p.id, numero, faltando: await materiaisFaltando(tx, p.id) };
}

/** RN-05: falta de filamento vira alerta, nunca bloqueio. */
export const materiaisFaltando = (tx: Tx, pedidoId: string) =>
  tx.q<{ nome: string; falta: number }>(
    `select concat_ws(' ', m.tipo, m.cor, nullif(m.marca,'')) as nome, -m.disponivel_g as falta from material_saldo m
     where m.disponivel_g < 0 and exists (select 1 from item_progresso i join pedido p on p.id = i.pedido_id
       where i.pedido_id = $1 and i.material_id = m.id and i.prontas < i.quantidade and p.status not in ('entregue','cancelado'))`, [pedidoId]);
