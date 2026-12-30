"use server";
import { acao } from "@/lib/acao";
import * as prod from "@/lib/servicos/producao";
import { exigir } from "@/lib/erros";
import { gramas } from "@/lib/formato";
import { ehId } from "@/lib/campos";
import { MOTIVOS_FALHA } from "@/lib/rotulos";

const sobra = (f: number) => (f > 0 ? ` O carretel tinha ${gramas(f)} a menos que o consumo; pese-o para corrigir o saldo.` : "");

export const acaoIniciar = acao(async ({ tx, c }) => {
  await prod.iniciar(tx, c.id("id"), c.id("carretel", "Carretel"));
  return { ok: "Impressão iniciada." };
});
export const acaoPausar = acao(async ({ tx, c }) => { await prod.pausar(tx, c.id("id")); return { ok: "Impressão pausada." }; });
export const acaoContinuar = acao(async ({ tx, c }) => { await prod.continuar(tx, c.id("id")); return { ok: "Impressão retomada." }; });
export const acaoConcluir = acao(async ({ tx, c }) => {
  const r = await prod.concluir(tx, c.id("id"), { tempoMin: c.tempo("tempo", "Tempo real", { min: 0 }), pesoG: c.numero("peso", "Peso real", { max: 1e6 }) });
  return { ok: `Trabalho concluído.${sobra(r.faltou)}` };
});
export const acaoFalhar = acao(async ({ tx, c }) => {
  const r = await prod.falhar(tx, c.id("id"), {
    motivo: c.opcao("motivo", "Motivo", Object.keys(MOTIVOS_FALHA)), tempoMin: c.tempo("tempo", "Tempo gasto", { min: 0 }), pesoG: c.numero("peso", "Peso perdido", { max: 1e6 }),
    pecasBoas: c.inteiro("boas", "Peças aproveitadas", { padrao: 0 }), observacao: c.textoOuNulo("observacao"), impressoraComErro: c.marcado("erro"),
  });
  return { ok: `Falha registrada. ${r.pecas} peça(s) voltaram para a fila.${sobra(r.faltou)}` };
});
export const acaoOrdenar = acao(async ({ tx, c }) => {
  const ids = c.json<string[]>("ids");
  exigir(Array.isArray(ids) && ids.length > 0 && ids.length <= 2000 && ids.every((i) => typeof i === "string" && ehId(i)) && new Set(ids).size === ids.length, "Ordem inválida.");
  await prod.ordenarFila(tx, c.idOuNulo("impressora"), ids);
  return {};
});
export const acaoMover = acao(async ({ tx, c }) => {
  await prod.ordenarFila(tx, c.idOuNulo("impressora"), [c.id("id")]);
  return { ok: "Trabalho movido." };
});
