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

## Phase 2a — scope decided with an advisory "council" (5 perspectives + peer review)
23. **Phase 2 monetization is deferred until the pilot proves demand.** No real user has used the app yet; payments,
    invoicing, reader levels, publisher accounts, fast track, coupons, chapter upsells and PDF export answer none of the
    three open questions (reader supply, report value, review quality). Built instead (all from the original Phase 2 list or
    its prerequisites): automatic quality control + admin queue, invite codes, report feedback, pilot health dashboard,
    admin settings editor.
24. **Founder action now, code later:** apply for a Grow/Cardcom merchant account this week (approval takes weeks). When the
    pilot passes, integrate via the provider's hosted payment page + built-in tax invoices (no card data, no home-made
    invoicing) behind `src/lib/payments/provider.ts`. Confirm the invoice setup with an accountant.
25. **Quality checks** (`quality_reasons()`, trigger on `responses`): reading faster than `qc_max_wpm` (450 wpm) for the
    measured active time, scroll < `qc_min_scroll_pct` (90%), all five ratings identical, repetitive free note.
    Flags never block submission; a human decides: approve / warn (email, −1 reputation) / reject (hidden from report,
    reading credit revoked down to zero balance at most, −2 reputation, email). Consensus-based reader scoring was rejected:
    at N≈6 it punishes honest outliers and rewards herding.
26. **Invite codes**: `invite_required` setting (off by default, turn on for the pilot); codes can carry bonus credits —
    used to seed "house readers" so the first submissions get a panel. Invite link: `/login?invite=CODE`.
27. **Pilot success thresholds are explicit and editable** (`pilot_target_*`): median days to report ≤ 5, ≥ 40% of writers
    say they'll change their opening, ≥ 30% resubmit, ≤ 15% of reviews auto-flagged. Shown as pass/fail on `/admin/pilot`.
28. **Multi-action admin forms** use a hidden field set by the clicked button (`ActionForm`), because the submitter's
    name/value isn't reliably forwarded to server actions.
29. **Public share link for reports was rejected** for now: it would expose unpublished text and scores.
30. **Android APK = WebView shell around the deployed site** (`android/`), built without Gradle from Ubuntu packages
    (compiled against API 23, the only platform available offline, but **targetSdk 34** — Android 15+ refuses to install targetSdk < 24; the app uses no newer APIs; activity is `exported` as required from 31; use PWABuilder/Bubblewrap or a
    Gradle rebuild for the store). The server-rendered app can't be bundled offline. `FLAG_SECURE` blocks screenshots.
31. **Email OTP code login** added next to the magic link: inside the APK the email link opens in the browser (session would
    land there), and Google blocks OAuth in WebViews — so the APK (UA `PetachAndroid`) hides Google and asks for the
    6-digit code. Supabase email templates in `supabase/email-templates/` must include `{{ .Token }}`.
32. **Local SMTP sink** (`scripts/dev-stack/smtp-sink.mjs`) captures GoTrue emails into `.stack/mail/` so the real
    email-code flow is covered by E2E (`tests/e2e/auth.spec.ts`).
33. **Production:** https://petach-two.vercel.app (Vercel project `petach`, deployed from this repo with the Vercel CLI —
    the Vercel account isn't linked to GitHub yet, so pushes don't auto-deploy). Supabase project `petach`
    (ref `hudyosltgjlydfrgtiiu`, Frankfurt, free plan). Vercel Authentication protection disabled so the site is public.
34. **Next.js 15.5.29**: Vercel refused 15.5.4 (known vulnerability). Remaining `npm audit` item is in Next's bundled
    postcss and only fixed in Next 16 (major upgrade, deferred).
35. **Supabase free plan can't edit email templates without custom SMTP**, so production emails carry only the link
    (no 6-digit code), and the default sender only delivers to the Supabase organization's members. Login from the
    Android app therefore uses a hand-off: the link opens in the browser → `/auth/callback` can't exchange the code
    (the PKCE verifier lives in the app's WebView) → `/auth/open-app` shows "חזרה לאפליקציה" → `petach://auth?code=…`
    → the app loads `/auth/callback?code=…` and completes the login. **Before the pilot: configure custom SMTP**
    (e.g. Resend with a verified domain) — then upload `supabase/email-templates/*` and the code login works too.
36. **Visual redesign: "הסימנייה" (the bookmark).** Replaced the generic cream/serif/clay look. Tokens in `globals.css`:
    draft paper `#F3F5F2` (+ subtle paper grain), ink `#1D2B2A`, bookcloth green `#1E5B53` for actions, ribbon red
    `#C62E46` only where readers stopped, highlighter `#FFD84D` only for reader highlights. Type: Suez One (display),
    IBM Plex Sans Hebrew (UI), Frank Ruhl Libre only for manuscript text. Surfaces are "sheets" (3px radius, stacked-page
    shadow); actions are pills. One orchestrated motion: the ribbon dropping into the hero manuscript. Original line
    illustrations (`components/art/illustrations.tsx`) instead of stock photos. Copy rewritten without slash-gender forms
    (plural, nouns, infinitives); readers in reports are "קריאה 1…N". Questionnaire is one question per screen.
37. **Login = username + password, chosen once; no email at all** (owner's request). Sessions persist on the device
    (Supabase refresh-token cookie), so people sign in once. A password is required — a username alone would let anyone
    who knows the name read unpublished texts. Supabase Auth still needs an email, so each username maps to an internal
    address `u-<hex(utf8(lower(username)))>@u.petach.app` (`src/lib/username.ts` = `public.auth_email_for()`); signups are
    auto-confirmed and nothing is ever mailed there (the outbox skips these). Usernames: 3–24 chars, Hebrew/English
    letters, digits, `. _ -`, unique case-insensitively (`profiles.username`). Forgotten password: an admin issues a
    one-time temporary password from the user's admin page (logged as `user.password_reset`); users change it in their
    profile. Magic link, email code, Google sign-in and the APK email hand-off (#31, #35) were removed — the Android app
    now signs in directly inside the WebView. Email notifications are effectively off for username accounts.
