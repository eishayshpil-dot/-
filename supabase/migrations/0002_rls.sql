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
