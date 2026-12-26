alter table public.sessions
  add column if not exists deadline_at timestamptz,
  add column if not exists share_token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

create table if not exists public.shared_files (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  original_filename text not null,
  storage_path text not null unique,
  file_size bigint not null check (file_size > 0),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists shared_files_session_idx on public.shared_files (session_id, created_at);
alter table public.shared_files enable row level security;
revoke all on public.shared_files from anon, authenticated;
grant all on public.shared_files to service_role;

-- A session with a deadline stays alive until 24 hours after it. The existing
-- expiry rule is "30 minutes after last_activity_at", hence 23h30m.
create or replace function public.classinbox_hold_until_deadline()
returns trigger language plpgsql set search_path = public as $f$
begin
  if new.deadline_at is not null then
    new.last_activity_at := greatest(new.last_activity_at, new.deadline_at + interval '23 hours 30 minutes');
  end if;
  return new;
end;
$f$;
drop trigger if exists classinbox_session_deadline on public.sessions;
create trigger classinbox_session_deadline before insert or update on public.sessions
for each row execute function public.classinbox_hold_until_deadline();

-- Reject submissions whose upload started after the deadline.
create or replace function public.classinbox_enforce_deadline()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $f$
begin
  if exists (
    select 1 from public.sessions s
      join public.upload_intents ui on ui.session_id = s.id and ui.storage_path = new.storage_path
     where s.id = new.session_id and ui.created_at > s.deadline_at
  ) then
    raise exception 'DEADLINE_PASSED';
  end if;
  return new;
end;
$f$;
drop trigger if exists classinbox_submission_deadline on public.submissions;
create trigger classinbox_submission_deadline before insert on public.submissions
for each row execute function public.classinbox_enforce_deadline();
