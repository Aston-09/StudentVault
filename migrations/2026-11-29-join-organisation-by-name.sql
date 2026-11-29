-- Authenticated users may find organisations by name and join a selected result.
begin;

create or replace function public.search_organisations(search_name text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to search organisations'; end if;
  if char_length(btrim(coalesce(search_name, ''))) < 2 then return '[]'::jsonb; end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', matches.id,
      'name', matches.name,
      'verification_status', matches.verification_status,
      'member_count', matches.member_count
    ) order by matches.name, matches.id), '[]'::jsonb)
    from (
      select o.id, o.name, o.verification_status,
        (select count(*) from public.organisation_member m where m.organisation_id = o.id) as member_count
      from public.organisation o
      where position(lower(btrim(search_name)) in lower(o.name)) > 0
      order by o.name, o.id
      limit 50
    ) matches
  );
end;
$$;

create or replace function public.join_organisation_by_id(org_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to join an organisation'; end if;
  if not exists (select 1 from public.organisation where id = org_id) then
    raise exception 'Organisation not found';
  end if;
  insert into public.organisation_member(organisation_id, student_id, role)
  values (org_id, auth.uid(), 'member') on conflict do nothing;
  return org_id;
end;
$$;

revoke all on function public.search_organisations(text), public.join_organisation_by_id(uuid) from public, anon;
grant execute on function public.search_organisations(text), public.join_organisation_by_id(uuid) to authenticated;

commit;
