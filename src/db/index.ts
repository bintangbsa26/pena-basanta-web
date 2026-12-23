import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { BOOTSTRAP_SQL } from "./sql-init";
import { ensureSeeded } from "./seed";

// PGlite and node-postgres share the exact PostgreSQL Drizzle query API; unifying on NodePgDatabase keeps .returning(fields) overloads clean.
export type AppDatabase = NodePgDatabase<typeof schema>;

interface DbRuntimeState {
  db: AppDatabase;
  mode: "postgres" | "pglite";
  pglite?: PGlite;
  pool?: Pool;
  initPromise: Promise<void>;
  txQueue: Promise<unknown>;
}

const globalForDb = globalThis as unknown as {
  __penbasDbState?: DbRuntimeState;
};

async function initializeSchemaAndSeed(
  mode: "postgres" | "pglite",
  db: AppDatabase,
  pglite?: PGlite,
  pool?: Pool
): Promise<void> {
  if (mode === "pglite" && pglite) {
    await pglite.exec(BOOTSTRAP_SQL);
  } else if (pool) {
    await pool.query(BOOTSTRAP_SQL);
  }
  await ensureSeeded(db);
}

function createRuntimeState(): DbRuntimeState {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    const db = drizzleNodePg(pool, { schema });
    const state: DbRuntimeState = {
      db,
      mode: "postgres",
      pool,
      initPromise: Promise.resolve(),
      txQueue: Promise.resolve(),
    };
    state.initPromise = initializeSchemaAndSeed("postgres", db, undefined, pool);
    return state;
  }

  const useMemory = process.env.VITEST === "true" || process.env.PGLITE_MEMORY === "1";
  let pglite: PGlite;
  if (useMemory) {
    pglite = new PGlite();
  } else {
    const dataDir = path.resolve(process.cwd(), "data", "pglite");
    fs.mkdirSync(dataDir, { recursive: true });
    pglite = new PGlite(dataDir);
  }

  const db = drizzlePglite(pglite, { schema }) as unknown as AppDatabase;
  const state: DbRuntimeState = {
    db,
    mode: "pglite",
    pglite,
    initPromise: Promise.resolve(),
    txQueue: Promise.resolve(),
  };
  state.initPromise = initializeSchemaAndSeed("pglite", db, pglite, undefined);
  return state;
}

function getRuntimeState(): DbRuntimeState {
  if (!globalForDb.__penbasDbState) {
    globalForDb.__penbasDbState = createRuntimeState();
  }
  return globalForDb.__penbasDbState;
}

export async function getDb(): Promise<AppDatabase> {
  const state = getRuntimeState();
  await state.initPromise;
  return state.db;
}

/**
 * Runs an atomic PostgreSQL transaction.
 * On pooled PostgreSQL (Supabase/Neon), runs real concurrent transactions serialized by SELECT ... FOR UPDATE.
 * On single-connection embedded PGlite, serializes transactions cleanly through a promise mutex
 * so concurrent Promise.all requests behave identically to row-locked PostgreSQL transactions.
 */
export async function withDbTransaction<T>(
  fn: (tx: Parameters<Parameters<AppDatabase["transaction"]>[0]>[0]) => Promise<T>
): Promise<T> {
  const state = getRuntimeState();
  await state.initPromise;

  if (state.mode === "postgres") {
    return state.db.transaction(fn);
  }

  const run = async (): Promise<T> => state.db.transaction(fn);

  const next = state.txQueue.then(run, run);
  state.txQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next as Promise<T>;
}

/**
 * Test-only helper to spin up a fresh isolated in-memory PostgreSQL database.
 */
export async function resetInMemoryDatabaseForTests(): Promise<AppDatabase> {
  const existing = globalForDb.__penbasDbState;
  if (existing?.pglite) {
    try {
      await existing.pglite.close();
    } catch {
      // ignore close errors during test teardown
    }
  }
  globalForDb.__penbasDbState = undefined;
  process.env.PGLITE_MEMORY = "1";
  return getDb();
}
