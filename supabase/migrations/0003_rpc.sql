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
