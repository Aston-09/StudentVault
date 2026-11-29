-- Apply after 2026-11-29-organisation-management.sql. Safe after the earlier sequence-based version.
begin;

alter table public.student add column if not exists student_code text;
create unique index if not exists student_code_unique on public.student(student_code);
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.student'::regclass and conname = 'student_code_format') then
    alter table public.student add constraint student_code_format check (student_code ~ '^[0-9]{8}$');
  end if;
end $$;
alter table public.student alter column student_code drop default;
alter table public.student alter column student_code drop not null;
drop trigger if exists student_code_immutable on public.student;

create or replace function public.new_student_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare candidate text;
begin
  -- Serialise assignments so two signups cannot choose the same free number.
  perform pg_catalog.pg_advisory_xact_lock(74281905);
  loop
    candidate := (10000000 + (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 13))::bit(52)::bigint % 90000000))::text;
    exit when not exists (select 1 from public.student where student_code = candidate);
  end loop;
  return candidate;
end; $$;

-- Rotate sequential IDs once; a rerun after the sequence is gone keeps random IDs stable.
do $$ begin
  if to_regclass('public.student_code_sequence') is not null then
    update public.student set student_code = null;
  end if;
end $$;
update public.student set student_code = public.new_student_code() where student_code is null;
alter table public.student alter column student_code set default public.new_student_code();
alter table public.student alter column student_code set not null;
drop sequence if exists public.student_code_sequence;

create or replace function public.keep_student_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.student_code is distinct from old.student_code then
    raise exception 'Student ID cannot be changed';
  end if;
  return new;
end; $$;
create trigger student_code_immutable before update of student_code on public.student
for each row execute function public.keep_student_code();

create or replace function public.invite_organisation_member_by_id(org_id uuid, member_code text, member_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare target_email text;
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only owners and administrators can invite members';
  end if;
  if member_code is null or member_code !~ '^[0-9]{8}$' then
    raise exception 'Enter an 8-digit Student ID';
  end if;
  select email into target_email from public.student where student_code=member_code;
  if target_email is null then raise exception 'No student account was found for that Student ID'; end if;
  perform public.invite_organisation_member(org_id, target_email, member_role);
end; $$;

revoke all on function public.new_student_code(), public.keep_student_code(), public.invite_organisation_member_by_id(uuid,text,text) from public, anon;
grant execute on function public.new_student_code(), public.invite_organisation_member_by_id(uuid,text,text) to authenticated;
commit;
