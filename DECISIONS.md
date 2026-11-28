# DECISIONS.md

Decisions taken where the spec was open. Newest last.

1. **Text stored as paragraphs in Postgres, not as files in Storage.** Drop-off marks and highlights reference a
   paragraph index, and RLS can protect each row ("reader with an active assignment"). The uploaded `.docx` is converted
   in memory (mammoth) and never stored. Deleting a submission cascades to text, responses and report.
2. **Business logic in SQL RPCs (SECURITY DEFINER)**, not in Edge Functions. Atomic (row locks prevent double-spend
   and panel over-fill), testable with plain SQL, and enforced no matter which client calls.
3. **Credit ledger + cached balance** via trigger with `CHECK (credit_balance >= 0)`.
4. **Pricing defaults:** 5-reader panel = 5 credits, 8-reader panel = 8 credits; reading = +1; helpful rating = +1 bonus
   and +1 reputation (not helpful = −1 reputation, no credit change). Writers start with 5 welcome credits (once).
5. **Charge on submit; refunds:** admin rejection → full refund. Deadline reached with fewer readers →
   `floor(cost × missing / panel)` refund. Author deletes → no refund; readers currently holding it get the reading reward.
6. **Free note ≥ 125 chars is required** (not "partial credit"): credits are integers, half a credit doesn't exist.
7. **Rating "helpful" is final** (one rating per response) so bonuses can't be farmed by toggling.
8. **Claims:** 48h hold, max 3 concurrent per reader, a reminder email at T−24h, expired holds return the slot to the
   queue (the reader may claim again). Readers lose access to the text once they submit.
9. **Queue:** genres from the reader's profile; a reader with no genres selected sees all genres. Readers must be 18+
   (birth year); writers have no age gate in the pilot (reading requires 18+ only, per spec).
10. **Admin approval stays manual** (spec), with an `auto_approve` setting in `app_settings` to switch it off later.
11. **Report computed live** from `get_report_data()` (anonymized JSON) in TypeScript, so it reflects helpfulness ratings
    and is unit-testable. `reports` row records finalization (partial / reader_count / time).
12. **Anonymity:** reader labels "קורא/ת 1…N" ordered by random response UUID; no reader ids/timestamps leave the RPC.
13. **Confidentiality is deterrence, not DRM:** copy/cut/context-menu/print/shortcuts blocked, selection allowed only to
    highlight, per-reader watermark (reader code + date), access log with IP, NDA acceptance per submission (IP + UA).
    Screenshots can't be prevented; the terms say so explicitly.
14. **Scheduler = `/api/cron`** (Vercel Cron or any scheduler) instead of pg_cron, so it also drains the email outbox and
    works identically locally. Emails are also flushed inline after the actions that create them.
15. **Email via outbox table** — SQL enqueues, Node sends (Resend REST API; console in dev). Retries up to 5 times.
16. **Auth:** Magic Link + Google in production. Local/dev adds email+password behind `NEXT_PUBLIC_DEV_PASSWORD_LOGIN`
    (also used by E2E), since local GoTrue has no SMTP.
17. **Local stack without Docker:** this environment can't pull images, so `scripts/dev-stack/start.sh` runs Postgres 16,
    GoTrue (supabase/auth) and PostgREST binaries plus a tiny gateway on :54321 that mimics Supabase URLs.
    `shim.sql` recreates Supabase roles; it must never run against a hosted project. With Docker, `supabase start` +
    the same migrations works too.
18. **shadcn/ui components hand-written** (registry not reachable from the build env) in the same style/API (cva + Slot).
19. **Seed texts are shorter than 3,000 words** (inserted directly) to keep the seed readable; validation applies to real submissions.
20. **Charts** are plain CSS bars (no chart library) — RTL-correct by construction, light, accessible labels. Revisit for
    radar chart / genre comparison in phase 3.
21. **Payments:** `packages.price_ils`, `payments`, `coupons` tables exist; `src/lib/payments/provider.ts` defines the
    `PaymentProvider` interface with a `NoopPaymentProvider`. No payment UI in phase 1.
22. **PWA:** manifest + minimal service worker that never caches submission text (navigation is network-only, offline page fallback).
