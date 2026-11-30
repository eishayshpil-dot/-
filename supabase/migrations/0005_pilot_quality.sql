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
