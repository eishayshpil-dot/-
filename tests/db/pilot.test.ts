// Phase 2a: quality control, invite codes, report feedback, pilot health. Requires the local stack.
import { describe, expect, it } from "vitest";
import { ANSWERS, longText, withTx, type Db } from "./helpers";

async function panel(db: Db) {
  const admin = await db.user("qa-admin@t.local", { admin: true });
  const writer = await db.user("qa-writer@t.local", { credits: 5 });
  const reader = await db.user("qa-reader@t.local", { read: [2] });
  await db.as(writer);
  const { create_submission: sid } = await db.one<{ create_submission: string }>(
    `select create_submission('בדיקת איכות', 2, null, null, null, 1, $1)`,
    [longText(4000)],
  );
  await db.as(admin);
  await db.q(`select admin_review_submission($1, true)`, [sid]);
  await db.as(reader);
  const { claim_submission: aid } = await db.one<{ claim_submission: string }>(`select claim_submission($1)`, [sid]);
  await db.q(`select accept_reading_nda($1)`, [aid]);
  return { admin, writer, reader, sid, aid };
}

describe("quality_reasons", () => {
  const ok = { ...ANSWERS(), ratings: { hook: 4, voice: 3, clarity: 5, protagonist: 4, pace: 2 }, note: "הפתיחה חזקה מאוד והקול של המספרת מיוחד, אבל באמצע הקצב נחלש ורציתי לדעת יותר על העבר של הגיבורה ועל מה שהיא רוצה." };
  it("passes a careful reading", async () => {
    await withTx(async (db) => {
      const { quality_reasons } = await db.one<{ quality_reasons: string[] }>(`select quality_reasons(4000, 1500, 100, $1)`, [JSON.stringify(ok)]);
      expect(quality_reasons).toEqual([]);
    });
  });
  it("flags speed-reading, shallow scroll, uniform scores and repetitive notes", async () => {
    await withTx(async (db) => {
      const bad = { ...ok, ratings: { hook: 3, voice: 3, clarity: 3, protagonist: 3, pace: 3 }, note: "טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב טוב" };
      const { quality_reasons } = await db.one<{ quality_reasons: string[] }>(`select quality_reasons(4000, 120, 40, $1)`, [JSON.stringify(bad)]);
      expect(quality_reasons.sort()).toEqual(["not_scrolled", "repetitive_note", "too_fast", "uniform_scores"]);
    });
  });
});

describe("quality queue", () => {
  it("auto-flags a rushed review; rejecting it hides it from the report and revokes the credit", async () => {
    await withTx(async (db) => {
      const { admin, writer, reader, sid, aid } = await panel(db);
      await db.as(reader);
      await db.q(`select save_progress($1, 100, 60)`, [aid]); // 1 minute for 4,000 words
      await db.q(`select submit_response($1, $2)`, [aid, JSON.stringify(ANSWERS())]);
      expect((await db.one<{ credit_balance: number }>(`select credit_balance from profiles where id=$1`, [reader])).credit_balance).toBe(1);

      await db.as(admin);
      const flag = await db.one<{ id: string; reasons: string[] }>(`select id, reasons from flags where submission_id=$1 and auto`, [sid]);
      expect(flag.reasons).toContain("too_fast");
      expect(await db.err(`select admin_review_quality($1, 'reject', '')`, [flag.id])).toContain("REASON_REQUIRED");
      await db.q(`select admin_review_quality($1, 'reject', 'קריאה מהירה מדי')`, [flag.id]);
      expect(await db.err(`select admin_review_quality($1, 'approve')`, [flag.id])).toContain("INVALID_STATUS");

      const { get_report_data: rep } = await db.one<{ get_report_data: { readers: unknown[] } }>(`select get_report_data($1)`, [sid]);
      expect(rep.readers).toHaveLength(0);
      await db.as(null);
      expect((await db.one<{ credit_balance: number; reputation: number }>(`select credit_balance, reputation from profiles where id=$1`, [reader]))).toMatchObject({ credit_balance: 0, reputation: -2 });
      expect(await db.q(`select * from email_outbox where to_user=$1 and template='quality_rejected'`, [reader])).toHaveLength(1);
      expect(await db.q(`select * from admin_audit_log where action='quality.reject' and admin_id=$1`, [admin])).toHaveLength(1);
      void writer;
    });
  });

  it("non-admins cannot review quality flags", async () => {
    await withTx(async (db) => {
      const { reader } = await panel(db);
      await db.as(reader);
      expect(await db.err(`select admin_review_quality(gen_random_uuid(), 'approve')`)).toContain("FORBIDDEN");
    });
  });
});

describe("invite codes", () => {
  it("are required when the setting is on, single-use, and can grant bonus credits", async () => {
    await withTx(async (db) => {
      const admin = await db.user("inv-admin@t.local", { admin: true });
      await db.as(admin);
      await db.q(`select admin_set_setting('invite_required', 'true'::jsonb, 'פיילוט')`);
      const { admin_create_invites: code } = await db.one<{ admin_create_invites: string }>(`select admin_create_invites(1, 'pilot', 1, 3, 'קוראי בית')`);
      expect(code).toMatch(/^PILOT-[A-F0-9]{6}$/);

      await db.as(null);
      const a = await db.one<{ id: string }>(`insert into auth.users (instance_id, id, aud, role, email) values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'inv1@t.local') returning id`);
      const b = await db.one<{ id: string }>(`insert into auth.users (instance_id, id, aud, role, email) values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'inv2@t.local') returning id`);

      await db.as(a.id);
      expect(await db.err(`select complete_onboarding('א', 1990, '{2}', '{}')`)).toContain("INVITE_REQUIRED");
      expect(await db.err(`select complete_onboarding('א', 1990, '{2}', '{}', null, null, 'NOPE-123')`)).toContain("INVALID_INVITE");
      const { complete_onboarding: bal } = await db.one<{ complete_onboarding: number }>(`select complete_onboarding('א', 1990, '{2}', '{}', null, null, $1)`, [code.toLowerCase()]);
      expect(bal).toBe(8); // 5 welcome + 3 bonus

      await db.as(b.id);
      expect(await db.err(`select complete_onboarding('ב', 1990, '{2}', '{}', null, null, $1)`, [code])).toContain("INVALID_INVITE");
      await db.as(admin);
      expect(await db.q(`select * from admin_audit_log where action in ('settings.update', 'invites.create') and admin_id=$1`, [admin])).toHaveLength(2);
    });
  });
});

describe("report feedback & pilot health", () => {
  it("only the author can answer, and health metrics reflect it", async () => {
    await withTx(async (db) => {
      const { admin, writer, reader, sid, aid } = await panel(db);
      await db.as(reader);
      await db.q(`select submit_response($1, $2)`, [aid, JSON.stringify(ANSWERS())]);
      await db.as(admin);
      await db.q(`select admin_finalize_now($1)`, [sid]);

      await db.as(reader);
      expect(await db.err(`select submit_report_feedback($1, 'yes')`, [sid])).toContain("NOT_FOUND");
      await db.as(writer);
      await db.q(`select submit_report_feedback($1, 'yes', 'אקצר את האמצע')`, [sid]);
      const { get_report_data: rep } = await db.one<{ get_report_data: { feedback: { will_change: string } } }>(`select get_report_data($1)`, [sid]);
      expect(rep.feedback.will_change).toBe("yes");

      expect(await db.err(`select admin_pilot_health()`)).toContain("FORBIDDEN");
      await db.as(admin);
      const { admin_pilot_health: h } = await db.one<{ admin_pilot_health: { feedback: { yes: number }; targets: { fill_days: number }; writers: number } }>(`select admin_pilot_health()`);
      expect(h.feedback.yes).toBeGreaterThanOrEqual(1);
      expect(h.targets.fill_days).toBe(5);
      expect(h.writers).toBeGreaterThan(0);
    });
  });
});
