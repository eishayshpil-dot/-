# CLAUDE.md — פתיח (Petach)

## Product
Writers upload a book opening (3,000–5,000 words); a panel of 5–8 real readers reads it, marks where they lost interest
(paragraph-level), highlights sentences with reactions, and answers a questionnaire. The writer gets an anonymous,
data-driven report ("X of N would keep reading", drop-off heatmap, ratings, quotes). Readers earn credits; submitting
costs credits ("read to be read"). Hebrew, full RTL, mobile-first. **Phase 1 = free pilot, credits only, no payments.**
**Phase 2a (built)** = pilot hardening: auto quality checks + admin queue, invite codes, report feedback ("will you change
your opening?"), pilot health dashboard with targets, settings editor. Monetization is deferred until the pilot passes its
targets — see DECISIONS.md #23–29 before adding payment code.

## Stack
Next.js 15 App Router + TypeScript + Tailwind v4 (tokens in `src/app/globals.css`) · hand-written shadcn-style
components in `src/components/ui` · Supabase (Postgres, Auth, RLS) · Resend (optional) · Vitest · Playwright.

## Commands
```bash
npm run stack:reset   # local Supabase-compatible stack (no Docker): Postgres16 + GoTrue + PostgREST + gateway :54321, fresh DB + seed
npm run stack:start   # same, keep data
npm run dev           # http://localhost:3000  (needs .env.local — copy keys from .stack/keys.env)
npm run build && npm start
npm run typecheck && npm run lint
npm test              # unit (credits, text, report computation)
npm run test:db       # RLS + RPC flow against local DB (needs stack)
npm run test:e2e      # full browser flow (needs stack:reset + build/start)
```
Seed accounts (password `password123`, dev password login enabled by `NEXT_PUBLIC_DEV_PASSWORD_LOGIN=true`):
`admin@petach.local`, writers `noa@ / yoav@ / miri@petach.local`, readers `reader1..12@petach.local`.

## Architecture rules
- **All business logic that touches credits, status or other users' data lives in SQL** (`supabase/migrations/0003_rpc.sql`),
  (and `0005_pilot_quality.sql`) as `SECURITY DEFINER` functions that check `auth.uid()` and raise short error codes (`INSUFFICIENT_CREDITS:3`).
  The app maps codes to Hebrew in `src/lib/errors.ts`. Add new codes there.
- **RLS is default-deny** (`0002_rls.sql`). Direct table writes from the app are only: own profile columns
  (display_name, birth_year, genres), highlights on an active assignment, flags. Everything else = RPC.
- Readers see `submission_paragraphs` only while their assignment is `claimed`. Authors never read `responses` or
  `reading_assignments`; they get the anonymized `get_report_data()` payload, computed in `src/lib/report.ts` (pure, tested).
- `credit_transactions` is the ledger and source of truth; `profiles.credit_balance` is maintained by trigger
  (check constraint ≥ 0). `src/lib/credits.ts` mirrors SQL rules for display only.
- `countWords` (TS) must match `public.count_words` (SQL).
- Emails: SQL enqueues into `email_outbox`; `processOutbox()` (service role) sends via Resend or logs in dev.
  Called right after relevant actions and by `/api/cron` (every 15 min, `Authorization: Bearer $CRON_SECRET`),
  which also runs `run_maintenance()` (expire 48h claims, close overdue panels with partial refund, 24h reminders).
- Admin actions always call an `admin_*` RPC, which writes `admin_audit_log` with before/after + reason.
- The service-role client (`src/lib/supabase/service.ts`) is only for outbox/cron. Never for user-driven reads.

## Conventions
- Server Components by default; server actions in `src/app/actions/*`; client components suffixed by usage (`*-form.tsx`).
- RTL: use logical utilities (`ms-/me-/ps-/pe-/start-/end-`, `text-start`). `dir="ltr"` only for emails/codes/IPs.
- Copy: warm, personal, gender-inclusive Hebrew without slash forms: plural ("אתם", "הכותבים"), nouns or infinitives ("לקחת לקריאה"). Design tokens and rules: DECISIONS.md #36. Placeholders for legal text are marked `[PLACEHOLDER]`.
- Accessibility (WCAG 2.1 AA / IS 5568): real inputs behind custom chips (`sr-only peer`), labels on every field,
  visible focus, skip link, `aria-live` for counters/toasts, reduced-motion respected.
- Every new table: enable RLS + policies in a migration; add a DB test in `tests/db` for anything security-relevant.
- Don't put model names or secrets in commits.

## Layout
`src/app/(app)` signed-in shell (header + bottom nav) · `src/app/(reader)` immersive reading/questionnaire ·
`src/app/admin` admin (server-checked `requireAdmin` + RLS `is_admin()`) · `supabase/` migrations + seed ·
`scripts/dev-stack/` local stack · `DECISIONS.md` decision log.
