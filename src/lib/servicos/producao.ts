import type { Tx } from "../db";
import { exigir } from "../erros";

const MAX_TRABALHOS = 200;
const NAO_RECEBE: Record<string, string> = { erro: "com erro", manutencao: "em manutenção", desativada: "desativada" };

/** RN-07: impressora em manutenção, com erro ou desativada não recebe trabalho novo. */
async function podeReceber(tx: Tx, impressoraId: string) {
  const i = await tx.um("select nome, status, arquivado_em from impressora where id = $1", [impressoraId]);
  exigir(i && !i.arquivado_em, "Impressora não encontrada.");
  exigir(!NAO_RECEBE[i.status], `${i.nome} está ${NAO_RECEBE[i.status]} e não recebe trabalho novo.`);
}

/** PRO-01: divide as peças em mesas. Sem impressora disponível, ficam na fila "sem impressora". */
export async function gerarTrabalhos(tx: Tx, itemId: string, pecas: number, origemId?: string) {
  const i = (await tx.um(
    `select pi.*, im.status as imp_status, im.arquivado_em as imp_arquivada
     from pedido_item pi left join impressora im on im.id = pi.impressora_id where pi.id = $1`, [itemId]))!;
  if (!i.precisa_imprimir || pecas <= 0) return;
  const impressora = i.impressora_id && !NAO_RECEBE[i.imp_status] && !i.imp_arquivada ? i.impressora_id : null;
  const porMesa = Math.max(i.pecas_por_mesa, Math.ceil(pecas / MAX_TRABALHOS));
  const { ultima } = (await tx.um("select coalesce(max(ordem),0)::int as ultima from trabalho"))!;
  for (let resta = pecas, n = 1; resta > 0; resta -= porMesa, n++) {
    const q = Math.min(resta, porMesa);
    await tx.q(
      `insert into trabalho (pedido_item_id, impressora_id, pecas, tempo_previsto_min, peso_previsto_g, ordem, origem_id)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [itemId, impressora, q, i.tempo_peca_min * q, i.peso_peca_g * q, ultima + n, origemId ?? null]);
  }
}

/** Refaz as mesas que ainda não começaram. */
export async function redividir(tx: Tx, itemId: string, pecasPorMesa: number) {
  const i = await tx.um(
    `select pi.id, p.status from pedido_item pi join pedido p on p.id = pi.pedido_id where pi.id = $1 for update of pi`, [itemId]);
  exigir(i, "Item não encontrado.");
  exigir(!["entregue", "cancelado"].includes(i.status), "Este pedido já foi encerrado.");
  const fila = await tx.q("delete from trabalho where pedido_item_id = $1 and status = 'fila' returning pecas", [itemId]);
  const pecas = fila.reduce((s, t) => s + t.pecas, 0);
  exigir(pecas > 0, "Não há peças na fila para dividir.");
  await tx.q("update pedido_item set pecas_por_mesa = $2 where id = $1", [itemId, pecasPorMesa]);
  await gerarTrabalhos(tx, itemId, pecas);
}

/** PRO-02: recebe a fila de uma impressora na nova ordem (e com trabalhos vindos de outra). */
export async function ordenarFila(tx: Tx, impressoraId: string | null, ids: string[]) {
  const atuais = await tx.q("select id, impressora_id, ordem from trabalho where id = any($1::uuid[]) and status = 'fila' for update", [ids]);
  exigir(atuais.length === ids.length, "A fila mudou enquanto você arrastava. Confira a ordem atual.");
  if (impressoraId && atuais.some((t) => t.impressora_id !== impressoraId)) await podeReceber(tx, impressoraId);
  const posicoes = atuais.map((t) => t.ordem as number).sort((a, b) => a - b);
  // Posições repetidas não ordenam nada; garante que sejam crescentes.
  for (let k = 1; k < posicoes.length; k++) posicoes[k] = Math.max(posicoes[k], posicoes[k - 1] + 1);
  for (const [k, id] of ids.entries()) {
    await tx.q("update trabalho set ordem = $2, impressora_id = $3 where id = $1", [id, posicoes[k], impressoraId]);
  }
}

async function travar(tx: Tx, id: string) {
  const t = await tx.um(
    `select t.*, i.pedido_id, i.material_id, p.status as pedido_status, m.tipo as material_tipo,
       extract(epoch from (coalesce(t.pausado_em, now()) - t.iniciado_em)) - t.segundos_pausados as segundos
     from trabalho t join pedido_item i on i.id = t.pedido_item_id join pedido p on p.id = i.pedido_id
     left join material m on m.id = i.material_id
     where t.id = $1 for update of t`, [id]);
  exigir(t, "Trabalho não encontrado.");
  return t;
}

export async function iniciar(tx: Tx, id: string, carretelId: string) {
  const t = await travar(tx, id);
  exigir(t.status === "fila", "Este trabalho já saiu da fila.");
  exigir(t.impressora_id, "Escolha uma impressora antes de iniciar.");
  const imp = (await tx.um("select nome, status from impressora where id = $1 for update", [t.impressora_id]))!;
  await podeReceber(tx, t.impressora_id);
  exigir(imp.status === "livre", `${imp.nome} já tem um trabalho em andamento.`);
  const c = await tx.um("select c.arquivado_em, m.tipo from carretel c join material m on m.id = c.material_id where c.id = $1", [carretelId]);
  exigir(c && !c.arquivado_em, "Carretel não encontrado.");
  exigir(c.tipo === t.material_tipo, `Este trabalho pede ${t.material_tipo}, e o carretel é de ${c.tipo}.`);
  await tx.q("update trabalho set status = 'imprimindo', carretel_id = $2, iniciado_em = now() where id = $1", [id, carretelId]);
  await tx.q("update impressora set status = 'imprimindo', carretel_id = $2 where id = $1", [t.impressora_id, carretelId]);
  // Reimpressão depois da conferência também devolve o pedido à produção.
  await tx.q("update pedido set status = 'producao' where id = $1 and status in ('aprovado','acabamento','conferencia','pronto')", [t.pedido_id]);
}

export async function pausar(tx: Tx, id: string) {
  const t = await travar(tx, id);
  exigir(t.status === "imprimindo", "Só dá para pausar um trabalho que está imprimindo.");
  await tx.q("update trabalho set status = 'pausado', pausado_em = now() where id = $1", [id]);
  await tx.q("update impressora set status = 'pausada' where id = $1", [t.impressora_id]);
}

export async function continuar(tx: Tx, id: string) {
  const t = await travar(tx, id);
  exigir(t.status === "pausado", "Este trabalho não está pausado.");
  await tx.q(
    `update trabalho set status = 'imprimindo',
       segundos_pausados = segundos_pausados + extract(epoch from now() - pausado_em)::int, pausado_em = null where id = $1`, [id]);
  await tx.q("update impressora set status = 'imprimindo' where id = $1", [t.impressora_id]);
}

/** RN-08 e RN-09: sucesso e falha somam horas na impressora e no bico e baixam filamento. */
async function encerrar(tx: Tx, t: any, d: { tempoMin: number; pesoG: number; tipo: "consumo" | "perda" }) {
  const c = (await tx.um("select peso_atual_g, preco_centavos, peso_inicial_g from carretel where id = $1 for update", [t.carretel_id]))!;
  const faltou = Math.max(0, d.pesoG - c.peso_atual_g);
  if (d.pesoG > 0) {
    await tx.q("insert into movimento_estoque (carretel_id, tipo, gramas, trabalho_id) values ($1,$2,$3,$4)", [t.carretel_id, d.tipo, -d.pesoG, t.id]);
    if (faltou > 0) {
      await tx.q("insert into movimento_estoque (carretel_id, tipo, gramas, trabalho_id, observacao) values ($1,'ajuste',$2,$3,'Consumo maior que o saldo registrado')", [t.carretel_id, faltou, t.id]);
    }
    await tx.q("update carretel set peso_atual_g = greatest(0, peso_atual_g - $2::numeric) where id = $1", [t.carretel_id, d.pesoG]);
  }
  const minutos = Math.round(d.tempoMin);
  await tx.q("update impressora set minutos_totais = minutos_totais + $2 where id = $1", [t.impressora_id, minutos]);
  await tx.q("update bico set minutos = minutos + $2 where impressora_id = $1 and removido_em is null", [t.impressora_id, minutos]);
  const k = (await tx.um(
    `select i.potencia_w, k.depreciacao_hora + k.manutencao_hora as hora, e.tarifa_kwh_centavos as tarifa
     from impressora i join impressora_custo k on k.impressora_id = i.id join empresa e on e.id = i.empresa_id where i.id = $1`, [t.impressora_id]))!;
  const horas = d.tempoMin / 60;
  return {
    custo: d.pesoG * (c.preco_centavos / c.peso_inicial_g) + (k.potencia_w / 1000) * horas * k.tarifa + horas * k.hora,
    faltou,
  };
}

/** Quando a última peça fica pronta, o pedido segue sozinho para o acabamento. */
async function avancarPedido(tx: Tx, pedidoId: string) {
  await tx.q(
    `update pedido set status = 'acabamento' where id = $1 and status in ('aprovado','producao')
     and not exists (select 1 from item_progresso where pedido_id = $1 and prontas < quantidade)`, [pedidoId]);
}

export async function concluir(tx: Tx, id: string, d: { tempoMin: number; pesoG: number }) {
  const t = await travar(tx, id);
  exigir(["imprimindo", "pausado"].includes(t.status), "Este trabalho não está em andamento.");
  const { custo, faltou } = await encerrar(tx, t, { ...d, tipo: "consumo" });
  await tx.q(
    `update trabalho set status = 'concluido', concluido_em = now(), pecas_boas = pecas, tempo_real_min = $2, peso_real_g = $3, custo_real_centavos = $4 where id = $1`,
    [id, d.tempoMin, d.pesoG, custo]);
  await tx.q("update impressora set status = 'livre' where id = $1", [t.impressora_id]);
  await avancarPedido(tx, t.pedido_id);
  return { faltou };
}

export async function falhar(tx: Tx, id: string, d: {
  motivo: string; tempoMin: number; pesoG: number; pecasBoas: number; observacao: string | null; impressoraComErro: boolean;
}) {
  const t = await travar(tx, id);
  exigir(["imprimindo", "pausado"].includes(t.status), "Este trabalho não está em andamento.");
  exigir(d.pecasBoas < t.pecas, "Se todas as peças ficaram boas, use Concluir.");
  const { custo, faltou } = await encerrar(tx, t, { tempoMin: d.tempoMin, pesoG: d.pesoG, tipo: "perda" });
  await tx.q(
    `update trabalho set status = 'falha', concluido_em = now(), pecas_boas = $2, tempo_real_min = $3, peso_real_g = $4,
       custo_real_centavos = $5, motivo_falha = $6, observacao = $7 where id = $1`,
    [id, d.pecasBoas, d.tempoMin, d.pesoG, custo, d.motivo, d.observacao]);
  await tx.q("update impressora set status = $2 where id = $1", [t.impressora_id, d.impressoraComErro ? "erro" : "livre"]);
  // QUA-03: a peça que falhou volta para o começo da fila, na mesma máquina se ela puder.
  const pecas = t.pecas - d.pecasBoas;
  await tx.q(
    `insert into trabalho (pedido_item_id, impressora_id, pecas, tempo_previsto_min, peso_previsto_g, ordem, origem_id)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [t.pedido_item_id, d.impressoraComErro ? null : t.impressora_id, pecas,
      (t.tempo_previsto_min * pecas) / t.pecas, (t.peso_previsto_g * pecas) / t.pecas, t.ordem, id]);
  return { faltou, pecas };
}

/** Conferência das peças (RN-13). Peça reprovada volta para a fila. */
export async function conferir(tx: Tx, itemId: string, boas: number, ruins: number) {
  await tx.q("select 1 from pedido_item where id = $1 for update", [itemId]);
  const i = await tx.um(
    "select i.*, p.status from item_progresso i join pedido p on p.id = i.pedido_id where i.id = $1", [itemId]);
  exigir(i, "Item não encontrado.");
  exigir(!["entregue", "cancelado"].includes(i.status), "Este pedido já foi encerrado.");
  exigir(boas + ruins > 0, "Informe quantas peças foram conferidas.");
  const esperando = i.prontas - i.conferidas;
  exigir(boas + ruins <= esperando, `Só há ${esperando} peça(s) pronta(s) esperando conferência.`);
  exigir(!ruins || i.precisa_imprimir, "Este item não passa por impressão, então não há o que refazer.");
  await tx.q("update pedido_item set conferidas = conferidas + $2, reprovadas = reprovadas + $3 where id = $1", [itemId, boas, ruins]);
  if (ruins) {
    await gerarTrabalhos(tx, itemId, ruins);
    await tx.q("update pedido set status = 'producao' where id = $1", [i.pedido_id]);
  }
}

export type TrabalhoFila = {
  id: string; pedido_id: string; pedido_numero: number; prazo: string; prioridade: number; cliente: string;
  item: string; pecas: number; status: string; impressora_id: string | null; carretel_id: string | null;
  material_tipo: string; material_id: string; material_nome: string; cor_hex: string;
  tempo_previsto_min: number; peso_previsto_g: number; decorrido_min: number; fim: string | null; repeticao: boolean;
};

/** PRO-05: término previsto, somando a fila de cada máquina. Máquina parada não tem previsão. */
export async function filaComPrevisao(tx: Tx, agora = Date.now()): Promise<TrabalhoFila[]> {
  const ts = await tx.q(
    `select t.id, p.id as pedido_id, p.numero as pedido_numero, p.prazo, p.prioridade, c.nome as cliente, i.descricao as item,
       t.pecas, t.status, t.impressora_id, t.carretel_id, m.tipo as material_tipo, m.id as material_id,
       concat_ws(' ', m.tipo, m.cor, nullif(m.marca,'')) as material_nome, m.cor_hex,
       t.tempo_previsto_min, t.peso_previsto_g, t.origem_id is not null as repeticao, im.status as imp_status,
       coalesce((extract(epoch from (coalesce(t.pausado_em, now()) - t.iniciado_em)) - t.segundos_pausados) / 60, 0)::float8 as decorrido_min
     from trabalho t join pedido_item i on i.id = t.pedido_item_id join pedido p on p.id = i.pedido_id
     join cliente c on c.id = p.cliente_id left join material m on m.id = i.material_id left join impressora im on im.id = t.impressora_id
     where t.status in ('fila','imprimindo','pausado')
     order by (t.status = 'fila'), t.ordem, t.criado_em`);
  const relogio = new Map<string, number>();
  return ts.map(({ imp_status, ...t }) => {
    let fim: string | null = null;
    if (t.impressora_id && !NAO_RECEBE[imp_status]) {
      const inicio = relogio.get(t.impressora_id) ?? agora;
      const falta = Math.max(0, t.tempo_previsto_min - t.decorrido_min);
      const f = inicio + falta * 60e3;
      relogio.set(t.impressora_id, f);
      fim = new Date(f).toISOString();
    }
    return { ...t, fim } as TrabalhoFila;
  });
}

export function previsaoPedido(fila: TrabalhoFila[], pedidoId: string): { fim: string | null; falta: boolean } {
  const ts = fila.filter((t) => t.pedido_id === pedidoId);
  if (!ts.length || ts.some((t) => !t.fim)) return { fim: null, falta: ts.length > 0 };
  return { fim: ts.map((t) => t.fim!).sort().at(-1)!, falta: false };
}
