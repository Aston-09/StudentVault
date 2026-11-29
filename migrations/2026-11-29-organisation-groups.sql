-- Apply after organisation-management.sql. Group roles are separate from organisation roles.
begin;

create table public.organisation_group (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisation(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  created_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create unique index organisation_group_name on public.organisation_group(organisation_id, lower(btrim(name)));

create table public.organisation_group_member (
  group_id uuid not null,
  organisation_id uuid not null,
  student_id uuid not null,
  role text not null check (role in ('group_head', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, student_id),
  foreign key (group_id, organisation_id) references public.organisation_group(id, organisation_id) on delete cascade,
  foreign key (organisation_id, student_id) references public.organisation_member(organisation_id, student_id) on delete cascade
);
create unique index one_group_head on public.organisation_group_member(group_id) where role = 'group_head';

-- Composite keys make it impossible to share someone else's item, even for a definer RPC.
alter table public.certificate add constraint certificate_owner_key unique (certificate_id, student_id);
alter table public.project add constraint project_owner_key unique (project_id, student_id);
create table public.organisation_group_certificate (
  group_id uuid not null,
  student_id uuid not null,
  certificate_id uuid not null,
  primary key (group_id, certificate_id),
  foreign key (group_id, student_id) references public.organisation_group_member(group_id, student_id) on delete cascade,
  foreign key (certificate_id, student_id) references public.certificate(certificate_id, student_id) on delete cascade
);
create table public.organisation_group_project (
  group_id uuid not null,
  student_id uuid not null,
  project_id uuid not null,
  primary key (group_id, project_id),
  foreign key (group_id, student_id) references public.organisation_group_member(group_id, student_id) on delete cascade,
  foreign key (project_id, student_id) references public.project(project_id, student_id) on delete cascade
);

alter table public.organisation_group enable row level security;
alter table public.organisation_group_member enable row level security;
alter table public.organisation_group_certificate enable row level security;
alter table public.organisation_group_project enable row level security;
revoke all on public.organisation_group, public.organisation_group_member,
  public.organisation_group_certificate, public.organisation_group_project from anon, authenticated;

create function public.organisation_groups(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join this organisation to view its groups';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'name', g.name, 'member_count',
      (select count(*) from public.organisation_group_member m where m.group_id=g.id),
    'my_role', (select m.role from public.organisation_group_member m where m.group_id=g.id and m.student_id=auth.uid()),
    'head_id', h.student_id, 'head_name', concat_ws(' ', s.first_name, s.last_name)
  ) order by g.created_at), '[]'::jsonb)
  from public.organisation_group g
  left join public.organisation_group_member h on h.group_id=g.id and h.role='group_head'
  left join public.student s on s.student_id=h.student_id
  where g.organisation_id=org_id);
end; $$;

create function public.create_organisation_group(org_id uuid, group_name text, head_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform 1 from public.organisation where id=org_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can create groups';
  end if;
  if group_name is null or char_length(btrim(group_name)) not between 2 and 80 then
    raise exception 'Use a group name between 2 and 80 characters';
  end if;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=head_id) then
    raise exception 'Choose a Group Head from this organisation';
  end if;
  insert into public.organisation_group(organisation_id,name) values (org_id,btrim(group_name)) returning id into new_id;
  insert into public.organisation_group_member(group_id,organisation_id,student_id,role) values (new_id,org_id,head_id,'group_head');
  return new_id;
end; $$;

create function public.assign_group_head(group_id uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can assign Group Heads';
  end if;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=target) then
    raise exception 'Choose a Group Head from this organisation';
  end if;
  update public.organisation_group_member set role='member' where organisation_group_member.group_id=assign_group_head.group_id and role='group_head';
  insert into public.organisation_group_member(group_id,organisation_id,student_id,role)
    values (group_id,org_id,target,'group_head')
    on conflict on constraint organisation_group_member_pkey do update set role='group_head';
end; $$;

create function public.join_organisation_group(group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if org_id is null or not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join the organisation before joining this group';
  end if;
  insert into public.organisation_group_member(group_id,organisation_id,student_id,role)
    values (group_id,org_id,auth.uid(),'member') on conflict on constraint organisation_group_member_pkey do nothing;
end; $$;

create function public.leave_organisation_group(group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=leave_organisation_group.group_id and student_id=auth.uid() and role='group_head') then
    raise exception 'Ask an administrator to assign another Group Head first';
  end if;
  delete from public.organisation_group_member where organisation_group_member.group_id=leave_organisation_group.group_id and student_id=auth.uid();
end; $$;

create function public.delete_organisation_group(group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can delete groups';
  end if;
  delete from public.organisation_group where id=group_id;
end; $$;

create function public.organisation_group_directory(group_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=organisation_group_directory.group_id and student_id=auth.uid())
     and not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Join this group to view its members';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'student_id',s.student_id,'first_name',s.first_name,'last_name',s.last_name,
    'department',s.department,'role',m.role
  ) order by m.role desc,s.first_name,s.last_name),'[]'::jsonb)
  from public.organisation_group_member m join public.student s on s.student_id=m.student_id
  where m.group_id=organisation_group_directory.group_id);
end; $$;

create function public.set_group_shares(group_id uuid, certificate_ids uuid[], project_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare cert_count integer; project_count integer;
begin
  if not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=set_group_shares.group_id and student_id=auth.uid()) then
    raise exception 'Join this group before sharing work';
  end if;
  if coalesce(cardinality(certificate_ids),0)>100 or coalesce(cardinality(project_ids),0)>100 then
    raise exception 'Select at most 100 certificates and 100 projects';
  end if;
  select count(*) into cert_count from public.certificate
    where student_id=auth.uid() and certificate_id=any(coalesce(certificate_ids,'{}'::uuid[]));
  select count(*) into project_count from public.project
    where student_id=auth.uid() and project_id=any(coalesce(project_ids,'{}'::uuid[]));
  if cert_count <> (select count(distinct x) from unnest(coalesce(certificate_ids,'{}'::uuid[])) x)
     or project_count <> (select count(distinct x) from unnest(coalesce(project_ids,'{}'::uuid[])) x)
     or array_position(certificate_ids,null) is not null or array_position(project_ids,null) is not null then
    raise exception 'You can share only items from your own collection';
  end if;
  delete from public.organisation_group_certificate where organisation_group_certificate.group_id=set_group_shares.group_id and student_id=auth.uid();
  delete from public.organisation_group_project where organisation_group_project.group_id=set_group_shares.group_id and student_id=auth.uid();
  insert into public.organisation_group_certificate(group_id,student_id,certificate_id)
    select set_group_shares.group_id,auth.uid(),x from unnest(coalesce(certificate_ids,'{}'::uuid[])) x group by x;
  insert into public.organisation_group_project(group_id,student_id,project_id)
    select set_group_shares.group_id,auth.uid(),x from unnest(coalesce(project_ids,'{}'::uuid[])) x group by x;
end; $$;

create function public.group_portfolio(group_id uuid, target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=group_portfolio.group_id and student_id=target) then
    raise exception 'This student is not in the group';
  end if;
  if auth.uid() is null or (target<>auth.uid()
     and not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=group_portfolio.group_id and student_id=auth.uid() and role='group_head')
     and not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator'))) then
    raise exception 'Only the Group Head and organisation administrators can view shared work';
  end if;
  return jsonb_build_object(
    'certificates', (select coalesce(jsonb_agg(to_jsonb(c)-'student_id' order by c.issue_date desc),'[]'::jsonb)
      from public.organisation_group_certificate x join public.certificate c on c.certificate_id=x.certificate_id
      where x.group_id=group_portfolio.group_id and x.student_id=target),
    'projects', (select coalesce(jsonb_agg((to_jsonb(p)-'student_id') || jsonb_build_object('technologies',
      (select coalesce(jsonb_agg(u.technology_name),'[]'::jsonb) from public.uses u where u.project_id=p.project_id))
      order by p.start_date desc),'[]'::jsonb)
      from public.organisation_group_project x join public.project p on p.project_id=x.project_id
      where x.group_id=group_portfolio.group_id and x.student_id=target)
  );
end; $$;

-- Keep every surviving group staffed when an administrator removes an organisation member.
create or replace function public.manage_organisation_member(org_id uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_role text; target_role text;
begin
  perform 1 from public.organisation where id=org_id for update;
  select role into actor_role from public.organisation_member where organisation_id=org_id and student_id=auth.uid();
  select role into target_role from public.organisation_member where organisation_id=org_id and student_id=target;
  if actor_role is null or target_role is null then raise exception 'Membership not found'; end if;
  if target_role='owner' then raise exception 'The owner cannot be removed or demoted'; end if;
  if new_role is null then
    if target<>auth.uid() and actor_role<>'owner' and not (actor_role='administrator' and target_role='member') then
      raise exception 'You cannot remove this member';
    end if;
    if exists (select 1 from public.organisation_group_member
      where organisation_id=org_id and student_id=target and role='group_head') then
      raise exception 'Assign another Group Head before removing this member';
    end if;
    delete from public.organisation_member where organisation_id=org_id and student_id=target;
  else
    if actor_role<>'owner' or new_role not in ('administrator','member') then
      raise exception 'Only the owner can assign administrator and member roles';
    end if;
    update public.organisation_member set role=new_role where organisation_id=org_id and student_id=target;
  end if;
end; $$;

revoke all on function public.organisation_groups(uuid), public.create_organisation_group(uuid,text,uuid),
  public.assign_group_head(uuid,uuid), public.join_organisation_group(uuid), public.leave_organisation_group(uuid),
  public.delete_organisation_group(uuid), public.organisation_group_directory(uuid),
  public.set_group_shares(uuid,uuid[],uuid[]), public.group_portfolio(uuid,uuid) from public, anon, authenticated;
grant execute on function public.organisation_groups(uuid), public.create_organisation_group(uuid,text,uuid),
  public.assign_group_head(uuid,uuid), public.join_organisation_group(uuid), public.leave_organisation_group(uuid),
  public.delete_organisation_group(uuid), public.organisation_group_directory(uuid),
  public.set_group_shares(uuid,uuid[],uuid[]), public.group_portfolio(uuid,uuid) to authenticated;
commit;
