import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { pastaDados } from "./db";

const scrypt = promisify(crypto.scrypt) as (s: string, sal: Buffer, n: number, o: crypto.ScryptOptions) => Promise<Buffer>;
const PARAMETROS = { N: 2 ** 15, r: 8, p: 3, maxmem: 128 * 1024 * 1024 };

export async function gerarHash(senha: string) {
  const sal = crypto.randomBytes(16);
  return `scrypt$${sal.toString("base64")}$${(await scrypt(senha, sal, 32, PARAMETROS)).toString("base64")}`;
}
export async function conferirSenha(senha: string, hash: string) {
  const [, sal, esperado] = hash.split("$");
  const e = Buffer.from(esperado, "base64");
  return crypto.timingSafeEqual(await scrypt(senha, Buffer.from(sal, "base64"), 32, PARAMETROS), e);
}

export const novoToken = () => crypto.randomBytes(32).toString("base64url");
export const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

/** Chave que assina links de download. Criada no primeiro uso e guardada com os dados. */
let chave: Buffer | undefined;
function segredo() {
  if (chave) return chave;
  if (process.env.APP_SECRET) return (chave = Buffer.from(process.env.APP_SECRET));
  const arq = path.join(pastaDados(), "segredo");
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  try {
    fs.writeFileSync(arq, crypto.randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  } catch {}
  return (chave = Buffer.from(fs.readFileSync(arq, "utf8")));
}
export const assinar = (texto: string) => crypto.createHmac("sha256", segredo()).update(texto).digest("base64url");
export function assinaturaConfere(texto: string, assinatura: string) {
  const a = Buffer.from(assinar(texto)), b = Buffer.from(assinatura);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Verificação em duas etapas (TOTP, RFC 6238).
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function novoSegredoTotp() {
  return [...crypto.randomBytes(32)].map((b) => B32[b & 31]).join("");
}
function base32(s: string) {
  let bits = "";
  for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}
export function codigoTotp(seg: string, passo: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(passo));
  const h = crypto.createHmac("sha1", base32(seg)).update(msg).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/** Devolve o passo aceito (para impedir reuso do código) ou null. */
export function conferirTotp(seg: string, codigo: string, ultimoPasso = 0, agora = Date.now()) {
  const atual = Math.floor(agora / 30000);
  for (const p of [atual, atual - 1, atual + 1]) {
    if (p > ultimoPasso && codigoTotp(seg, p) === codigo.replace(/\s/g, "")) return p;
  }
  return null;
}

// Limite de tentativas, por processo.
const tentativas = new Map<string, { n: number; ate: number }>();
export function limitar(chave: string, max: number, janelaMs: number) {
  const agora = Date.now();
  if (tentativas.size > 5000) for (const [k, v] of tentativas) if (v.ate < agora) tentativas.delete(k);
  const t = tentativas.get(chave);
  if (!t || t.ate < agora) {
    tentativas.set(chave, { n: 1, ate: agora + janelaMs });
    return true;
  }
  return ++t.n <= max;
}
export const liberar = (chave: string) => tentativas.delete(chave);
