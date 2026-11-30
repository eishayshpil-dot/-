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
