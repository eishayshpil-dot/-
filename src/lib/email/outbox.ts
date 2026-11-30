import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { renderEmail } from "./templates";
import { isInternalEmail } from "@/lib/username";

async function send(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] to=${to} subject=${subject}\n${text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${await res.text()}`);
}

/** Sends pending emails from public.email_outbox. Safe to call often. */
export async function processOutbox(limit = 25): Promise<{ sent: number; failed: number }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { sent: 0, failed: 0 };
  const db = createServiceClient();
  const { data: rows } = await db
    .from("email_outbox")
    .select("id, template, payload, attempts, profiles:to_user (email, display_name)")
    .eq("status", "pending")
    .lt("attempts", 5)
    .order("created_at")
    .limit(limit);

  let sent = 0;
  let failed = 0;
  for (const row of rows ?? []) {
    const profile = row.profiles as unknown as { email: string | null; display_name: string | null } | null;
    if (!profile?.email || isInternalEmail(profile.email)) {
      // username accounts have no mailbox — nothing to send
      await db.from("email_outbox").update({ status: "failed", attempts: 5, last_error: "no email address (username account)" }).eq("id", row.id);
      continue;
    }
    const email = renderEmail(row.template, row.payload as Record<string, unknown>, profile.display_name ?? "");
    try {
      if (!email) throw new Error("unknown template");
      await send(profile.email, email.subject, email.text);
      await db.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), attempts: row.attempts + 1 }).eq("id", row.id);
      sent++;
    } catch (e) {
      const attempts = row.attempts + 1;
      await db
        .from("email_outbox")
        .update({ attempts, last_error: String(e).slice(0, 500), status: attempts >= 5 ? "failed" : "pending" })
        .eq("id", row.id);
      failed++;
    }
  }
  return { sent, failed };
}
