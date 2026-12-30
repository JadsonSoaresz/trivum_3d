import fs from "node:fs";
import path from "node:path";
import { banco, comoServidor, pastaDados } from "./db";
import { vencerAntigos } from "./servicos/orcamentos";
import { hojeISO, somarDias } from "./formato";

const DIAS = 30;
export const pastaBackup = () => path.resolve(/*turbopackIgnore: true*/ process.env.BACKUP_DIR || path.join(pastaDados(), "backups"));

/** RNF-09. Com Postgres externo, a cópia do banco é do provedor; os anexos são copiados aqui de qualquer forma. */
export async function copiarHoje() {
  const pasta = pastaBackup();
  fs.mkdirSync(pasta, { recursive: true });
  const { embutido } = await banco();
  const destino = path.join(pasta, `banco-${hojeISO()}.tar.gz`);
  if (embutido && !fs.existsSync(destino)) {
    const copia = await embutido.dumpDataDir("gzip");
    fs.writeFileSync(`${destino}.parcial`, Buffer.from(await copia.arrayBuffer()));
    fs.renameSync(`${destino}.parcial`, destino);
    console.log(`[backup] ${destino}`);
  }
  const limite = `banco-${somarDias(hojeISO(), -DIAS)}.tar.gz`;
  for (const f of fs.readdirSync(pasta)) {
    if (/^banco-\d{4}-\d{2}-\d{2}\.tar\.gz$/.test(f) && f < limite) fs.rmSync(path.join(pasta, f));
  }
  const origem = path.join(pastaDados(), "arquivos");
  // Anexos nunca mudam depois de enviados: basta copiar os novos.
  if (fs.existsSync(origem)) fs.cpSync(origem, path.join(pasta, "arquivos"), { recursive: true, force: false });
  const segredo = path.join(pastaDados(), "segredo");
  if (fs.existsSync(segredo)) fs.copyFileSync(segredo, path.join(pasta, "segredo"));
}

const g = globalThis as { __trivumTarefas?: NodeJS.Timeout };
export function iniciarTarefas() {
  if (g.__trivumTarefas) return;
  const rodar = async () => {
    try {
      await comoServidor(vencerAntigos);
      await copiarHoje();
    } catch (e) {
      console.error("[tarefas]", e instanceof Error ? e.message : e);
    }
  };
  g.__trivumTarefas = setInterval(rodar, 60 * 60e3);
  setTimeout(rodar, 5000);
}
