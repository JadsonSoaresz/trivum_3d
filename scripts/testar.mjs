// O vitest se perde quando o terminal abre a pasta como "c:\" em vez de "C:\".
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const raiz = fs.realpathSync.native(process.cwd()).replace(/^[a-z]:/, (d) => d.toUpperCase());
process.chdir(raiz);
const r = spawnSync(process.execPath, [`${raiz}/node_modules/vitest/vitest.mjs`, "run", ...process.argv.slice(2)], { cwd: raiz, stdio: "inherit" });
process.exit(r.status ?? 1);
