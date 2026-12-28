import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { ForbiddenException } from "@nestjs/common";
export const campuses = ["Tamarind University", "Juniper University"];
export const actors = {
  Anaya: "student",
  Kabir: "student",
  Mira: "counsellor",
  Ravi: "counsellor",
  Noor: "admin",
} as const;
export type Actor = keyof typeof actors;
export type Scope = { space: string; campus: string; actor: Actor };
export type Query = (sql: string, params?: unknown[]) => Promise<any[]>;
let local: PGlite | undefined;
let pool: Pool | undefined;
export async function init() {
  if (process.env.DATABASE_URL) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const { rows } = await pool.query(
      "select rolsuper,rolbypassrls,pg_has_role(current_user,'portal','member') as member from pg_roles where rolname=current_user",
    );
    if (!rows[0].member || rows[0].rolsuper || rows[0].rolbypassrls)
      throw Error("Restricted runtime credentials required");
  } else {
    local = new PGlite({ extensions: { vector } });
    await local.exec(readFileSync("schema.sql", "utf8"));
  }
}
export async function close() {
  await pool?.end();
  await local?.close();
}
export async function run<T>(
  { space, campus, actor }: Scope,
  fn: (q: Query) => Promise<T>,
) {
  if (!space || !campuses.includes(campus) || !Object.hasOwn(actors, actor))
    throw new ForbiddenException();
  async function execute(q: Query) {
    await q("set local role portal");
    await q(
      "select set_config('portal.space',$1,true), set_config('portal.campus',$2,true),set_config('portal.actor',$3,true),set_config('portal.role',$4,true)",
      [space, campus, actor, actors[actor]],
    );
    return fn(q);
  }
  if (local)
    return local.transaction((tx) =>
      execute(async (s, p) => (await tx.query(s, p)).rows),
    );
  const client = await pool!.connect();
  try {
    await client.query("begin");
    const result = await execute(
      async (s, p) => (await client.query(s, p)).rows,
    );
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

export async function ready() {
  return run(
    { space: "readiness", campus: campuses[0], actor: "Anaya" },
    async (q) => {
      const [status] = await q(
        `select current_user = 'portal'
          and ('[1,0]'::vector <=> '[1,0]'::vector) = 0
          and not exists (select 1 from resources) as ok`,
      );
      return status.ok === true;
    },
  );
}
