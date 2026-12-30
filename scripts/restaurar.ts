/** Restaura uma cópia do banco embutido. Uso: npm run restaurar -- caminho/banco-AAAA-MM-DD.tar.gz */
import fs from "node:fs";
import path from "node:path";
import { abrirEmbutido, pastaDados } from "../src/lib/db";

async function main() {
  const copia = process.argv[2];
  if (!copia || !fs.existsSync(copia)) throw new Error("Informe o arquivo da cópia: npm run restaurar -- data/backups/banco-AAAA-MM-DD.tar.gz");
  const destino = path.join(pastaDados(), "banco");
  if (fs.existsSync(`${destino}.lock`)) {
    // abrirEmbutido confere se o processo dono da trava ainda está vivo.
    await (await abrirEmbutido(destino)).fechar();
  }
  if (fs.existsSync(destino)) {
    const guardado = `${destino}-antes-${Date.now()}`;
    fs.renameSync(destino, guardado);
    console.log(`O banco atual foi guardado em ${guardado}`);
  }
  const b = await abrirEmbutido(destino, new Blob([fs.readFileSync(copia)], { type: "application/gzip" }));
  const r = await b.transacao((tx) => tx.um("select (select count(*) from empresa) as empresas, (select count(*) from pedido) as pedidos"));
  await b.fechar();
  console.log(`Restaurado: ${r!.empresas} empresa(s), ${r!.pedidos} pedido(s).`);

  const anexos = path.join(path.dirname(path.resolve(copia)), "arquivos");
  if (fs.existsSync(anexos)) {
    fs.cpSync(anexos, path.join(pastaDados(), "arquivos"), { recursive: true, force: false });
    console.log("Anexos restaurados.");
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
