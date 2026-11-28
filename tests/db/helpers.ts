import { Client } from "pg";

export const DB_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/petach";

/** Runs fn inside a transaction that is always rolled back. */
export async function withTx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  await client.query("begin");
  try {
    return await fn(new Db(client));
  } finally {
    await client.query("rollback");
    await client.end();
  }
}

export class Db {
  constructor(private c: Client) {}

  async q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.c.query(sql, params)).rows as T[];
  }

  async one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
    const rows = await this.q<T>(sql, params);
    return rows[0];
  }

  /** Act as a signed-in user (RLS applies) or as the superuser (null). */
  async as(uid: string | null) {
    await this.c.query("reset role");
    if (uid) {
      await this.c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
      await this.c.query("set local role authenticated");
    } else {
      await this.c.query("select set_config('request.jwt.claims', '', true)");
    }
  }

  /** Savepoint-wrapped call that returns the error message instead of aborting the tx. */
  async err(sql: string, params: unknown[] = []): Promise<string | null> {
    await this.c.query("savepoint e");
    try {
      await this.c.query(sql, params);
      await this.c.query("release savepoint e");
      return null;
    } catch (e) {
      await this.c.query("rollback to savepoint e");
      return (e as Error).message;
    }
  }

  async user(email: string, opts: { name?: string; read?: number[]; birth?: number; admin?: boolean; credits?: number } = {}) {
    await this.as(null);
    const { id } = await this.one<{ id: string }>(
      `insert into auth.users (instance_id, id, aud, role, email) values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1) returning id`,
      [email],
    );
    await this.q(
      `update profiles set display_name=$2, read_genres=$3, birth_year=$4, onboarded_at=now(), role=$5 where id=$1`,
      [id, opts.name ?? email, opts.read ?? [], opts.birth ?? 1990, opts.admin ? "admin" : "member"],
    );
    if (opts.credits) {
      await this.q(`insert into credit_transactions (user_id, amount, reason) values ($1, $2, 'admin_adjust')`, [id, opts.credits]);
    }
    return id;
  }
}

/** ~n Hebrew words split into paragraphs of 100 words. */
export function longText(words: number): string[] {
  const base = "המילים נערמו על הדף כמו אבנים קטנות שמישהו אסף בדרך הביתה".split(" ");
  const out: string[] = [];
  let para: string[] = [];
  for (let i = 0; i < words; i++) {
    para.push(base[i % base.length]);
    if (para.length === 100) {
      out.push(para.join(" "));
      para = [];
    }
  }
  if (para.length) out.push(para.join(" "));
  return out;
}

export const ANSWERS = (cont = "yes") => ({
  continue: cont,
  ratings: { hook: 4, voice: 4, clarity: 3, protagonist: 5, pace: 3 },
  about: "על אישה שחוזרת הביתה",
  strongest: "הסוף",
  weakest: "האמצע",
  key_answer: "כן",
  note: "א".repeat(130),
});
