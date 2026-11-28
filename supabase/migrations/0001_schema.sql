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
