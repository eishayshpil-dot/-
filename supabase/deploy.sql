-- פתיח: כל המיגרציות בקובץ אחד, להדבקה ב-Supabase → SQL Editor → Run.
-- נוצר מ-supabase/migrations/*.sql. לא כולל seed ולא את scripts/dev-stack/shim.sql.

-- ===== supabase/migrations/0001_schema.sql =====
-- פתיח — schema (phase 1). Requires a Supabase project (auth schema, roles).
create extension if not exists pgcrypto with schema extensions;

-- ───────────── enums ─────────────
create type public.user_role as enum ('member', 'admin');
create type public.reader_level as enum ('new', 'active', 'verified', 'lead');
create type public.submission_status as enum ('pending_review', 'rejected', 'in_reading', 'report_ready');
create type public.assignment_status as enum ('claimed', 'completed', 'expired', 'abandoned');
create type public.continue_answer as enum ('yes', 'maybe', 'no');
create type public.reaction as enum ('love', 'confused', 'bored', 'surprised');
create type public.credit_reason as enum ('welcome', 'reading', 'helpful_bonus', 'submission', 'refund', 'admin_adjust');
create type public.flag_kind as enum ('leak', 'review_quality', 'other');
create type public.flag_status as enum ('open', 'resolved', 'dismissed');

-- ───────────── settings ─────────────
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value, description) values
  ('welcome_credits', '5', 'קרדיטי פתיחה לכותב חדש'),
  ('reading_reward', '1', 'קרדיטים על קריאה + שאלון מלא'),
  ('helpful_bonus', '1', 'בונוס על ביקורת שדורגה מועילה'),
  ('min_words', '3000', 'מינימום מילים בפתיח'),
  ('max_words', '5000', 'מקסימום מילים בפתיח'),
  ('claim_hours', '48', 'שעות שמירת מקום לקורא'),
  ('deadline_days', '7', 'ימים מאישור ועד תאריך היעד'),
  ('max_active_claims', '3', 'מספר פתיחים שקורא יכול להחזיק במקביל'),
  ('min_note_chars', '125', 'מינימום תווים בהערה החופשית'),
  ('auto_approve', 'false', 'אישור אוטומטי של פתיחים (בלי בדיקת מנהל)');

create or replace function public.setting_int(p_key text) returns int
language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::int from public.app_settings where key = p_key
$$;

create or replace function public.setting_bool(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((value #>> '{}')::boolean, false) from public.app_settings where key = p_key
$$;

-- ───────────── reference data ─────────────
create table public.genres (
  id serial primary key,
  name text not null unique,
  slug text not null unique,
  sort int not null default 0,
  active boolean not null default true
);

insert into public.genres (name, slug, sort) values
  ('פרוזה ספרותית', 'literary', 1),
  ('מתח ופשע', 'thriller', 2),
  ('רומנטיקה', 'romance', 3),
  ('פנטזיה ומד"ב', 'fantasy-scifi', 4),
  ('נוער (YA)', 'ya', 5),
  ('ילדים', 'children', 6),
  ('היסטורי', 'historical', 7),
  ('אוטוביוגרפיה וממואר', 'memoir', 8),
  ('עיון', 'nonfiction', 9);

create table public.packages (
  id serial primary key,
  name text not null,
  panel_size int not null check (panel_size between 1 and 20),
  speed text not null default 'standard' check (speed in ('standard', 'fast')),
  credit_cost int not null check (credit_cost >= 0),
  price_ils numeric(10, 2),            -- phase 2 (null = credits only)
  active boolean not null default true,
  sort int not null default 0
);

insert into public.packages (name, panel_size, speed, credit_cost, sort) values
  ('פאנל קטן — 5 קוראים', 5, 'standard', 5, 1),
  ('פאנל מורחב — 8 קוראים', 8, 'standard', 8, 2);

-- ───────────── people ─────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text check (char_length(display_name) <= 40),
  role public.user_role not null default 'member',
  reader_level public.reader_level not null default 'new',
  birth_year int check (birth_year between 1900 and 2100),
  read_genres int[] not null default '{}',
  write_genres int[] not null default '{}',
  credit_balance int not null default 0 check (credit_balance >= 0),
  reputation int not null default 0,
  reader_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  onboarded_at timestamptz,
  suspended_at timestamptz,
  suspended_reason text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- phase 2/3 placeholders (no UI yet)
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create table public.org_members (
  org_id uuid references public.organizations (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  role text not null default 'member',
  primary key (org_id, user_id)
);

-- ───────────── submissions ─────────────
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  genre_id int not null references public.genres (id),
  audience text check (char_length(audience) <= 80),
  blurb text check (char_length(blurb) <= 300),
  key_question text check (char_length(key_question) <= 300),
  word_count int not null,
  paragraph_count int not null,
  package_id int not null references public.packages (id),
  panel_size int not null,
  credit_cost int not null,
  status public.submission_status not null default 'pending_review',
  reject_reason text,
  readers_completed int not null default 0,
  deadline_at timestamptz,
  approved_at timestamptz,
  report_ready_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.submissions (status, genre_id);
create index on public.submissions (author_id);

create table public.submission_paragraphs (
  submission_id uuid not null references public.submissions (id) on delete cascade,
  idx int not null,
  body text not null,
  primary key (submission_id, idx)
);

-- ───────────── reading ─────────────
create table public.reading_assignments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  reader_id uuid not null references public.profiles (id) on delete cascade,
  status public.assignment_status not null default 'claimed',
  claimed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz,
  nda_accepted_at timestamptz,
  first_opened_at timestamptz,
  reminded_at timestamptz,
  max_scroll_pct int not null default 0 check (max_scroll_pct between 0 and 100),
  active_seconds int not null default 0,
  assigned_by uuid references public.profiles (id),
  unique (submission_id, reader_id)
);
create index on public.reading_assignments (reader_id, status);
create index on public.reading_assignments (submission_id, status);

create table public.dropoff_marks (
  assignment_id uuid primary key references public.reading_assignments (id) on delete cascade,
  paragraph_idx int not null,
  updated_at timestamptz not null default now()
);

create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.reading_assignments (id) on delete cascade,
  paragraph_idx int not null,
  start_offset int not null check (start_offset >= 0),
  end_offset int not null,
  quote text not null check (char_length(quote) <= 400),
  reaction public.reaction not null,
  note text check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  check (end_offset > start_offset)
);
create index on public.highlights (assignment_id);

create table public.questionnaire_templates (
  id serial primary key,
  name text not null,
  genre_id int references public.genres (id),
  schema jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.responses (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.reading_assignments (id) on delete cascade,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  template_id int references public.questionnaire_templates (id),
  answers jsonb not null,
  continue_answer public.continue_answer not null,
  helpful boolean,
  rated_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.responses (submission_id);

create table public.reports (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  partial boolean not null default false,
  reader_count int not null,
  generated_at timestamptz not null default now()
);

-- ───────────── economy ─────────────
create table public.credit_transactions (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null check (amount <> 0),
  reason public.credit_reason not null,
  ref_id uuid,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index on public.credit_transactions (user_id, created_at desc);

-- Ledger is the source of truth; balance is a cached projection.
create or replace function public.apply_credit_tx() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set credit_balance = credit_balance + new.amount where id = new.user_id;
  return new;
end $$;
create trigger credit_tx_apply after insert on public.credit_transactions
  for each row execute function public.apply_credit_tx();

create table public.payments (           -- phase 2
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  amount_ils numeric(10, 2) not null,
  provider text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table public.coupons (            -- phase 2
  code text primary key,
  credit_amount int,
  percent_off int,
  expires_at timestamptz,
  active boolean not null default true
);

-- ───────────── trust & safety ─────────────
create table public.nda_acceptances (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  scope text not null check (scope in ('signup', 'submission')),
  submission_id uuid references public.submissions (id) on delete set null,
  ip text,
  user_agent text,
  accepted_at timestamptz not null default now()
);

create table public.access_logs (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  submission_id uuid references public.submissions (id) on delete set null,
  action text not null,
  ip text,
  created_at timestamptz not null default now()
);
create index on public.access_logs (submission_id, created_at desc);

create table public.flags (
  id uuid primary key default gen_random_uuid(),
  kind public.flag_kind not null,
  reporter_id uuid references public.profiles (id) on delete set null,
  submission_id uuid references public.submissions (id) on delete set null,
  response_id uuid references public.responses (id) on delete set null,
  details text not null check (char_length(details) between 1 and 2000),
  status public.flag_status not null default 'open',
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.badges (             -- phase 3
  id serial primary key,
  slug text unique not null,
  name text not null,
  description text
);
create table public.user_badges (
  user_id uuid references public.profiles (id) on delete cascade,
  badge_id int references public.badges (id) on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create table public.admin_audit_log (
  id bigserial primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_table text,
  target_id text,
  before jsonb,
  after jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index on public.admin_audit_log (created_at desc);

create table public.analytics_events (
  id bigserial primary key,
  user_id uuid references public.profiles (id) on delete set null,
  name text not null,
  props jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.analytics_events (name, created_at);

create table public.email_outbox (
  id bigserial primary key,
  to_user uuid references public.profiles (id) on delete cascade,
  template text not null,
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index on public.email_outbox (status, created_at);

-- ===== supabase/migrations/0002_rls.sql =====
-- Row Level Security. Default is deny; every write path that touches money,
-- status or other people's data goes through SECURITY DEFINER RPCs (0003).

alter table public.app_settings enable row level security;
alter table public.genres enable row level security;
alter table public.packages enable row level security;
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_paragraphs enable row level security;
alter table public.reading_assignments enable row level security;
alter table public.dropoff_marks enable row level security;
alter table public.highlights enable row level security;
alter table public.questionnaire_templates enable row level security;
alter table public.responses enable row level security;
alter table public.reports enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.payments enable row level security;
alter table public.coupons enable row level security;
alter table public.nda_acceptances enable row level security;
alter table public.access_logs enable row level security;
alter table public.flags enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.analytics_events enable row level security;
alter table public.email_outbox enable row level security;

-- Nothing is exposed to anonymous visitors.
revoke all on all tables in schema public from anon;

-- Helper: does the current user hold an active (claimed) assignment for a submission?
create or replace function public.has_active_assignment(p_submission uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.reading_assignments
    where submission_id = p_submission and reader_id = auth.uid() and status = 'claimed'
  )
$$;

create or replace function public.owns_assignment(p_assignment uuid, p_only_active boolean default false) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.reading_assignments
    where id = p_assignment and reader_id = auth.uid()
      and (not p_only_active or status = 'claimed')
  )
$$;

-- ── reference data: readable by any signed-in user, writable by admin
create policy "read settings" on public.app_settings for select to authenticated using (true);
create policy "admin settings" on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read genres" on public.genres for select to authenticated using (true);
create policy "admin genres" on public.genres for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read packages" on public.packages for select to authenticated using (true);
create policy "admin packages" on public.packages for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read templates" on public.questionnaire_templates for select to authenticated using (true);
create policy "admin templates" on public.questionnaire_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read badges" on public.badges for select to authenticated using (true);

-- ── profiles: own row (limited columns), admin everything
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, birth_year, read_genres, write_genres) on public.profiles to authenticated;

-- ── submissions: author, admin, or a reader with an assignment (metadata only)
create policy "see submission" on public.submissions for select to authenticated using (
  author_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.reading_assignments a where a.submission_id = submissions.id and a.reader_id = auth.uid())
);
-- deletes go through delete_submission() so readers holding it are compensated
revoke insert, update, delete on public.submissions from authenticated;

-- ── text: author, admin, or reader with an ACTIVE assignment only
create policy "read text" on public.submission_paragraphs for select to authenticated using (
  public.is_admin()
  or exists (select 1 from public.submissions s where s.id = submission_id and s.author_id = auth.uid())
  or public.has_active_assignment(submission_id)
);
revoke insert, update, delete on public.submission_paragraphs from authenticated;

-- ── assignments: the reader and admins. Authors never see who reads them.
create policy "own assignments" on public.reading_assignments for select to authenticated using (reader_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.reading_assignments from authenticated;

create policy "own dropoff" on public.dropoff_marks for select to authenticated using (public.owns_assignment(assignment_id) or public.is_admin());
revoke insert, update, delete on public.dropoff_marks from authenticated;

create policy "own highlights" on public.highlights for select to authenticated using (public.owns_assignment(assignment_id) or public.is_admin());
create policy "add highlight" on public.highlights for insert to authenticated with check (public.owns_assignment(assignment_id, true));
create policy "remove highlight" on public.highlights for delete to authenticated using (public.owns_assignment(assignment_id, true));
revoke update on public.highlights from authenticated;

-- ── responses: reader (own) and admin. Authors read them only via get_report_data().
create policy "own responses" on public.responses for select to authenticated using (public.owns_assignment(assignment_id) or public.is_admin());
revoke insert, update, delete on public.responses from authenticated;

create policy "see report" on public.reports for select to authenticated using (
  public.is_admin() or exists (select 1 from public.submissions s where s.id = submission_id and s.author_id = auth.uid())
);
revoke insert, update, delete on public.reports from authenticated;

-- ── economy
create policy "own credits" on public.credit_transactions for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.credit_transactions from authenticated;
create policy "admin payments" on public.payments for select to authenticated using (public.is_admin());
create policy "admin coupons" on public.coupons for select to authenticated using (public.is_admin());

-- ── trust & safety
create policy "admin nda" on public.nda_acceptances for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.nda_acceptances from authenticated;
create policy "admin access logs" on public.access_logs for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.access_logs from authenticated;
create policy "see own flags" on public.flags for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy "file flag" on public.flags for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
revoke update, delete on public.flags from authenticated;

create policy "own badges" on public.user_badges for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin orgs" on public.organizations for select to authenticated using (public.is_admin());
create policy "admin org members" on public.org_members for select to authenticated using (public.is_admin() or user_id = auth.uid());

create policy "admin audit" on public.admin_audit_log for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.admin_audit_log from authenticated;

create policy "log own events" on public.analytics_events for insert to authenticated with check (user_id = auth.uid());
create policy "admin events" on public.analytics_events for select to authenticated using (public.is_admin());

-- email_outbox: no policies → only service_role (server) can touch it.
revoke all on public.email_outbox from authenticated;

-- ===== supabase/migrations/0003_rpc.sql =====
-- Business logic. All functions are SECURITY DEFINER with a pinned search_path,
-- check auth.uid() themselves, and raise short error codes that the app maps to
-- Hebrew messages (src/lib/errors.ts).

-- ───────────── helpers ─────────────
create or replace function public.count_words(p text) returns int
language sql immutable as $$
  select case when btrim(coalesce(p, '')) = '' then 0
              else array_length(regexp_split_to_array(btrim(p), '\s+'), 1) end
$$;

create or replace function public.partial_refund(p_cost int, p_panel int, p_completed int) returns int
language sql immutable as $$
  select case when p_panel <= 0 then 0
              else floor(p_cost::numeric * greatest(p_panel - p_completed, 0) / p_panel)::int end
$$;

create or replace function public.current_member() returns public.profiles
language plpgsql stable security definer set search_path = public as $$
declare v public.profiles;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v from public.profiles where id = auth.uid();
  if not found then raise exception 'NOT_AUTHENTICATED'; end if;
  if v.suspended_at is not null then raise exception 'SUSPENDED'; end if;
  return v;
end $$;

create or replace function public.require_admin() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  return auth.uid();
end $$;

create or replace function public.log_admin(p_action text, p_table text, p_id text, p_before jsonb, p_after jsonb, p_reason text)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_audit_log (admin_id, action, target_table, target_id, before, after, reason)
  values (auth.uid(), p_action, p_table, p_id, p_before, p_after, p_reason)
$$;

create or replace function public.enqueue_email(p_user uuid, p_template text, p_payload jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.email_outbox (to_user, template, payload) values (p_user, p_template, p_payload)
$$;

create or replace function public.track(p_name text, p_props jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.analytics_events (user_id, name, props) values (auth.uid(), p_name, coalesce(p_props, '{}'))
$$;

create or replace function public.is_adult(p_birth_year int) returns boolean
language sql stable as $$
  select p_birth_year is not null and extract(year from now())::int - p_birth_year >= 18
$$;

-- ───────────── onboarding ─────────────
create or replace function public.complete_onboarding(
  p_display_name text, p_birth_year int, p_read_genres int[], p_write_genres int[],
  p_ip text default null, p_user_agent text default null
) returns int
language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  v := public.current_member();
  if coalesce(btrim(p_display_name), '') = '' then raise exception 'DISPLAY_NAME_REQUIRED'; end if;
  if coalesce(array_length(p_read_genres, 1), 0) > 0 and not public.is_adult(p_birth_year) then
    raise exception 'READER_MUST_BE_ADULT';
  end if;

  update public.profiles set
    display_name = btrim(p_display_name),
    birth_year = p_birth_year,
    read_genres = coalesce(p_read_genres, '{}'),
    write_genres = coalesce(p_write_genres, '{}'),
    onboarded_at = coalesce(onboarded_at, now())
  where id = v.id;

  insert into public.nda_acceptances (user_id, scope, ip, user_agent) values (v.id, 'signup', p_ip, p_user_agent);

  if not exists (select 1 from public.credit_transactions where user_id = v.id and reason = 'welcome') then
    insert into public.credit_transactions (user_id, amount, reason, note)
    values (v.id, public.setting_int('welcome_credits'), 'welcome', 'קרדיטי פתיחה');
  end if;

  return (select credit_balance from public.profiles where id = v.id);
end $$;

-- ───────────── writer ─────────────
create or replace function public.create_submission(
  p_title text, p_genre_id int, p_audience text, p_blurb text, p_key_question text,
  p_package_id int, p_paragraphs text[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v public.profiles;
  pkg public.packages;
  words int := 0;
  paras text[];
  sid uuid;
  auto boolean := public.setting_bool('auto_approve');
begin
  v := public.current_member();
  if v.onboarded_at is null then raise exception 'NOT_ONBOARDED'; end if;
  if coalesce(btrim(p_title), '') = '' then raise exception 'TITLE_REQUIRED'; end if;
  if not exists (select 1 from public.genres where id = p_genre_id and active) then raise exception 'INVALID_GENRE'; end if;

  select array_agg(btrim(p) order by ord) into paras
  from unnest(p_paragraphs) with ordinality as t(p, ord) where btrim(p) <> '';
  if paras is null then raise exception 'TEXT_REQUIRED'; end if;
  if array_length(paras, 1) > 3000 then raise exception 'TOO_MANY_PARAGRAPHS'; end if;
  select coalesce(sum(public.count_words(p)), 0) into words from unnest(paras) p;
  if words < public.setting_int('min_words') then raise exception 'TOO_FEW_WORDS:%', words; end if;
  if words > public.setting_int('max_words') then raise exception 'TOO_MANY_WORDS:%', words; end if;

  select * into pkg from public.packages where id = p_package_id and active;
  if not found then raise exception 'INVALID_PACKAGE'; end if;
  if pkg.speed <> 'standard' or pkg.price_ils is not null then raise exception 'PACKAGE_NOT_AVAILABLE'; end if;

  -- lock the balance row to avoid double-spend
  perform 1 from public.profiles where id = v.id for update;
  if (select credit_balance from public.profiles where id = v.id) < pkg.credit_cost then
    raise exception 'INSUFFICIENT_CREDITS:%', pkg.credit_cost - (select credit_balance from public.profiles where id = v.id);
  end if;

  insert into public.submissions (
    author_id, title, genre_id, audience, blurb, key_question, word_count, paragraph_count,
    package_id, panel_size, credit_cost, status, approved_at, deadline_at
  ) values (
    v.id, btrim(p_title), p_genre_id, nullif(btrim(p_audience), ''), nullif(btrim(p_blurb), ''),
    nullif(btrim(p_key_question), ''), words, array_length(paras, 1),
    pkg.id, pkg.panel_size, pkg.credit_cost,
    case when auto then 'in_reading'::submission_status else 'pending_review'::submission_status end,
    case when auto then now() end,
    case when auto then now() + make_interval(days => public.setting_int('deadline_days')) end
  ) returning id into sid;

  insert into public.submission_paragraphs (submission_id, idx, body)
  select sid, (ord - 1)::int, p from unnest(paras) with ordinality as t(p, ord);

  if pkg.credit_cost > 0 then
    insert into public.credit_transactions (user_id, amount, reason, ref_id, note)
    values (v.id, -pkg.credit_cost, 'submission', sid, btrim(p_title));
  end if;

  perform public.track('submission_created', jsonb_build_object('submission_id', sid, 'words', words, 'panel', pkg.panel_size));
  return sid;
end $$;

-- Author deletes a submission. Readers currently holding it are paid for their time;
-- the author is not refunded (they chose to withdraw).
create or replace function public.delete_submission(p_submission uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.profiles; s public.submissions; a record;
begin
  v := public.current_member();
  select * into s from public.submissions where id = p_submission for update;
  if not found or s.author_id <> v.id then raise exception 'NOT_FOUND'; end if;
  for a in select reader_id from public.reading_assignments where submission_id = s.id and status = 'claimed' loop
    insert into public.credit_transactions (user_id, amount, reason, note)
    values (a.reader_id, public.setting_int('reading_reward'), 'reading', 'פיצוי — הפתיח נמחק על ידי הכותב');
  end loop;
  delete from public.submissions where id = s.id;
end $$;

-- ───────────── reader ─────────────
create or replace function public.reader_can_take(p_reader public.profiles, s public.submissions) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_reader.onboarded_at is null then return 'NOT_ONBOARDED'; end if;
  if not public.is_adult(p_reader.birth_year) then return 'READER_MUST_BE_ADULT'; end if;
  if s.status <> 'in_reading' or s.deadline_at <= now() then return 'NOT_OPEN'; end if;
  if s.author_id = p_reader.id then return 'OWN_SUBMISSION'; end if;
  if exists (select 1 from public.reading_assignments where submission_id = s.id and reader_id = p_reader.id and status in ('claimed', 'completed')) then
    return 'ALREADY_TAKEN';
  end if;
  if (select count(*) from public.reading_assignments where submission_id = s.id and status in ('claimed', 'completed')) >= s.panel_size then
    return 'PANEL_FULL';
  end if;
  return null;
end $$;

create or replace function public.get_queue()
returns table (
  submission_id uuid, title text, genre_id int, genre_name text, blurb text, audience text,
  word_count int, deadline_at timestamptz, reward int, open_slots int
)
language plpgsql stable security definer set search_path = public as $$
declare v public.profiles;
begin
  v := public.current_member();
  return query
  select s.id, s.title, s.genre_id, g.name, s.blurb, s.audience, s.word_count, s.deadline_at,
         public.setting_int('reading_reward'),
         (s.panel_size - (select count(*) from public.reading_assignments a
                          where a.submission_id = s.id and a.status in ('claimed', 'completed')))::int
  from public.submissions s join public.genres g on g.id = s.genre_id
  where public.reader_can_take(v, s) is null
    and (cardinality(v.read_genres) = 0 or s.genre_id = any (v.read_genres))
  order by s.deadline_at asc;
end $$;

create or replace function public.claim_submission(p_submission uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.profiles; s public.submissions; err text; aid uuid;
begin
  v := public.current_member();
  select * into s from public.submissions where id = p_submission for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  err := public.reader_can_take(v, s);
  if err is not null then raise exception '%', err; end if;
  if (select count(*) from public.reading_assignments where reader_id = v.id and status = 'claimed') >= public.setting_int('max_active_claims') then
    raise exception 'TOO_MANY_ACTIVE';
  end if;

  insert into public.reading_assignments (submission_id, reader_id, status, claimed_at, expires_at)
  values (s.id, v.id, 'claimed', now(), now() + make_interval(hours => public.setting_int('claim_hours')))
  on conflict (submission_id, reader_id) do update
    set status = 'claimed', claimed_at = now(), expires_at = excluded.expires_at,
        completed_at = null, reminded_at = null
  returning id into aid;
  return aid;
end $$;

create or replace function public.accept_reading_nda(p_assignment uuid, p_ip text default null, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a public.reading_assignments;
begin
  perform public.current_member();
  select * into a from public.reading_assignments where id = p_assignment and reader_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.nda_acceptances (user_id, scope, submission_id, ip, user_agent)
  values (auth.uid(), 'submission', a.submission_id, p_ip, p_user_agent);
  update public.reading_assignments set nda_accepted_at = now() where id = a.id and nda_accepted_at is null;
end $$;

-- Called every time the reading screen opens: writes the access log.
create or replace function public.open_reading(p_assignment uuid, p_ip text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a public.reading_assignments;
begin
  perform public.current_member();
  select * into a from public.reading_assignments where id = p_assignment and reader_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.nda_accepted_at is null then raise exception 'NDA_REQUIRED'; end if;
  insert into public.access_logs (user_id, submission_id, action, ip)
  values (auth.uid(), a.submission_id, case when a.first_opened_at is null then 'open' else 'resume' end, p_ip);
  if a.first_opened_at is null then
    update public.reading_assignments set first_opened_at = now() where id = a.id;
    perform public.track('reading_started', jsonb_build_object('submission_id', a.submission_id));
  end if;
end $$;

create or replace function public.save_progress(p_assignment uuid, p_scroll_pct int, p_seconds int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.reading_assignments
  set max_scroll_pct = greatest(max_scroll_pct, least(greatest(coalesce(p_scroll_pct, 0), 0), 100)),
      active_seconds = active_seconds + least(greatest(coalesce(p_seconds, 0), 0), 120)
  where id = p_assignment and reader_id = auth.uid() and status = 'claimed';
end $$;

create or replace function public.set_dropoff(p_assignment uuid, p_paragraph_idx int)
returns void language plpgsql security definer set search_path = public as $$
declare a public.reading_assignments;
begin
  perform public.current_member();
  select * into a from public.reading_assignments where id = p_assignment and reader_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_paragraph_idx is null then
    delete from public.dropoff_marks where assignment_id = a.id;
    return;
  end if;
  if not exists (select 1 from public.submission_paragraphs where submission_id = a.submission_id and idx = p_paragraph_idx) then
    raise exception 'INVALID_PARAGRAPH';
  end if;
  insert into public.dropoff_marks (assignment_id, paragraph_idx) values (a.id, p_paragraph_idx)
  on conflict (assignment_id) do update set paragraph_idx = excluded.paragraph_idx, updated_at = now();
  perform public.track('dropoff_marked', jsonb_build_object('submission_id', a.submission_id, 'paragraph', p_paragraph_idx));
end $$;

-- Picks the questionnaire template for a genre (genre-specific first, then default).
create or replace function public.template_for_genre(p_genre int) returns public.questionnaire_templates
language sql stable security definer set search_path = public as $$
  select * from public.questionnaire_templates
  where active and (genre_id = p_genre or genre_id is null)
  order by genre_id nulls last, id desc limit 1
$$;

create or replace function public.finalize_submission(p_submission uuid, p_partial boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions; refund int;
begin
  select * into s from public.submissions where id = p_submission for update;
  if not found or s.status <> 'in_reading' then return; end if;

  update public.submissions set status = 'report_ready', report_ready_at = now() where id = s.id;
  update public.reading_assignments set status = 'abandoned' where submission_id = s.id and status = 'claimed';
  insert into public.reports (submission_id, partial, reader_count) values (s.id, p_partial, s.readers_completed)
  on conflict (submission_id) do update set partial = excluded.partial, reader_count = excluded.reader_count, generated_at = now();

  refund := public.partial_refund(s.credit_cost, s.panel_size, s.readers_completed);
  if p_partial and refund > 0 then
    insert into public.credit_transactions (user_id, amount, reason, ref_id, note)
    values (s.author_id, refund, 'refund', s.id, 'זיכוי חלקי — הפאנל לא התמלא עד תאריך היעד');
  end if;

  perform public.enqueue_email(s.author_id, 'report_ready', jsonb_build_object(
    'submission_id', s.id, 'title', s.title, 'readers', s.readers_completed,
    'panel', s.panel_size, 'partial', p_partial, 'refund', case when p_partial then refund else 0 end));
end $$;

create or replace function public.submit_response(p_assignment uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v public.profiles; a public.reading_assignments; s public.submissions;
  tpl public.questionnaire_templates;
  k text; r int; reward int := public.setting_int('reading_reward');
  finalized boolean := false;
begin
  v := public.current_member();
  select * into a from public.reading_assignments where id = p_assignment and reader_id = v.id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.status <> 'claimed' then raise exception 'ASSIGNMENT_CLOSED'; end if;
  select * into s from public.submissions where id = a.submission_id for update;
  if s.status <> 'in_reading' then raise exception 'ASSIGNMENT_CLOSED'; end if;

  -- validate the core questions (extra template questions are stored as-is)
  if coalesce(p_answers ->> 'continue', '') not in ('yes', 'maybe', 'no') then raise exception 'ANSWER_CONTINUE'; end if;
  foreach k in array array['hook', 'voice', 'clarity', 'protagonist', 'pace'] loop
    begin
      r := (p_answers -> 'ratings' ->> k)::int;
    exception when others then r := null;
    end;
    if r is null or r < 1 or r > 5 then raise exception 'ANSWER_RATINGS'; end if;
  end loop;
  if coalesce(btrim(p_answers ->> 'about'), '') = '' or char_length(p_answers ->> 'about') > 300 then raise exception 'ANSWER_ABOUT'; end if;
  if char_length(coalesce(p_answers ->> 'strongest', '')) > 1000 or char_length(coalesce(p_answers ->> 'weakest', '')) > 1000 then
    raise exception 'ANSWER_TOO_LONG';
  end if;
  if char_length(btrim(coalesce(p_answers ->> 'note', ''))) < public.setting_int('min_note_chars')
     or char_length(p_answers ->> 'note') > 3000 then
    raise exception 'ANSWER_NOTE';
  end if;
  if s.key_question is not null and coalesce(btrim(p_answers ->> 'key_answer'), '') = '' then raise exception 'ANSWER_KEY'; end if;

  tpl := public.template_for_genre(s.genre_id);
  insert into public.responses (assignment_id, submission_id, template_id, answers, continue_answer)
  values (a.id, s.id, tpl.id, p_answers, (p_answers ->> 'continue')::continue_answer);

  update public.reading_assignments set status = 'completed', completed_at = now() where id = a.id;
  update public.submissions set readers_completed = readers_completed + 1 where id = s.id
  returning * into s;

  if reward > 0 then
    insert into public.credit_transactions (user_id, amount, reason, ref_id, note)
    values (v.id, reward, 'reading', s.id, 'קריאה ושאלון');
    perform public.enqueue_email(v.id, 'credits_received', jsonb_build_object('amount', reward, 'title', s.title));
  end if;
  perform public.track('reading_completed', jsonb_build_object('submission_id', s.id, 'continue', p_answers ->> 'continue'));

  if s.readers_completed >= s.panel_size then
    perform public.finalize_submission(s.id, false);
    finalized := true;
  end if;

  return jsonb_build_object(
    'credits_awarded', reward,
    'balance', (select credit_balance from public.profiles where id = v.id),
    'report_finalized', finalized);
end $$;

-- ───────────── report ─────────────
create or replace function public.get_report_data(p_submission uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.submissions; rep public.reports;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into s from public.submissions where id = p_submission;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.is_admin() and (s.author_id <> auth.uid() or s.status <> 'report_ready') then raise exception 'NOT_FOUND'; end if;
  select * into rep from public.reports where submission_id = s.id;

  -- No reader ids, names or timestamps leave this function.
  return jsonb_build_object(
    'submission', jsonb_build_object(
      'id', s.id, 'title', s.title, 'genre', (select name from public.genres where id = s.genre_id),
      'genre_id', s.genre_id, 'panel_size', s.panel_size, 'key_question', s.key_question,
      'word_count', s.word_count, 'status', s.status, 'report_ready_at', s.report_ready_at,
      'partial', coalesce(rep.partial, false)),
    'paragraphs', coalesce((select jsonb_agg(jsonb_build_object('idx', p.idx, 'body', p.body) order by p.idx)
                            from public.submission_paragraphs p where p.submission_id = s.id), '[]'),
    'readers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'response_id', r.id,
        'continue', r.continue_answer,
        'answers', r.answers,
        'helpful', r.helpful,
        'dropoff_idx', d.paragraph_idx,
        'max_scroll_pct', a.max_scroll_pct,
        'highlights', coalesce((select jsonb_agg(jsonb_build_object(
                          'paragraph_idx', h.paragraph_idx, 'start', h.start_offset, 'end', h.end_offset,
                          'quote', h.quote, 'reaction', h.reaction, 'note', h.note))
                        from public.highlights h where h.assignment_id = a.id), '[]')
      ) order by r.id)
      from public.responses r
      join public.reading_assignments a on a.id = r.assignment_id
      left join public.dropoff_marks d on d.assignment_id = a.id
      where r.submission_id = s.id), '[]')
  );
end $$;

-- Author rates a review once. Helpful → reader gets a bonus and +1 reputation.
create or replace function public.rate_response(p_response uuid, p_helpful boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.responses; s public.submissions; reader uuid;
begin
  perform public.current_member();
  select * into r from public.responses where id = p_response for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from public.submissions where id = r.submission_id;
  if s.author_id <> auth.uid() or s.status <> 'report_ready' then raise exception 'NOT_FOUND'; end if;
  if r.helpful is not null then raise exception 'ALREADY_RATED'; end if;
  if p_helpful is null then raise exception 'INVALID'; end if;

  update public.responses set helpful = p_helpful, rated_at = now() where id = r.id;
  select reader_id into reader from public.reading_assignments where id = r.assignment_id;
  update public.profiles set reputation = reputation + case when p_helpful then 1 else -1 end where id = reader;
  if p_helpful and public.setting_int('helpful_bonus') > 0 then
    insert into public.credit_transactions (user_id, amount, reason, ref_id, note)
    values (reader, public.setting_int('helpful_bonus'), 'helpful_bonus', s.id, 'הכותב/ת דירג/ה את הביקורת כמועילה');
  end if;
end $$;

-- ───────────── maintenance (server cron) ─────────────
create or replace function public.run_maintenance() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_expired int; n_final int := 0; n_remind int; s record;
begin
  with x as (
    update public.reading_assignments set status = 'expired'
    where status = 'claimed' and expires_at <= now() returning 1)
  select count(*) into n_expired from x;

  for s in select id from public.submissions where status = 'in_reading' and deadline_at <= now() loop
    perform public.finalize_submission(s.id, true);
    n_final := n_final + 1;
  end loop;

  with x as (
    update public.reading_assignments a set reminded_at = now()
    from public.submissions sub
    where a.submission_id = sub.id and a.status = 'claimed' and a.reminded_at is null
      and a.expires_at - now() <= interval '24 hours'
    returning a.reader_id, sub.title, a.expires_at)
  , q as (
    insert into public.email_outbox (to_user, template, payload)
    select reader_id, 'claim_reminder', jsonb_build_object('title', title, 'expires_at', expires_at) from x
    returning 1)
  select count(*) into n_remind from q;

  return jsonb_build_object('expired', n_expired, 'finalized', n_final, 'reminders', n_remind);
end $$;

-- ───────────── admin ─────────────
create or replace function public.admin_review_submission(p_submission uuid, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions; after public.submissions;
begin
  perform public.require_admin();
  select * into s from public.submissions where id = p_submission for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if s.status <> 'pending_review' then raise exception 'INVALID_STATUS'; end if;
  if p_approve then
    update public.submissions set status = 'in_reading', approved_at = now(),
      deadline_at = now() + make_interval(days => public.setting_int('deadline_days'))
    where id = s.id returning * into after;
    perform public.enqueue_email(s.author_id, 'submission_approved', jsonb_build_object('submission_id', s.id, 'title', s.title, 'deadline_at', after.deadline_at));
  else
    if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
    update public.submissions set status = 'rejected', reject_reason = p_reason where id = s.id returning * into after;
    if s.credit_cost > 0 then
      insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_by)
      values (s.author_id, s.credit_cost, 'refund', s.id, 'החזר — הפתיח לא אושר', auth.uid());
    end if;
    perform public.enqueue_email(s.author_id, 'submission_rejected', jsonb_build_object('submission_id', s.id, 'title', s.title, 'reason', p_reason));
  end if;
  perform public.log_admin(case when p_approve then 'submission.approve' else 'submission.reject' end,
    'submissions', s.id::text, jsonb_build_object('status', s.status), jsonb_build_object('status', after.status), p_reason);
end $$;

create or replace function public.admin_assign_reader(p_submission uuid, p_reader uuid, p_reason text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.submissions; r public.profiles; aid uuid;
begin
  perform public.require_admin();
  select * into s from public.submissions where id = p_submission for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if s.status <> 'in_reading' then raise exception 'INVALID_STATUS'; end if;
  select * into r from public.profiles where id = p_reader;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.id = s.author_id then raise exception 'OWN_SUBMISSION'; end if;
  if r.suspended_at is not null then raise exception 'SUSPENDED'; end if;
  if exists (select 1 from public.reading_assignments where submission_id = s.id and reader_id = r.id and status in ('claimed', 'completed')) then
    raise exception 'ALREADY_TAKEN';
  end if;
  if (select count(*) from public.reading_assignments where submission_id = s.id and status in ('claimed', 'completed')) >= s.panel_size then
    raise exception 'PANEL_FULL';
  end if;

  insert into public.reading_assignments (submission_id, reader_id, status, claimed_at, expires_at, assigned_by)
  values (s.id, r.id, 'claimed', now(), now() + make_interval(hours => public.setting_int('claim_hours')), auth.uid())
  on conflict (submission_id, reader_id) do update
    set status = 'claimed', claimed_at = now(), expires_at = excluded.expires_at, assigned_by = auth.uid(), reminded_at = null
  returning id into aid;

  perform public.enqueue_email(r.id, 'new_assignment', jsonb_build_object('assignment_id', aid, 'title', s.title));
  perform public.log_admin('submission.assign_reader', 'reading_assignments', aid::text, null,
    jsonb_build_object('submission_id', s.id, 'reader_id', r.id), p_reason);
  return aid;
end $$;

create or replace function public.admin_extend_deadline(p_submission uuid, p_deadline timestamptz, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions;
begin
  perform public.require_admin();
  select * into s from public.submissions where id = p_submission for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if s.status <> 'in_reading' then raise exception 'INVALID_STATUS'; end if;
  if p_deadline <= now() then raise exception 'INVALID_DATE'; end if;
  update public.submissions set deadline_at = p_deadline where id = s.id;
  perform public.log_admin('submission.extend_deadline', 'submissions', s.id::text,
    jsonb_build_object('deadline_at', s.deadline_at), jsonb_build_object('deadline_at', p_deadline), p_reason);
end $$;

create or replace function public.admin_finalize_now(p_submission uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions;
begin
  perform public.require_admin();
  select * into s from public.submissions where id = p_submission;
  if not found or s.status <> 'in_reading' then raise exception 'INVALID_STATUS'; end if;
  perform public.finalize_submission(s.id, s.readers_completed < s.panel_size);
  perform public.log_admin('submission.finalize', 'submissions', s.id::text, jsonb_build_object('status', s.status),
    jsonb_build_object('status', 'report_ready', 'readers', s.readers_completed), p_reason);
end $$;

create or replace function public.admin_adjust_credits(p_user uuid, p_amount int, p_reason text, p_ref uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare before_bal int; after_bal int;
begin
  perform public.require_admin();
  if p_amount is null or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select credit_balance into before_bal from public.profiles where id = p_user for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if before_bal + p_amount < 0 then raise exception 'NEGATIVE_BALANCE'; end if;
  insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_by)
  values (p_user, p_amount, case when p_ref is null then 'admin_adjust' else 'refund' end::credit_reason, p_ref, p_reason, auth.uid());
  select credit_balance into after_bal from public.profiles where id = p_user;
  perform public.log_admin('credits.adjust', 'profiles', p_user::text,
    jsonb_build_object('credit_balance', before_bal), jsonb_build_object('credit_balance', after_bal, 'amount', p_amount), p_reason);
  return after_bal;
end $$;

create or replace function public.admin_update_user(
  p_user uuid, p_role user_role default null, p_level reader_level default null,
  p_suspend boolean default null, p_reason text default null
) returns void language plpgsql security definer set search_path = public as $$
declare b public.profiles; a public.profiles;
begin
  perform public.require_admin();
  select * into b from public.profiles where id = p_user for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_user = auth.uid() and (p_role = 'member' or p_suspend) then raise exception 'CANNOT_DEMOTE_SELF'; end if;
  update public.profiles set
    role = coalesce(p_role, role),
    reader_level = coalesce(p_level, reader_level),
    suspended_at = case when p_suspend is null then suspended_at when p_suspend then coalesce(suspended_at, now()) else null end,
    suspended_reason = case when p_suspend is null then suspended_reason when p_suspend then p_reason else null end
  where id = p_user returning * into a;
  perform public.log_admin('user.update', 'profiles', p_user::text,
    jsonb_build_object('role', b.role, 'reader_level', b.reader_level, 'suspended', b.suspended_at is not null),
    jsonb_build_object('role', a.role, 'reader_level', a.reader_level, 'suspended', a.suspended_at is not null), p_reason);
end $$;

create or replace function public.admin_resolve_flag(p_flag uuid, p_status flag_status, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare f public.flags;
begin
  perform public.require_admin();
  select * into f from public.flags where id = p_flag for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.flags set status = p_status, resolved_by = auth.uid(), resolved_at = now() where id = f.id;
  perform public.log_admin('flag.resolve', 'flags', f.id::text, jsonb_build_object('status', f.status), jsonb_build_object('status', p_status), p_reason);
end $$;

create or replace function public.admin_stats(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'submissions_day', (select count(*) from public.submissions where created_at >= now() - interval '1 day'),
    'submissions_week', (select count(*) from public.submissions where created_at >= now() - interval '7 days'),
    'submissions_month', (select count(*) from public.submissions where created_at >= now() - interval '30 days'),
    'submissions_range', (select count(*) from public.submissions where created_at between p_from and p_to),
    'pending_review', (select count(*) from public.submissions where status = 'pending_review'),
    'in_reading', (select count(*) from public.submissions where status = 'in_reading'),
    'completion_rate', (select round(100.0 * count(*) filter (where status = 'completed') / nullif(count(*) filter (where status <> 'claimed'), 0), 1)
                        from public.reading_assignments where claimed_at between p_from and p_to),
    'avg_hours_to_report', (select round(extract(epoch from avg(report_ready_at - approved_at)) / 3600.0, 1)
                            from public.submissions where report_ready_at between p_from and p_to),
    'active_readers_30d', (select count(distinct reader_id) from public.reading_assignments
                           where status = 'completed' and completed_at >= now() - interval '30 days'),
    'returning_writers', (select count(*) from (select author_id from public.submissions group by author_id having count(*) > 1) t),
    'total_users', (select count(*) from public.profiles),
    'open_flags', (select count(*) from public.flags where status = 'open'),
    'continue_by_genre', coalesce((
      select jsonb_agg(jsonb_build_object('genre', g.name, 'responses', t.n, 'continue_pct', t.pct) order by t.pct desc)
      from (select s.genre_id, count(*) n,
                   round(100.0 * count(*) filter (where r.continue_answer = 'yes') / count(*), 1) pct
            from public.responses r join public.submissions s on s.id = r.submission_id
            where r.created_at between p_from and p_to group by s.genre_id) t
      join public.genres g on g.id = t.genre_id), '[]'),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'submissions', coalesce(sc.n, 0), 'readings', coalesce(rc.n, 0)) order by d)
      from generate_series(date_trunc('day', p_from), date_trunc('day', p_to), interval '1 day') d
      left join (select date_trunc('day', created_at) as dd, count(*) n from public.submissions group by 1) sc on sc.dd = d
      left join (select date_trunc('day', completed_at) as dd, count(*) n from public.reading_assignments where status = 'completed' group by 1) rc on rc.dd = d
    ), '[]')
  );
end $$;

-- ───────────── execute grants ─────────────
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
-- internal helpers: not callable from the API
revoke execute on function public.finalize_submission(uuid, boolean) from authenticated;
revoke execute on function public.run_maintenance() from authenticated;
revoke execute on function public.enqueue_email(uuid, text, jsonb) from authenticated;
revoke execute on function public.log_admin(text, text, text, jsonb, jsonb, text) from authenticated;
revoke execute on function public.apply_credit_tx() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;

-- ===== supabase/migrations/0004_content.sql =====
-- Default questionnaire template. Core question ids (continue, ratings, about,
-- strongest, weakest, key_answer, note) are validated by submit_response();
-- extra questions added in admin are stored under answers.extra.
insert into public.questionnaire_templates (name, genre_id, schema) values (
  'שאלון ברירת מחדל', null,
  '{
    "questions": [
      {"id": "continue", "type": "choice", "required": true,
       "label": "האם הייתם ממשיכים לפרק הבא?",
       "options": [{"value": "yes", "label": "כן"}, {"value": "maybe", "label": "אולי"}, {"value": "no", "label": "לא"}]},
      {"id": "ratings", "type": "ratings", "required": true, "label": "דרגו מ-1 עד 5",
       "items": [
         {"id": "hook", "label": "ההוק", "hint": "עד כמה הפתיחה תפסה אתכם"},
         {"id": "voice", "label": "הקול", "hint": "קול מספר ייחודי ואמין"},
         {"id": "clarity", "label": "הבהירות", "hint": "הבנתם מה קורה ולמי"},
         {"id": "protagonist", "label": "הגיבור/ה", "hint": "אכפת לכם ממנו/ה"},
         {"id": "pace", "label": "הקצב", "hint": "לא איטי מדי ולא דוחס מדי"}
       ]},
      {"id": "about", "type": "text", "required": true, "maxLength": 300, "label": "במשפט אחד: על מה לדעתכם הספר?"},
      {"id": "strongest", "type": "textarea", "required": false, "maxLength": 1000, "label": "מה הרגע הכי חזק?"},
      {"id": "weakest", "type": "textarea", "required": false, "maxLength": 1000, "label": "ומה הרגע הכי חלש?"},
      {"id": "key_answer", "type": "key_question", "required": true, "maxLength": 1000},
      {"id": "note", "type": "textarea", "required": true, "minLength": 125, "maxLength": 3000,
       "label": "כמה מילים חופשיות לכותב/ת",
       "hint": "מה הייתם רוצים שהכותב/ת יידע/תדע? לפחות 125 תווים — זה מה שהופך תגובה לשימושית."}
    ]
  }'::jsonb
);

-- ===== supabase/migrations/0005_pilot_quality.sql =====
-- Phase 2a (council-approved scope): make the pilot trustworthy and measurable.
-- 1) automatic review quality checks + admin quality queue
-- 2) invite codes for the pilot
-- 3) writer feedback on the report ("will you change your opening?")
-- 4) pilot health metrics with explicit success thresholds

-- ───────────── settings ─────────────
insert into public.app_settings (key, value, description) values
  ('invite_required', 'false', 'הרשמה רק עם קוד הזמנה'),
  ('qc_max_wpm', '450', 'מהירות קריאה מרבית סבירה (מילים לדקה); מהר יותר = חשוד'),
  ('qc_min_scroll_pct', '90', 'עומק גלילה מינימלי לפני שאלון'),
  ('pilot_target_fill_days', '5', 'יעד: חציון ימים עד דוח'),
  ('pilot_target_change_pct', '40', 'יעד: אחוז כותבים שאומרים שישנו את הפתיח'),
  ('pilot_target_resubmit_pct', '30', 'יעד: אחוז כותבים שמגישים שוב'),
  ('pilot_target_flag_pct', '15', 'יעד: לכל היותר אחוז ביקורות מסומנות')
on conflict (key) do nothing;

-- ───────────── quality ─────────────
alter table public.responses add column if not exists excluded boolean not null default false;
alter table public.flags add column if not exists auto boolean not null default false;
alter table public.flags add column if not exists reasons text[] not null default '{}';
alter table public.flags add column if not exists resolution text;

alter type public.credit_reason add value if not exists 'quality_revoke';

-- Pure checks so they can be tested and reused. Returns reason codes.
create or replace function public.quality_reasons(
  p_word_count int, p_active_seconds int, p_scroll_pct int, p_answers jsonb
) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  reasons text[] := '{}';
  max_wpm int := coalesce(public.setting_int('qc_max_wpm'), 450);
  min_scroll int := coalesce(public.setting_int('qc_min_scroll_pct'), 90);
  r jsonb := p_answers -> 'ratings';
  note text := lower(btrim(coalesce(p_answers ->> 'note', '')));
  words text[];
  uniq int;
begin
  -- reading faster than humanly plausible (only meaningful when we measured time)
  if p_active_seconds is not null and p_word_count > 0
     and p_active_seconds < (p_word_count::numeric / max_wpm) * 60 then
    reasons := array_append(reasons, 'too_fast');
  end if;
  if coalesce(p_scroll_pct, 0) < min_scroll then
    reasons := array_append(reasons, 'not_scrolled');
  end if;
  if r is not null and (
       select count(distinct v) from jsonb_each_text(r) t(k, v)
       where k in ('hook', 'voice', 'clarity', 'protagonist', 'pace')) = 1 then
    reasons := array_append(reasons, 'uniform_scores');
  end if;
  words := regexp_split_to_array(note, '\s+');
  select count(distinct w) into uniq from unnest(words) w where w <> '';
  if (char_length(note) >= 40 and coalesce(array_length(words, 1), 0) >= 8 and uniq::numeric / array_length(words, 1) < 0.45)
     or note ~ '(.)\1{7,}' then
    reasons := array_append(reasons, 'repetitive_note');
  end if;
  return reasons;
end $$;

-- Runs right after a response is inserted (keeps submit_response untouched).
create or replace function public.flag_response_quality() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.reading_assignments; s public.submissions; reasons text[];
begin
  select * into a from public.reading_assignments where id = new.assignment_id;
  select * into s from public.submissions where id = new.submission_id;
  reasons := public.quality_reasons(s.word_count, a.active_seconds, a.max_scroll_pct, new.answers);
  if cardinality(reasons) > 0 then
    insert into public.flags (kind, reporter_id, submission_id, response_id, details, auto, reasons)
    values ('review_quality', null, s.id, new.id, 'סימון אוטומטי: ' || array_to_string(reasons, ', '), true, reasons);
  end if;
  return new;
end $$;

drop trigger if exists responses_quality on public.responses;
create trigger responses_quality after insert on public.responses
  for each row execute function public.flag_response_quality();

-- Admin decision on a quality flag:
--   approve → keep the review; reject → hide it from the report and revoke the reading credit;
--   warn → keep it, email the reader a warning.
create or replace function public.admin_review_quality(p_flag uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare f public.flags; r public.responses; reader uuid; bal int; take int; s public.submissions;
begin
  perform public.require_admin();
  if p_action not in ('approve', 'reject', 'warn') then raise exception 'INVALID'; end if;
  select * into f from public.flags where id = p_flag for update;
  if not found or f.response_id is null then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'open' then raise exception 'INVALID_STATUS'; end if;
  select * into r from public.responses where id = f.response_id for update;
  select reader_id into reader from public.reading_assignments where id = r.assignment_id;
  select * into s from public.submissions where id = r.submission_id;

  if p_action = 'reject' then
    if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
    update public.responses set excluded = true where id = r.id;
    select credit_balance into bal from public.profiles where id = reader for update;
    take := least(public.setting_int('reading_reward'), bal);
    if take > 0 then
      insert into public.credit_transactions (user_id, amount, reason, ref_id, note, created_by)
      values (reader, -take, 'quality_revoke', s.id, 'הביקורת לא עמדה בדרישות האיכות', auth.uid());
    end if;
    update public.profiles set reputation = reputation - 2 where id = reader;
    perform public.enqueue_email(reader, 'quality_rejected', jsonb_build_object('title', s.title, 'reason', p_reason));
  elsif p_action = 'warn' then
    update public.profiles set reputation = reputation - 1 where id = reader;
    perform public.enqueue_email(reader, 'quality_warning', jsonb_build_object('title', s.title, 'reason', coalesce(p_reason, '')));
  end if;

  update public.flags set status = case when p_action = 'approve' then 'dismissed'::flag_status else 'resolved'::flag_status end,
    resolution = p_action, resolved_by = auth.uid(), resolved_at = now()
  where id = f.id;
  perform public.log_admin('quality.' || p_action, 'responses', r.id::text,
    jsonb_build_object('excluded', r.excluded), jsonb_build_object('excluded', p_action = 'reject', 'reader', reader), p_reason);
end $$;

-- Report payload: exclude rejected reviews.
create or replace function public.get_report_data(p_submission uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.submissions; rep public.reports;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into s from public.submissions where id = p_submission;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.is_admin() and (s.author_id <> auth.uid() or s.status <> 'report_ready') then raise exception 'NOT_FOUND'; end if;
  select * into rep from public.reports where submission_id = s.id;

  return jsonb_build_object(
    'submission', jsonb_build_object(
      'id', s.id, 'title', s.title, 'genre', (select name from public.genres where id = s.genre_id),
      'genre_id', s.genre_id, 'panel_size', s.panel_size, 'key_question', s.key_question,
      'word_count', s.word_count, 'status', s.status, 'report_ready_at', s.report_ready_at,
      'partial', coalesce(rep.partial, false)),
    'paragraphs', coalesce((select jsonb_agg(jsonb_build_object('idx', p.idx, 'body', p.body) order by p.idx)
                            from public.submission_paragraphs p where p.submission_id = s.id), '[]'),
    'feedback', (select jsonb_build_object('will_change', f.will_change, 'comment', f.comment)
                 from public.report_feedback f where f.submission_id = s.id),
    'readers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'response_id', r.id,
        'continue', r.continue_answer,
        'answers', r.answers,
        'helpful', r.helpful,
        'dropoff_idx', d.paragraph_idx,
        'max_scroll_pct', a.max_scroll_pct,
        'highlights', coalesce((select jsonb_agg(jsonb_build_object(
                          'paragraph_idx', h.paragraph_idx, 'start', h.start_offset, 'end', h.end_offset,
                          'quote', h.quote, 'reaction', h.reaction, 'note', h.note))
                        from public.highlights h where h.assignment_id = a.id), '[]')
      ) order by r.id)
      from public.responses r
      join public.reading_assignments a on a.id = r.assignment_id
      left join public.dropoff_marks d on d.assignment_id = a.id
      where r.submission_id = s.id and not r.excluded), '[]')
  );
end $$;

-- ───────────── invite codes ─────────────
create table public.invite_codes (
  code text primary key check (code ~ '^[A-Z0-9-]{4,32}$'),
  note text,
  max_uses int not null default 1 check (max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  bonus_credits int not null default 0 check (bonus_credits >= 0),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
create policy "admin invites" on public.invite_codes for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.invite_codes from authenticated;

alter table public.profiles add column if not exists invite_code text references public.invite_codes (code);

create or replace function public.redeem_invite(p_user uuid, p_code text) returns int
language plpgsql security definer set search_path = public as $$
declare c public.invite_codes;
begin
  select * into c from public.invite_codes where code = upper(btrim(p_code)) for update;
  if not found or not c.active or c.uses >= c.max_uses or (c.expires_at is not null and c.expires_at < now()) then
    raise exception 'INVALID_INVITE';
  end if;
  update public.invite_codes set uses = uses + 1 where code = c.code;
  update public.profiles set invite_code = c.code where id = p_user;
  if c.bonus_credits > 0 then
    insert into public.credit_transactions (user_id, amount, reason, note)
    values (p_user, c.bonus_credits, 'admin_adjust', 'בונוס קוד הזמנה ' || c.code);
  end if;
  return c.bonus_credits;
end $$;

-- Onboarding now accepts an invite code (required when invite_required = true).
drop function if exists public.complete_onboarding(text, int, int[], int[], text, text);
create or replace function public.complete_onboarding(
  p_display_name text, p_birth_year int, p_read_genres int[], p_write_genres int[],
  p_ip text default null, p_user_agent text default null, p_invite_code text default null
) returns int
language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  v := public.current_member();
  if coalesce(btrim(p_display_name), '') = '' then raise exception 'DISPLAY_NAME_REQUIRED'; end if;
  if coalesce(array_length(p_read_genres, 1), 0) > 0 and not public.is_adult(p_birth_year) then
    raise exception 'READER_MUST_BE_ADULT';
  end if;
  if v.onboarded_at is null and v.invite_code is null then
    if coalesce(btrim(p_invite_code), '') <> '' then
      perform public.redeem_invite(v.id, p_invite_code);
    elsif public.setting_bool('invite_required') then
      raise exception 'INVITE_REQUIRED';
    end if;
  end if;

  update public.profiles set
    display_name = btrim(p_display_name),
    birth_year = p_birth_year,
    read_genres = coalesce(p_read_genres, '{}'),
    write_genres = coalesce(p_write_genres, '{}'),
    onboarded_at = coalesce(onboarded_at, now())
  where id = v.id;

  insert into public.nda_acceptances (user_id, scope, ip, user_agent) values (v.id, 'signup', p_ip, p_user_agent);

  if not exists (select 1 from public.credit_transactions where user_id = v.id and reason = 'welcome') then
    insert into public.credit_transactions (user_id, amount, reason, note)
    values (v.id, public.setting_int('welcome_credits'), 'welcome', 'קרדיטי פתיחה');
  end if;

  return (select credit_balance from public.profiles where id = v.id);
end $$;

create or replace function public.admin_create_invites(p_count int, p_prefix text, p_max_uses int, p_bonus int, p_note text, p_expires timestamptz default null)
returns setof text language plpgsql security definer set search_path = public as $$
declare i int; c text;
begin
  perform public.require_admin();
  if p_count < 1 or p_count > 200 then raise exception 'INVALID_AMOUNT'; end if;
  for i in 1..p_count loop
    c := upper(coalesce(nullif(regexp_replace(btrim(p_prefix), '[^A-Za-z0-9]', '', 'g'), ''), 'PETACH')) || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    insert into public.invite_codes (code, note, max_uses, bonus_credits, expires_at, created_by)
    values (c, p_note, greatest(p_max_uses, 1), greatest(p_bonus, 0), p_expires, auth.uid());
    return next c;
  end loop;
  perform public.log_admin('invites.create', 'invite_codes', p_count::text, null,
    jsonb_build_object('count', p_count, 'max_uses', p_max_uses, 'bonus', p_bonus), p_note);
end $$;

create or replace function public.admin_set_invite_active(p_code text, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.invite_codes set active = p_active where code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.log_admin('invites.' || case when p_active then 'enable' else 'disable' end, 'invite_codes', p_code, null, null, null);
end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare old jsonb;
begin
  perform public.require_admin();
  select value into old from public.app_settings where key = p_key for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.app_settings set value = p_value, updated_at = now() where key = p_key;
  perform public.log_admin('settings.update', 'app_settings', p_key, jsonb_build_object('value', old), jsonb_build_object('value', p_value), p_reason);
end $$;

-- ───────────── report feedback ─────────────
create table public.report_feedback (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  will_change text not null check (will_change in ('yes', 'maybe', 'no')),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.report_feedback enable row level security;
create policy "author or admin feedback" on public.report_feedback for select to authenticated using (
  public.is_admin() or exists (select 1 from public.submissions s where s.id = submission_id and s.author_id = auth.uid()));
revoke insert, update, delete on public.report_feedback from authenticated;

create or replace function public.submit_report_feedback(p_submission uuid, p_will_change text, p_comment text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions;
begin
  perform public.current_member();
  select * into s from public.submissions where id = p_submission;
  if not found or s.author_id <> auth.uid() or s.status <> 'report_ready' then raise exception 'NOT_FOUND'; end if;
  if p_will_change not in ('yes', 'maybe', 'no') then raise exception 'INVALID'; end if;
  insert into public.report_feedback (submission_id, will_change, comment)
  values (s.id, p_will_change, nullif(btrim(p_comment), ''))
  on conflict (submission_id) do update set will_change = excluded.will_change, comment = excluded.comment, created_at = now();
  perform public.track('report_feedback', jsonb_build_object('submission_id', s.id, 'will_change', p_will_change));
end $$;

-- ───────────── pilot health ─────────────
create or replace function public.admin_pilot_health() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare writers int;
begin
  perform public.require_admin();
  select count(distinct author_id) into writers from public.submissions where status <> 'rejected';
  return jsonb_build_object(
    'targets', jsonb_build_object(
      'fill_days', public.setting_int('pilot_target_fill_days'),
      'change_pct', public.setting_int('pilot_target_change_pct'),
      'resubmit_pct', public.setting_int('pilot_target_resubmit_pct'),
      'flag_pct', public.setting_int('pilot_target_flag_pct')),
    'median_fill_days', (select round((percentile_cont(0.5) within group (order by extract(epoch from report_ready_at - approved_at)) / 86400)::numeric, 1)
                         from public.submissions where report_ready_at is not null and approved_at is not null),
    'full_panel_pct', (select round(100.0 * count(*) filter (where not partial) / nullif(count(*), 0), 0) from public.reports),
    'change_pct', (select round(100.0 * count(*) filter (where will_change = 'yes') / nullif(count(*), 0), 0) from public.report_feedback),
    'feedback', (select jsonb_build_object('yes', count(*) filter (where will_change = 'yes'), 'maybe', count(*) filter (where will_change = 'maybe'),
                        'no', count(*) filter (where will_change = 'no')) from public.report_feedback),
    'resubmit_pct', (select round(100.0 * count(*) / nullif(writers, 0), 0) from (
                       select author_id from public.submissions where status <> 'rejected' group by author_id having count(*) > 1) t),
    'flag_pct', (select round(100.0 * count(distinct f.response_id) / nullif((select count(*) from public.responses), 0), 0)
                 from public.flags f where f.auto),
    'writers', writers,
    'readers_active_14d', (select count(distinct reader_id) from public.reading_assignments where status = 'completed' and completed_at >= now() - interval '14 days'),
    'open_slots', (select coalesce(sum(s.panel_size - (select count(*) from public.reading_assignments a where a.submission_id = s.id and a.status in ('claimed', 'completed'))), 0)
                   from public.submissions s where s.status = 'in_reading'),
    'credits_in_circulation', (select coalesce(sum(credit_balance), 0) from public.profiles),
    'credits_earned_30d', (select coalesce(sum(amount), 0) from public.credit_transactions where amount > 0 and reason in ('reading', 'helpful_bonus') and created_at >= now() - interval '30 days'),
    'credits_spent_30d', (select coalesce(-sum(amount), 0) from public.credit_transactions where reason = 'submission' and created_at >= now() - interval '30 days'),
    'stalled', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'days', round(extract(epoch from now() - s.approved_at) / 86400.0, 1),
                                          'completed', s.readers_completed, 'panel', s.panel_size) order by s.approved_at)
      from public.submissions s
      where s.status = 'in_reading' and s.approved_at < now() - interval '72 hours'
        and s.readers_completed < ceil(s.panel_size / 2.0)), '[]'),
    'hoarders', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'balance', p.credit_balance) order by p.credit_balance desc)
      from (select * from public.profiles p where p.credit_balance >= 10 and p.role = 'member'
              and not exists (select 1 from public.submissions s where s.author_id = p.id and s.created_at >= now() - interval '30 days')
            order by p.credit_balance desc limit 10) p), '[]'),
    'takers', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.display_name, 'submissions', t.subs, 'readings', t.reads))
      from (select p.id, p.display_name,
                   (select count(*) from public.submissions s where s.author_id = p.id) subs,
                   (select count(*) from public.reading_assignments a where a.reader_id = p.id and a.status = 'completed') reads
            from public.profiles p) t
      where t.subs >= 1 and t.reads = 0), '[]')
  );
end $$;

-- grants for new functions
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.flag_response_quality() from authenticated;
revoke execute on function public.redeem_invite(uuid, text) from authenticated;
revoke execute on function public.finalize_submission(uuid, boolean) from authenticated;
revoke execute on function public.run_maintenance() from authenticated;
revoke execute on function public.enqueue_email(uuid, text, jsonb) from authenticated;
revoke execute on function public.log_admin(text, text, text, jsonb, jsonb, text) from authenticated;

-- ===== supabase/migrations/0006_copy.sql =====
-- Copy: gender-inclusive label for the protagonist rating (no slash forms).
update public.questionnaire_templates
set schema = jsonb_set(schema, '{questions}', (
  select jsonb_agg(
    case when q ->> 'id' = 'ratings' then
      jsonb_set(q, '{items}', (select jsonb_agg(case when i ->> 'id' = 'protagonist' then i || '{"label":"הדמות הראשית","hint":"אכפת לכם ממנה"}'::jsonb else i end) from jsonb_array_elements(q -> 'items') i))
    else q end)
  from jsonb_array_elements(schema -> 'questions') q))
where schema ? 'questions';

-- ===== supabase/migrations/0007_usernames.sql =====
-- Username + password login (no email). Each username maps to an internal, never-mailed auth email.
create or replace function public.auth_email_for(p_username text) returns text
language sql immutable as $$
  select 'u-' || encode(convert_to(lower(btrim(normalize(p_username, NFC))), 'UTF8'), 'hex') || '@u.petach.app'
$$;

alter table public.profiles add column if not exists username text;
create unique index if not exists profiles_username_key on public.profiles (lower(username));
alter table public.profiles add constraint profiles_username_format
  check (username is null or (char_length(username) between 3 and 24 and username ~ '^[a-z0-9א-ת._-]+$'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, username)
  values (new.id, new.email,
          nullif(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name'), ''),
          nullif(lower(btrim(new.raw_user_meta_data ->> 'username')), ''))
  on conflict (id) do nothing;
  return new;
end $$;

-- Admin: record a password reset in the audit log (the reset itself goes through the Auth admin API).
create or replace function public.admin_log_password_reset(p_user uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'NOT_FOUND'; end if;
  perform public.log_admin('user.password_reset', 'profiles', p_user::text, null, null, p_reason);
end $$;

revoke execute on function public.admin_log_password_reset(uuid, text) from public, anon;
grant execute on function public.admin_log_password_reset(uuid, text) to authenticated;
