import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pastaDados } from "./db";
import { ErroNegocio, exigir } from "./erros";
import { assinar } from "./seguranca";

export const TAMANHO_MAXIMO = 200 * 1024 * 1024;
const VALIDADE_LINK_S = 300;

const TIPOS: Record<string, string> = {
  stl: "model/stl", "3mf": "model/3mf", step: "model/step", stp: "model/step", gcode: "text/plain",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};
const extensao = (nome: string) => nome.toLowerCase().split(".").pop() ?? "";

export function tipoDe(nome: string, soImagem: boolean) {
  const ext = extensao(nome);
  if (soImagem) exigir(["png", "jpg", "jpeg"].includes(ext), "Envie uma imagem PNG ou JPG.");
  exigir(TIPOS[ext], "Formato não aceito. Use STL, 3MF, STEP, G-code, PNG, JPG ou WebP.");
  return TIPOS[ext];
}

export const caminho = (empresaId: string, id: string) => path.join(pastaDados(), "arquivos", empresaId, id);

export async function gravar(empresaId: string, id: string, corpo: ReadableStream, tipo: string, limite = TAMANHO_MAXIMO) {
  const destino = caminho(empresaId, id);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  let tamanho = 0;
  const medir = new Transform({
    transform(parte, _e, seguir) {
      tamanho += parte.length;
      seguir(tamanho > limite ? new ErroNegocio(`O arquivo passa do limite de ${limite / 1024 / 1024} MB.`) : null, parte);
    },
  });
  try {
    await pipeline(Readable.fromWeb(corpo as any), medir, fs.createWriteStream(destino));
    exigir(tamanho > 0, "O arquivo está vazio.");
    if (tipo.startsWith("image/")) exigir(assinaturaImagem(destino, tipo), "O conteúdo não corresponde a uma imagem válida.");
  } catch (e) {
    fs.rmSync(destino, { force: true });
    throw e;
  }
  return tamanho;
}

function assinaturaImagem(arq: string, tipo: string) {
  const b = Buffer.alloc(12);
  const fd = fs.openSync(arq, "r");
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  if (tipo === "image/png") return b.subarray(0, 4).toString("hex") === "89504e47";
  if (tipo === "image/jpeg") return b.subarray(0, 3).toString("hex") === "ffd8ff";
  return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
}

/** Link de download que expira em 5 minutos (RNF-07). */
export function linkAssinado(id: string) {
  const exp = Math.floor(Date.now() / 1000) + VALIDADE_LINK_S;
  return `/api/arquivos/${id}?exp=${exp}&sig=${assinar(`${id}.${exp}`)}`;
}

export const apagar = (empresaId: string, id: string) => fs.rmSync(caminho(empresaId, id), { force: true });
