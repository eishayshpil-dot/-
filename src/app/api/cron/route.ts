import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { processOutbox } from "@/lib/email/outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Run every ~15 minutes (Vercel Cron / any scheduler) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createServiceClient();
  const { data: maintenance, error } = await db.rpc("run_maintenance");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const emails = await processOutbox(100);
  return NextResponse.json({ maintenance, emails });
}
