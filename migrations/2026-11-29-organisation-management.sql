-- Apply after 2026-11-29-organisations.sql.
begin;

create function public.rename_organisation(org_id uuid, org_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role='owner') then
    raise exception 'Only the owner can rename this organisation';
  end if;
  if org_name is null or char_length(btrim(org_name)) not between 2 and 80 then
    raise exception 'Use a name between 2 and 80 characters';
  end if;
  update public.organisation set name=btrim(org_name) where id=org_id;
end; $$;

create table public.organisation_invitation (
  organisation_id uuid not null references public.organisation(id) on delete cascade,
  student_id uuid not null references public.student(student_id) on delete cascade,
  role text not null check (role in ('administrator','member')),
  created_at timestamptz not null default now(),
  primary key (organisation_id,student_id)
);
alter table public.organisation_invitation enable row level security;
revoke all on public.organisation_invitation from anon, authenticated;

create function public.invite_organisation_member(org_id uuid, member_email text, member_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_role text; target_id uuid;
begin
  perform 1 from public.organisation where id=org_id for update;
  select role into actor_role from public.organisation_member where organisation_id=org_id and student_id=auth.uid();
  if actor_role not in ('owner','administrator') or actor_role is null then
    raise exception 'Only owners and administrators can invite members';
  end if;
  if member_role not in ('administrator','member') or (actor_role='administrator' and member_role<>'member') or member_role is null then
    raise exception 'You cannot assign this role';
  end if;
  select student_id into target_id from public.student where lower(email)=lower(btrim(member_email));
  if target_id is null then raise exception 'No student account was found for that email'; end if;
  if exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=target_id) then
    raise exception 'This student is already a member';
  end if;
  if exists (select 1 from public.organisation_invitation where organisation_id=org_id and student_id=target_id) then
    raise exception 'This student already has an invitation';
  end if;
  insert into public.organisation_invitation(organisation_id,student_id,role) values (org_id,target_id,member_role);
end; $$;

create function public.my_organisation_invitations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('organisation_id',o.id,'organisation_name',o.name,'role',i.role) order by i.created_at),'[]'::jsonb)
  from public.organisation_invitation i join public.organisation o on o.id=i.organisation_id
  where i.student_id=auth.uid();
$$;

create function public.organisation_invitations(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only owners and administrators can view invitations';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('student_id',s.student_id,'email',s.email,'role',i.role) order by i.created_at),'[]'::jsonb)
    from public.organisation_invitation i join public.student s on s.student_id=i.student_id where i.organisation_id=org_id);
end; $$;

create function public.respond_organisation_invitation(org_id uuid, accept_invite boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare invited_role text;
begin
  perform 1 from public.organisation where id=org_id for update;
  select role into invited_role from public.organisation_invitation where organisation_id=org_id and student_id=auth.uid();
  if invited_role is null then raise exception 'Invitation not found'; end if;
  if accept_invite is true then
    insert into public.organisation_member(organisation_id,student_id,role) values (org_id,auth.uid(),invited_role) on conflict do nothing;
  end if;
  delete from public.organisation_invitation where organisation_id=org_id and student_id=auth.uid();
end; $$;

create function public.cancel_organisation_invitation(org_id uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.organisation where id=org_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator')) then
    raise exception 'Only owners and administrators can cancel invitations';
  end if;
  delete from public.organisation_invitation where organisation_id=org_id and student_id=target;
end; $$;

create function public.delete_organisation(org_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.organisation where id=org_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role='owner') then
    raise exception 'Only the owner can delete this organisation';
  end if;
  delete from public.organisation where id=org_id;
end; $$;

revoke all on function public.rename_organisation(uuid,text), public.invite_organisation_member(uuid,text,text), public.my_organisation_invitations(), public.organisation_invitations(uuid), public.respond_organisation_invitation(uuid,boolean), public.cancel_organisation_invitation(uuid,uuid), public.delete_organisation(uuid) from public, anon;
grant execute on function public.rename_organisation(uuid,text), public.invite_organisation_member(uuid,text,text), public.my_organisation_invitations(), public.organisation_invitations(uuid), public.respond_organisation_invitation(uuid,boolean), public.cancel_organisation_invitation(uuid,uuid), public.delete_organisation(uuid) to authenticated;
commit;
