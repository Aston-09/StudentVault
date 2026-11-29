-- Apply after organisation-group-invitations.sql.
begin;

alter table public.organisation_group
  add column description text not null default '' check (char_length(description) <= 600);

create or replace function public.organisation_groups(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join this organisation to view its groups';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'name', g.name, 'description', g.description, 'member_count',
      (select count(*) from public.organisation_group_member m where m.group_id=g.id),
    'my_role', (select m.role from public.organisation_group_member m where m.group_id=g.id and m.student_id=auth.uid()),
    'head_id', h.student_id, 'head_name', concat_ws(' ', s.first_name, s.last_name)
  ) order by g.created_at), '[]'::jsonb)
  from public.organisation_group g
  left join public.organisation_group_member h on h.group_id=g.id and h.role='group_head'
  left join public.student s on s.student_id=h.student_id
  where g.organisation_id=org_id);
end; $$;

create or replace function public.organisation_group_directory(group_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join this organisation to view group members';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'student_id',s.student_id,'first_name',s.first_name,'last_name',s.last_name,
    'department',s.department,'role',m.role
  ) order by m.role desc,s.first_name,s.last_name),'[]'::jsonb)
  from public.organisation_group_member m join public.student s on s.student_id=m.student_id
  where m.group_id=organisation_group_directory.group_id);
end; $$;

-- Organisation members already have full portfolio access; group views show only selected work.
create or replace function public.group_portfolio(group_id uuid, target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id;
  if not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=group_portfolio.group_id and student_id=target) then
    raise exception 'This student is not in the group';
  end if;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid()) then
    raise exception 'Join this organisation to view group work';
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

create function public.set_organisation_group_description(group_id uuid, group_description text) returns void
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  select organisation_id into org_id from public.organisation_group where id=group_id for update;
  if not exists (select 1 from public.organisation_member where organisation_id=org_id and student_id=auth.uid() and role in ('owner','administrator'))
     and not exists (select 1 from public.organisation_group_member where organisation_group_member.group_id=set_organisation_group_description.group_id and student_id=auth.uid() and role='group_head') then
    raise exception 'Only organisation administrators and the Group Head can edit this description';
  end if;
  if group_description is null or char_length(btrim(group_description)) not between 2 and 600 then
    raise exception 'Use a description between 2 and 600 characters';
  end if;
  update public.organisation_group set description=btrim(group_description)
    where id=set_organisation_group_description.group_id;
end; $$;

create function public.create_organisation_group(org_id uuid, group_name text, head_id uuid, group_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if group_description is null or char_length(btrim(group_description)) not between 2 and 600 then
    raise exception 'Use a description between 2 and 600 characters';
  end if;
  new_id := public.create_organisation_group(org_id, group_name, head_id);
  perform public.set_organisation_group_description(new_id, group_description);
  return new_id;
end; $$;

revoke all on function public.set_organisation_group_description(uuid,text) from public, anon, authenticated;
grant execute on function public.set_organisation_group_description(uuid,text) to authenticated;
revoke all on function public.create_organisation_group(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.create_organisation_group(uuid,text,uuid,text) to authenticated;
commit;
