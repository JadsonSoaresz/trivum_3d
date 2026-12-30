import fs from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";

/** Consulta dentro de uma transação. */
export type Tx = {
  q<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
  um<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T | undefined>;
};

export type Contexto = { empresaId: string; usuarioId: string | null };

export type Banco = {
  transacao<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  executar(sql: string): Promise<void>;
  embutido?: PGlite;
  fechar(): Promise<void>;
};

const NUMERIC = 1700, INT8 = 20, DATE = 1082;

export const pastaDados = () => path.resolve(/*turbopackIgnore: true*/ process.env.DADOS_DIR || "./data");

function criarTx(consultar: (sql: string, params: unknown[]) => Promise<{ rows: any[] }>): Tx {
  const q = async (sql: string, params: unknown[] = []) => (await consultar(sql, params)).rows;
  return { q, um: async (sql, params) => (await q(sql, params))[0] } as Tx;
}

export async function abrirEmbutido(pasta?: string, copia?: Blob): Promise<Banco> {
  const { PGlite } = await import("@electric-sql/pglite");
  let trava: string | undefined;
  if (pasta) {
    fs.mkdirSync(path.dirname(pasta), { recursive: true });
    trava = `${pasta}.lock`;
    travar(trava);
  }
  const db = await PGlite.create({
    dataDir: pasta,
    loadDataDir: copia,
    parsers: { [NUMERIC]: Number, [INT8]: Number, [DATE]: (v: string) => v },
  });
  return {
    embutido: db,
    transacao: (fn) =>
      db.transaction((t) => fn(criarTx((sql, p) => t.query(sql, p as any[])))) as Promise<any>,
    executar: async (sql) => void (await db.exec(sql)),
    fechar: async () => {
      await db.close();
      if (trava) fs.rmSync(trava, { force: true });
    },
  };
}

/** O banco embutido aceita um processo por vez; dois ao mesmo tempo corromperiam os dados. */
function travar(arquivo: string) {
  if (fs.existsSync(arquivo)) {
    const pid = Number(fs.readFileSync(arquivo, "utf8"));
    if (pid && pid !== process.pid && processoVivo(pid)) {
      throw new Error(
        `O banco já está em uso pelo processo ${pid}. Feche o sistema (Ctrl+C no terminal dele) e tente de novo. ` +
          `Se tiver certeza de que nada está rodando, apague ${arquivo}.`,
      );
    }
  }
  fs.writeFileSync(arquivo, String(process.pid));
  process.once("exit", () => {
    try {
      if (fs.readFileSync(arquivo, "utf8") === String(process.pid)) fs.rmSync(arquivo);
    } catch {}
  });
}

function processoVivo(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

export async function abrirPostgres(url: string): Promise<Banco> {
  const pg = (await import("pg")).default;
  const tipos = {
    getTypeParser: (oid: number, formato?: any) =>
      oid === NUMERIC || oid === INT8 ? Number : oid === DATE ? (v: string) => v : pg.types.getTypeParser(oid, formato),
  };
  const pool: Pool = new pg.Pool({ connectionString: url, types: tipos as any, max: 10 });
  pool.on("error", (e) => console.error("[banco]", e.message));
  return {
    async transacao(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const r = await fn(criarTx((sql, p) => c.query(sql, p as any[])));
        await c.query("commit");
        return r;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    executar: async (sql) => void (await pool.query(sql)),
    fechar: () => pool.end(),
  };
}

export async function migrar(banco: Banco, pasta = path.join(/*turbopackIgnore: true*/ process.cwd(), "db/migrations")) {
  await banco.executar(
    `create table if not exists migracao (nome text primary key, aplicada_em timestamptz not null default now());
     alter table migracao enable row level security;`,
  );
  for (const nome of fs.readdirSync(pasta).filter((f) => f.endsWith(".sql")).sort()) {
    const [feita] = await banco.transacao((tx) => tx.q("select 1 from migracao where nome = $1", [nome]));
    if (feita) continue;
    const sql = fs.readFileSync(path.join(pasta, nome), "utf8");
    // Em um só envio: ou a migração inteira entra, ou nada.
    await banco.executar(`begin;\n${sql}\ninsert into migracao (nome) values ('${nome}');\ncommit;`).catch(async (e) => {
      await banco.executar("rollback").catch(() => {});
      throw e;
    });
  }
}

// O Next carrega módulos mais de uma vez; o banco precisa ser único no processo.
const g = globalThis as unknown as { __trivumBanco?: Promise<Banco> };

export function banco(): Promise<Banco> {
  g.__trivumBanco ??= (async () => {
    const url = process.env.DATABASE_URL;
    const b = url ? await abrirPostgres(url) : await abrirEmbutido(path.join(pastaDados(), "banco"));
    await migrar(b);
    return b;
  })().catch((e) => {
    g.__trivumBanco = undefined;
    throw e;
  });
  return g.__trivumBanco;
}

export function usarBanco(b: Banco) {
  g.__trivumBanco = Promise.resolve(b);
}

/** Sem filtro de empresa. Só para cadastro, login e tarefas do servidor. */
export async function comoServidor<T>(fn: (tx: Tx) => Promise<T>) {
  return (await banco()).transacao(fn);
}

/** Tudo o que roda aqui só enxerga as linhas da empresa: quem garante é o banco (RNF-04). */
export async function naEmpresa<T>(ctx: Contexto, fn: (tx: Tx) => Promise<T>) {
  return (await banco()).transacao(async (tx) => {
    await tx.q("select set_config('app.empresa_id', $1, true), set_config('app.usuario_id', $2, true)", [
      ctx.empresaId,
      ctx.usuarioId ?? "",
    ]);
    await tx.q("set local role trivum_app");
    return fn(tx);
  });
}

export async function proximoNumero(tx: Tx, tipo: "orcamento" | "pedido" | "carretel") {
  const r = await tx.um<{ valor: number }>(
    `insert into contador (tipo, valor) values ($1, 1)
     on conflict (empresa_id, tipo) do update set valor = contador.valor + 1 returning valor`,
    [tipo],
  );
  return r!.valor;
}
