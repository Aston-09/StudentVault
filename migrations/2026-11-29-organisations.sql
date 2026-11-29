-- Apply after the existing StudentVault schema. All organisation mutations use RPCs.
begin;
create table public.organisation (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  invite_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create table public.organisation_member (
  organisation_id uuid references public.organisation(id) on delete cascade,
  student_id uuid references public.student(student_id) on delete cascade,
  role text not null check (role in ('owner','administrator','member')),
  joined_at timestamptz not null default now(),
  primary key (organisation_id, student_id)
);
create index organisation_member_student on public.organisation_member(student_id);
alter table public.organisation enable row level security;
alter table public.organisation_member enable row level security;
revoke all on public.organisation, public.organisation_member from anon, authenticated;

create function public.shares_organisation(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.organisation_member a join public.organisation_member b
    on a.organisation_id = b.organisation_id
    where a.student_id = auth.uid() and b.student_id = target
  );
$$;

create function public.my_organisations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'role', m.role,
    'invite_code', case when m.role in ('owner','administrator') then o.invite_code end,
    'member_count', (select count(*) from public.organisation_member x where x.organisation_id=o.id))
    order by o.created_at), '[]'::jsonb)
  from public.organisation o join public.organisation_member m on m.organisation_id=o.id
  where m.student_id=auth.uid();
$$;

create function public.create_organisation(org_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to create an organisation'; end if;
  if char_length(btrim(org_name)) not between 2 and 80 or org_name is null then raise exception 'Use a name between 2 and 80 characters'; end if;
  insert into public.organisation(name) values (btrim(org_name)) returning id into org_id;
  insert into public.organisation_member values (org_id, auth.uid(), 'owner', now());
  return org_id;
end; $$;

create function public.join_organisation(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to join an organisation'; end if;
  select id into org_id from public.organisation where invite_code=lower(btrim(code));
  if org_id is null then raise exception 'This invite code is invalid. Ask an administrator for a new one.'; end if;
  insert into public.organisation_member values (org_id, auth.uid(), 'member', now()) on conflict do nothing;
  return org_id;
end; $$;

create function public.organisation_directory(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then raise exception 'Join this organisation to view its members'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('student_id',s.student_id,'first_name',s.first_name,'last_name',s.last_name,'department',s.department,'role',m.role) order by s.first_name,s.last_name),'[]'::jsonb)
    from public.organisation_member m join public.student s on s.student_id=m.student_id where m.organisation_id=org_id);
end; $$;

create function public.member_portfolio(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or (target<>auth.uid() and not public.shares_organisation(target)) then raise exception 'This portfolio is available to organisation members only'; end if;
  return jsonb_build_object(
    'certificates', (select coalesce(jsonb_agg(to_jsonb(c) - 'student_id' order by c.issue_date desc),'[]'::jsonb) from public.certificate c where c.student_id=target),
    'projects', (select coalesce(jsonb_agg((to_jsonb(p) - 'student_id') || jsonb_build_object('technologies', (select coalesce(jsonb_agg(u.technology_name),'[]'::jsonb) from public.uses u where u.project_id=p.project_id)) order by p.start_date desc),'[]'::jsonb) from public.project p where p.student_id=target)
  );
end; $$;

create function public.manage_organisation_member(org_id uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_role text; target_role text;
begin
  -- Serialise membership changes so privilege checks cannot race removal.
  perform 1 from public.organisation where id=org_id for update;
  select role into actor_role from public.organisation_member where organisation_id=org_id and student_id=auth.uid();
  select role into target_role from public.organisation_member where organisation_id=org_id and student_id=target;
  if actor_role is null or target_role is null then raise exception 'Membership not found'; end if;
  if target_role='owner' then raise exception 'The owner cannot be removed or demoted'; end if;
  if new_role is null then
    if target<>auth.uid() and actor_role<>'owner' and not (actor_role='administrator' and target_role='member') then raise exception 'You cannot remove this member'; end if;
    delete from public.organisation_member where organisation_id=org_id and student_id=target;
  else
    if actor_role<>'owner' or new_role not in ('administrator','member') then raise exception 'Only the owner can assign administrator and member roles'; end if;
    update public.organisation_member set role=new_role where organisation_id=org_id and student_id=target;
  end if;
end; $$;

create function public.rotate_organisation_invite(org_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then raise exception 'Only owners and administrators can reset invites'; end if;
  update public.organisation set invite_code=replace(gen_random_uuid()::text,'-','') where id=org_id;
end; $$;

-- Expose only portfolio files already attached to a shared member's record.
create function public.shared_portfolio_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.certificate c where c.file_path=file_name and public.shares_organisation(c.student_id))
 or exists(select 1 from public.project p where (p.file_path=file_name or p.cover_path=file_name) and public.shares_organisation(p.student_id));
$$;
create policy "Organisation members can read shared portfolio files" on storage.objects for select to authenticated
using (bucket_id='student-files' and public.shared_portfolio_file(name));

-- Registration supports Supabase email confirmation without an unauthenticated insert.
create function public.create_student_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.student(student_id,first_name,last_name,email,department)
  values(new.id,coalesce(new.raw_user_meta_data->>'first_name','Student'),coalesce(new.raw_user_meta_data->>'last_name',''),new.email,coalesce(new.raw_user_meta_data->>'department',''))
  on conflict(student_id) do nothing;
  return new;
end; $$;
create trigger student_profile_on_signup after insert on auth.users for each row execute function public.create_student_profile();

revoke all on function public.shares_organisation(uuid), public.my_organisations(), public.create_organisation(text), public.join_organisation(text), public.organisation_directory(uuid), public.member_portfolio(uuid), public.manage_organisation_member(uuid,uuid,text), public.rotate_organisation_invite(uuid), public.shared_portfolio_file(text), public.create_student_profile() from public, anon;
grant execute on function public.shares_organisation(uuid), public.my_organisations(), public.create_organisation(text), public.join_organisation(text), public.organisation_directory(uuid), public.member_portfolio(uuid), public.manage_organisation_member(uuid,uuid,text), public.rotate_organisation_invite(uuid), public.shared_portfolio_file(text) to authenticated;
commit;
