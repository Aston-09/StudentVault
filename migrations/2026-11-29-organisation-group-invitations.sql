-- Apply after organisation-groups.sql. Invitations are only for existing organisation members.
begin;

create table public.organisation_group_invitation (
  group_id uuid not null,
  organisation_id uuid not null,
  student_id uuid not null,
  invited_by uuid not null references public.student(student_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, student_id),
  foreign key (group_id, organisation_id) references public.organisation_group(id, organisation_id) on delete cascade,
  foreign key (organisation_id, student_id) references public.organisation_member(organisation_id, student_id) on delete cascade
);
alter table public.organisation_group_invitation enable row level security;
revoke all on public.organisation_group_invitation from anon, authenticated;

create function public.my_group_invitations(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join this organisation to view group invitations';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('group_id',g.id,'group_name',g.name) order by i.created_at),'[]'::jsonb)
    from public.organisation_group_invitation i join public.organisation_group g on g.id=i.group_id
    where i.organisation_id=org_id and i.student_id=auth.uid());
end; $$;

create function public.organisation_group_invitations(group_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can view group invitations';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('student_id',s.student_id,'first_name',s.first_name,'last_name',s.last_name) order by i.created_at),'[]'::jsonb)
    from public.organisation_group_invitation i join public.student s on s.student_id=i.student_id
    where i.group_id=organisation_group_invitations.group_id);
end; $$;

create function public.invite_organisation_group_member(group_id uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can invite group members';
  end if;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=target) then
    raise exception 'Choose a member of this organisation';
  end if;
  if exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=invite_organisation_group_member.group_id and student_id=target) then
    raise exception 'This student is already in the group';
  end if;
  if exists (select 1 from public.organisation_group_invitation where organisation_group_invitation.group_id=invite_organisation_group_member.group_id and student_id=target) then
    raise exception 'This student already has a group invitation';
  end if;
  insert into public.organisation_group_invitation(group_id,organisation_id,student_id,invited_by)
    values (group_id,org_id,target,auth.uid());
end; $$;

create function public.respond_group_invitation(group_id uuid, accept_invite boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_group_invitation where organisation_group_invitation.group_id=respond_group_invitation.group_id and student_id=auth.uid()) then
    raise exception 'Group invitation not found';
  end if;
  if accept_invite is null then raise exception 'Choose whether to accept or decline'; end if;
  if accept_invite then
    insert into public.organisation_group_member(group_id,organisation_id,student_id,role)
      values (group_id,org_id,auth.uid(),'member') on conflict on constraint organisation_group_member_pkey do nothing;
  end if;
  delete from public.organisation_group_invitation where organisation_group_invitation.group_id=respond_group_invitation.group_id and student_id=auth.uid();
end; $$;

create function public.cancel_group_invitation(group_id uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only organisation owners and administrators can cancel group invitations';
  end if;
  delete from public.organisation_group_invitation where organisation_group_invitation.group_id=cancel_group_invitation.group_id and student_id=target;
end; $$;

create or replace function public.join_organisation_group(group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if org_id is null or not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join the organisation before joining this group';
  end if;
  insert into public.organisation_group_member(group_id,organisation_id,student_id,role)
    values (group_id,org_id,auth.uid(),'member') on conflict on constraint organisation_group_member_pkey do nothing;
  delete from public.organisation_group_invitation where organisation_group_invitation.group_id=join_organisation_group.group_id and student_id=auth.uid();
end; $$;

revoke all on function public.my_group_invitations(uuid), public.organisation_group_invitations(uuid),
  public.invite_organisation_group_member(uuid,uuid), public.respond_group_invitation(uuid,boolean),
  public.cancel_group_invitation(uuid,uuid) from public, anon, authenticated;
grant execute on function public.my_group_invitations(uuid), public.organisation_group_invitations(uuid),
  public.invite_organisation_group_member(uuid,uuid), public.respond_group_invitation(uuid,boolean),
  public.cancel_group_invitation(uuid,uuid) to authenticated;
commit;
