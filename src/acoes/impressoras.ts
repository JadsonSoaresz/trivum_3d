"use server";
import { acao } from "@/lib/acao";
import { exigir } from "@/lib/erros";
import { hojeISO } from "@/lib/formato";
import * as imp from "@/lib/servicos/impressoras";

export const acaoImpressora = acao(async ({ tx, c }) => {
  const id = c.idOuNulo("id");
  const base = [c.texto("nome", "nome", 80), c.texto("marca", undefined, 80), c.texto("modelo", undefined, 80),
    c.inteiroOuNulo("x", "Largura", { min: 1, max: 5000 }), c.inteiroOuNulo("y", "Profundidade", { min: 1, max: 5000 }), c.inteiroOuNulo("z", "Altura", { min: 1, max: 5000 }),
    c.numero("potencia", "Potência", { max: 20000, padrao: 150 }), c.dataOuNulo("compra", "Data de compra"),
    c.dinheiro("valor", "Valor pago", { padrao: 0 }), c.inteiro("vida", "Vida útil", { min: 1, max: 200000, padrao: 4000 }), c.dinheiro("manutencao", "Manutenção por hora", { padrao: 75 })];
  if (id) {
    const r = await tx.um("update impressora set nome=$2, marca=$3, modelo=$4, volume_x=$5, volume_y=$6, volume_z=$7, potencia_w=$8, data_compra=$9, valor_centavos=$10, vida_util_horas=$11, manutencao_hora_centavos=$12 where id=$1 returning id", [id, ...base]);
    exigir(r, "Impressora não encontrada.");
    return { ok: "Impressora salva." };
  }
  const minutos = c.inteiro("horas", "Horas já trabalhadas", { padrao: 0 }) * 60;
  const n = (await tx.um(
    `insert into impressora (nome, marca, modelo, volume_x, volume_y, volume_z, potencia_w, data_compra, valor_centavos, vida_util_horas, manutencao_hora_centavos, minutos_iniciais, minutos_totais)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12) returning id`, [...base, minutos]))!;
  await tx.q("insert into bico (impressora_id, diametro, material) values ($1,$2,$3)", [n.id, c.numero("bico", "Bico", { min: 0.1, max: 3, padrao: 0.4 }), c.texto("bicoMaterial") || "Latão"]);
  return { ok: "Impressora cadastrada.", id: n.id, ir: c.marcado("ficar") ? undefined : `/impressoras/${n.id}` };
});
export const acaoStatusImpressora = acao(async ({ tx, c }) => {
  await imp.mudarStatusImpressora(tx, c.id("id"), c.texto("status"));
  return { ok: "Status da impressora atualizado." };
});
export const acaoCarregar = acao(async ({ tx, c }) => {
  const id = c.id("id"), carretel = c.idOuNulo("carretel");
  const i = await tx.um("select status from impressora where id = $1", [id]);
  exigir(i, "Impressora não encontrada.");
  exigir(!["imprimindo", "pausada"].includes(i.status), "Há um trabalho em andamento com o carretel atual.");
  await tx.q("update impressora set carretel_id = $2 where id = $1", [id, carretel]);
  return { ok: carretel ? "Carretel carregado." : "Carretel retirado." };
});
export const acaoTrocarBico = acao(async ({ tx, c }) => {
  await imp.trocarBico(tx, c.id("id"), { diametro: c.numero("diametro", "Diâmetro", { min: 0.1, max: 3 }), material: c.texto("material", "material", 60), data: c.data("data", "Data") });
  return { ok: "Bico trocado. As horas dele começam do zero." };
});
export const acaoPerfil = acao(async ({ tx, c }) => {
  const v = [c.texto("material", "material", 40), c.texto("nome", "nome", 80), c.numeroOuNulo("camada", "Camada", { min: 0.01, max: 2 }), c.inteiroOuNulo("bico", "Temperatura do bico", { max: 600 }),
    c.inteiroOuNulo("mesa", "Temperatura da mesa", { max: 200 }), c.inteiroOuNulo("velocidade", "Velocidade", { max: 2000 }), c.inteiroOuNulo("preenchimento", "Preenchimento", { max: 100 }), c.textoOuNulo("observacoes")];
  const id = c.idOuNulo("id");
  if (id) await tx.q("update perfil_impressao set material_tipo=$2, nome=$3, camada_mm=$4, temp_bico=$5, temp_mesa=$6, velocidade=$7, preenchimento=$8, observacoes=$9 where id=$1", [id, ...v]);
  else await tx.q("insert into perfil_impressao (impressora_id, material_tipo, nome, camada_mm, temp_bico, temp_mesa, velocidade, preenchimento, observacoes) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [c.id("impressora"), ...v]);
  return { ok: "Perfil salvo." };
});
export const acaoExcluirPerfil = acao(async ({ tx, c }) => { await tx.q("delete from perfil_impressao where id = $1", [c.id("id")]); return { ok: "Perfil excluído." }; });
export const acaoPlano = acao(async ({ tx, c }) => {
  const h = c.inteiroOuNulo("horas", "Horas", { min: 1, max: 100000 }), d = c.inteiroOuNulo("dias", "Dias", { min: 1, max: 3650 });
  exigir(h || d, "Informe um intervalo em horas, em dias ou nos dois.");
  const r = await tx.um("insert into manutencao_plano (impressora_id, item, intervalo_horas, intervalo_dias, minutos_base) select id, $2, $3, $4, minutos_totais from impressora where id = $1 returning id", [c.id("impressora"), c.texto("item", "item", 100), h, d]);
  exigir(r, "Impressora não encontrada.");
  return { ok: "Item incluído no plano. A contagem começa agora." };
});
export const acaoExcluirPlano = acao(async ({ tx, c }) => { await tx.q("update manutencao_plano set ativo = false where id = $1", [c.id("id")]); return { ok: "Item retirado do plano." }; });
export const acaoManutencao = acao(async ({ tx, c }) => {
  const planoId = c.idOuNulo("plano");
  await imp.registrarManutencao(tx, c.id("impressora"), {
    planoId, data: c.data("data", "Data"), tipo: planoId ? "preventiva" : c.opcao("tipo", "Tipo", ["preventiva", "corretiva"]), descricao: c.texto("descricao", "o que foi feito"),
    pecas: c.textoOuNulo("pecas"), custo: c.dinheiro("custo", "Custo", { padrao: 0 }), responsavel: c.textoOuNulo("responsavel", 100), lancarDespesa: c.marcado("despesa"),
  });
  return { ok: planoId ? "Manutenção registrada. O contador deste item voltou a zero." : "Manutenção registrada." };
});
export const acaoArquivarImpressora = acao(async ({ tx, c }) => {
  const id = c.id("id");
  const uso = await tx.um("select 1 from trabalho where impressora_id = $1 and status in ('imprimindo','pausado')", [id]);
  exigir(!uso, "Há um trabalho em andamento nesta impressora.");
  await tx.q("update trabalho set impressora_id = null where impressora_id = $1 and status = 'fila'", [id]);
  await tx.q("update impressora set arquivado_em = now(), carretel_id = null, status = 'desativada' where id = $1", [id]);
  return { ok: `Impressora arquivada em ${hojeISO().split("-").reverse().join("/")}. O histórico continua guardado.`, ir: "/impressoras" };
});
