// Requires the local stack: scripts/dev-stack/start.sh
import { describe, expect, it } from "vitest";
import { ANSWERS, longText, withTx, type Db } from "./helpers";

const THRILLER = 2;

async function setup(db: Db) {
  const admin = await db.user("admin@t.local", { admin: true });
  const writer = await db.user("writer@t.local", { credits: 5 });
  const readers: string[] = [];
  for (let i = 0; i < 6; i++) readers.push(await db.user(`r${i}@t.local`, { read: [THRILLER] }));
  const outsider = await db.user("other@t.local", { read: [1] });
  await db.as(writer);
  const { create_submission: sid } = await db.one<{ create_submission: string }>(
    `select create_submission('כותרת', $1, 'מבוגרים', 'תקציר', 'האם הגיבורה אמינה?', 1, $2)`,
    [THRILLER, longText(4000)],
  );
  return { admin, writer, readers, outsider, sid };
}

async function readAndSubmit(db: Db, reader: string, sid: string, cont = "yes") {
  await db.as(reader);
  const { claim_submission: aid } = await db.one<{ claim_submission: string }>(`select claim_submission($1)`, [sid]);
  await db.q(`select accept_reading_nda($1, '1.2.3.4', 'test')`, [aid]);
  await db.q(`select open_reading($1, '1.2.3.4')`, [aid]);
  await db.q(`select set_dropoff($1, 3)`, [aid]);
  const { submit_response } = await db.one<{ submit_response: { credits_awarded: number; report_finalized: boolean } }>(
    `select submit_response($1, $2)`,
    [aid, JSON.stringify(ANSWERS(cont))],
  );
  return { aid, result: submit_response };
}

describe("submission → 5 readings → report", () => {
  it("runs the full flow with credits, RLS and anonymity", async () => {
    await withTx(async (db) => {
      const { admin, writer, readers, outsider, sid } = await setup(db);

      // creation charged 5 credits: welcome-less writer had 5 → 0
      await db.as(writer);
      expect((await db.one<{ credit_balance: number }>(`select credit_balance from profiles where id=$1`, [writer])).credit_balance).toBe(0);
      expect((await db.one<{ status: string }>(`select status from submissions where id=$1`, [sid])).status).toBe("pending_review");

      // not visible in queue before approval
      await db.as(readers[0]);
      expect(await db.q(`select * from get_queue() where submission_id=$1`, [sid])).toHaveLength(0);

      // non-admin cannot approve
      expect(await db.err(`select admin_review_submission($1, true)`, [sid])).toContain("FORBIDDEN");
      await db.as(admin);
      await db.q(`select admin_review_submission($1, true)`, [sid]);
      expect(await db.q(`select * from admin_audit_log where target_id=$1`, [sid])).toHaveLength(1);

      // matching-genre readers see it; outsider (other genre) and the author don't
      await db.as(readers[0]);
      expect(await db.q(`select * from get_queue() where submission_id=$1`, [sid])).toHaveLength(1);
      await db.as(outsider);
      expect(await db.q(`select * from get_queue() where submission_id=$1`, [sid])).toHaveLength(0);
      await db.as(writer);
      expect(await db.q(`select * from get_queue() where submission_id=$1`, [sid])).toHaveLength(0);

      // nobody without an active assignment can read the text
      await db.as(readers[0]);
      expect(await db.q(`select * from submission_paragraphs where submission_id=$1`, [sid])).toHaveLength(0);
      await db.as(outsider);
      expect(await db.q(`select * from submission_paragraphs where submission_id=$1`, [sid])).toHaveLength(0);

      // claim → can read; must accept NDA before open
      await db.as(readers[0]);
      const { claim_submission: aid0 } = await db.one<{ claim_submission: string }>(`select claim_submission($1)`, [sid]);
      expect((await db.q(`select * from submission_paragraphs where submission_id=$1`, [sid])).length).toBe(40);
      expect(await db.err(`select open_reading($1)`, [aid0])).toContain("NDA_REQUIRED");
      await db.q(`select accept_reading_nda($1)`, [aid0]);
      await db.q(`select set_dropoff($1, 7)`, [aid0]);
      expect(await db.err(`select set_dropoff($1, 999)`, [aid0])).toContain("INVALID_PARAGRAPH");
      expect(await db.err(`select submit_response($1, $2)`, [aid0, JSON.stringify({ ...ANSWERS(), note: "קצר" })])).toContain("ANSWER_NOTE");
      const { submit_response: r0 } = await db.one<{ submit_response: { credits_awarded: number; balance: number } }>(
        `select submit_response($1, $2)`,
        [aid0, JSON.stringify(ANSWERS("no"))],
      );
      expect(r0.credits_awarded).toBe(1);
      expect(r0.balance).toBe(1);

      // after completing, the reader loses access to the text
      expect(await db.q(`select * from submission_paragraphs where submission_id=$1`, [sid])).toHaveLength(0);
      // and can't take it again
      expect(await db.err(`select claim_submission($1)`, [sid])).toContain("ALREADY_TAKEN");

      // author cannot read responses directly nor the report before it's ready
      await db.as(writer);
      expect(await db.q(`select * from responses where submission_id=$1`, [sid])).toHaveLength(0);
      expect(await db.q(`select * from reading_assignments where submission_id=$1`, [sid])).toHaveLength(0);
      expect(await db.err(`select get_report_data($1)`, [sid])).toContain("NOT_FOUND");

      // readers 1..4 finish → report opens after the 5th
      for (let i = 1; i <= 3; i++) {
        const { result } = await readAndSubmit(db, readers[i], sid);
        expect(result.report_finalized).toBe(false);
      }
      const { result: last } = await readAndSubmit(db, readers[4], sid, "maybe");
      expect(last.report_finalized).toBe(true);

      // panel full → 6th reader can't claim
      await db.as(readers[5]);
      expect(await db.err(`select claim_submission($1)`, [sid])).toMatch(/NOT_OPEN|PANEL_FULL/);

      // writer gets an anonymized report + email queued
      await db.as(writer);
      const { get_report_data: rep } = await db.one<{ get_report_data: { readers: Record<string, unknown>[] } }>(
        `select get_report_data($1)`,
        [sid],
      );
      expect(rep.readers).toHaveLength(5);
      const blob = JSON.stringify(rep);
      for (const r of readers) expect(blob).not.toContain(r);
      expect(rep.readers.filter((r) => r.dropoff_idx === 3)).toHaveLength(4);
      await db.as(null);
      expect(await db.q(`select * from email_outbox where to_user=$1 and template='report_ready'`, [writer])).toHaveLength(1);

      // helpful rating → bonus credit to the reader, once
      await db.as(writer);
      const rid = rep.readers[0].response_id as string;
      await db.q(`select rate_response($1, true)`, [rid]);
      expect(await db.err(`select rate_response($1, false)`, [rid])).toContain("ALREADY_RATED");
      await db.as(null);
      const bonus = await db.q(`select * from credit_transactions where reason='helpful_bonus' and ref_id=$1`, [sid]);
      expect(bonus).toHaveLength(1);

      // access log was written for each open
      expect((await db.q(`select * from access_logs where submission_id=$1`, [sid])).length).toBe(4);
    });
  });
});

describe("credits", () => {
  it("blocks a submission without enough credits and says how many are missing", async () => {
    await withTx(async (db) => {
      const poor = await db.user("poor@t.local", { credits: 2 });
      await db.as(poor);
      const e = await db.err(`select create_submission('t', 2, null, null, null, 1, $1)`, [longText(3500)]);
      expect(e).toBe("INSUFFICIENT_CREDITS:3");
    });
  });

  it("enforces word limits", async () => {
    await withTx(async (db) => {
      const w = await db.user("w@t.local", { credits: 10 });
      await db.as(w);
      expect(await db.err(`select create_submission('t', 2, null, null, null, 1, $1)`, [longText(500)])).toBe("TOO_FEW_WORDS:500");
      expect(await db.err(`select create_submission('t', 2, null, null, null, 1, $1)`, [longText(5200)])).toBe("TOO_MANY_WORDS:5200");
    });
  });

  it("onboarding grants welcome credits only once", async () => {
    await withTx(async (db) => {
      const u = await db.user("new@t.local");
      await db.as(u);
      await db.q(`select complete_onboarding('חדש', 1990, '{2}', '{1}')`);
      const { complete_onboarding: bal } = await db.one<{ complete_onboarding: number }>(`select complete_onboarding('חדש', 1990, '{2}', '{1}')`);
      expect(bal).toBe(5);
      expect(await db.err(`select complete_onboarding('קטין', 2015, '{2}', '{}')`)).toContain("READER_MUST_BE_ADULT");
    });
  });

  it("users cannot change their own balance, role or write ledger rows", async () => {
    await withTx(async (db) => {
      const u = await db.user("hack@t.local");
      await db.as(u);
      expect(await db.err(`update profiles set credit_balance = 999 where id=$1`, [u])).toContain("permission denied");
      expect(await db.err(`update profiles set role = 'admin' where id=$1`, [u])).toContain("permission denied");
      expect(await db.err(`insert into credit_transactions (user_id, amount, reason) values ($1, 100, 'admin_adjust')`, [u])).toContain("permission denied");
      expect(await db.err(`select admin_adjust_credits($1, 100, 'x')`, [u])).toContain("FORBIDDEN");
      await db.q(`update profiles set display_name = 'שם חדש' where id=$1`, [u]);
    });
  });

  it("admin adjustment is logged with before/after", async () => {
    await withTx(async (db) => {
      const admin = await db.user("a@t.local", { admin: true });
      const u = await db.user("u@t.local", { credits: 3 });
      await db.as(admin);
      await db.q(`select admin_adjust_credits($1, -2, 'תיקון')`, [u]);
      expect(await db.err(`select admin_adjust_credits($1, -5, 'תיקון')`, [u])).toContain("NEGATIVE_BALANCE");
      const log = await db.one<{ before: { credit_balance: number }; after: { credit_balance: number }; reason: string }>(
        `select * from admin_audit_log where target_id=$1`,
        [u],
      );
      expect(log.before.credit_balance).toBe(3);
      expect(log.after.credit_balance).toBe(1);
      expect(log.reason).toBe("תיקון");
    });
  });
});

describe("maintenance", () => {
  it("expires stale claims and closes overdue submissions with a partial refund", async () => {
    await withTx(async (db) => {
      const { admin, writer, readers, sid } = await setup(db);
      await db.as(admin);
      await db.q(`select admin_review_submission($1, true)`, [sid]);
      await readAndSubmit(db, readers[0], sid);
      await readAndSubmit(db, readers[1], sid);
      await db.as(readers[2]);
      const { claim_submission: stale } = await db.one<{ claim_submission: string }>(`select claim_submission($1)`, [sid]);

      await db.as(null);
      await db.q(`update reading_assignments set expires_at = now() - interval '1 minute' where id=$1`, [stale]);
      await db.q(`update submissions set deadline_at = now() - interval '1 minute' where id=$1`, [sid]);
      const { run_maintenance: res } = await db.one<{ run_maintenance: { expired: number; finalized: number } }>(`select run_maintenance()`);
      expect(res).toMatchObject({ expired: 1, finalized: 1 });

      const sub = await db.one<{ status: string }>(`select status from submissions where id=$1`, [sid]);
      expect(sub.status).toBe("report_ready");
      const refund = await db.one<{ amount: number }>(`select amount from credit_transactions where user_id=$1 and reason='refund'`, [writer]);
      expect(refund.amount).toBe(3); // floor(5 * 3/5)
    });
  });

  it("rejection refunds in full; deletion compensates readers holding it", async () => {
    await withTx(async (db) => {
      const { admin, writer, readers, sid } = await setup(db);
      await db.as(admin);
      expect(await db.err(`select admin_review_submission($1, false, '')`, [sid])).toContain("REASON_REQUIRED");
      await db.q(`select admin_review_submission($1, false, 'קצר מדי')`, [sid]);
      await db.as(writer);
      expect((await db.one<{ credit_balance: number }>(`select credit_balance from profiles where id=$1`, [writer])).credit_balance).toBe(5);

      const { create_submission: sid2 } = await db.one<{ create_submission: string }>(
        `select create_submission('שני', 2, null, null, null, 1, $1)`,
        [longText(3200)],
      );
      await db.as(admin);
      await db.q(`select admin_review_submission($1, true)`, [sid2]);
      await db.as(readers[0]);
      await db.q(`select claim_submission($1)`, [sid2]);
      await db.as(writer);
      await db.q(`select delete_submission($1)`, [sid2]);
      await db.as(null);
      expect(await db.q(`select * from submission_paragraphs where submission_id=$1`, [sid2])).toHaveLength(0);
      expect((await db.one<{ credit_balance: number }>(`select credit_balance from profiles where id=$1`, [readers[0]])).credit_balance).toBe(1);
    });
  });
});
