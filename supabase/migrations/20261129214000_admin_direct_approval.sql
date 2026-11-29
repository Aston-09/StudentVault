-- Allow platform administrators to approve any organisation directly (including bypassing DNS when desired).
begin;

create or replace function public.admin_review_organisation(
  p_org_id uuid,
  p_decision text,
  p_admin_notes text default null,
  p_approve_manual_domain boolean default false
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  latest_req public.organisation_verification%rowtype;
  now_ts timestamptz := now();
  norm_domain text;
  fallback_submitter uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator privileges required';
  end if;
  if p_decision not in ('approve', 'reject', 'suspend', 'reinstate', 'revoke_domain') then
    raise exception 'Invalid review decision';
  end if;

  select * into o from public.organisation where id = p_org_id for update;
  if not found then
    raise exception 'Organisation not found';
  end if;

  select * into latest_req
  from public.organisation_verification
  where organisation_id = p_org_id
  order by submitted_at desc
  limit 1
  for update;

  if p_decision = 'approve' then
    if p_approve_manual_domain and o.domain_verified = false then
      if o.website_domain is not null and btrim(o.website_domain) <> '' then
        norm_domain := public.normalize_domain(o.website_domain);
        if public.domain_is_claimed(norm_domain, p_org_id) then
          raise exception 'This domain is already verified by another organisation';
        end if;

        update public.domain_verification
        set status = 'superseded'
        where organisation_id = p_org_id and status = 'pending';

        insert into public.domain_verification(
          organisation_id, domain, verification_token_hash, verification_method, status, expires_at, verified_at, created_by
        ) values (
          p_org_id, norm_domain, 'manual_' || replace(gen_random_uuid()::text, '-', ''), 'manual_document', 'verified', now_ts, now_ts, auth.uid()
        );
      end if;

      update public.organisation
      set domain_verified = true,
          domain_status = 'verified',
          domain_verified_at = now_ts
      where id = p_org_id;
    end if;

    if latest_req.request_id is not null then
      update public.organisation_verification
      set identity_status = 'approved',
          admin_notes = nullif(btrim(coalesce(p_admin_notes, '')), ''),
          reviewed_by = auth.uid(),
          reviewed_at = now_ts
      where request_id = latest_req.request_id;
    else
      select coalesce(
        o.owner_id,
        (select m.student_id from public.organisation_member m where m.organisation_id = p_org_id order by (m.role = 'owner') desc, m.joined_at asc limit 1),
        auth.uid()
      ) into fallback_submitter;

      insert into public.organisation_verification(
        organisation_id, submitted_by, verification_mode, evidence_notes, identity_status, admin_notes, reviewed_by, submitted_at, reviewed_at
      ) values (
        p_org_id,
        fallback_submitter,
        'manual_fallback',
        'Approved directly by platform administrator',
        'approved',
        nullif(btrim(coalesce(p_admin_notes, '')), ''),
        auth.uid(),
        now_ts,
        now_ts
      );
    end if;

    update public.organisation
    set identity_status = 'approved',
        identity_verified_at = now_ts,
        verification_status = case when verification_status = 'suspended' then 'unverified' else verification_status end
    where id = p_org_id;

    return public.recompute_organisation_status(p_org_id);

  elsif p_decision = 'reject' then
    if latest_req.request_id is not null then
      update public.organisation_verification
      set identity_status = 'rejected',
          admin_notes = nullif(btrim(coalesce(p_admin_notes, '')), ''),
          reviewed_by = auth.uid(),
          reviewed_at = now_ts
      where request_id = latest_req.request_id;
    end if;

    update public.organisation
    set identity_status = 'rejected',
        identity_verified_at = null,
        verification_status = 'rejected'
    where id = p_org_id;

    return 'rejected';

  elsif p_decision = 'suspend' then
    if latest_req.request_id is not null and p_admin_notes is not null then
      update public.organisation_verification
      set admin_notes = nullif(btrim(p_admin_notes), ''),
          reviewed_by = auth.uid(),
          reviewed_at = now_ts
      where request_id = latest_req.request_id;
    end if;

    update public.organisation
    set verification_status = 'suspended'
    where id = p_org_id;

    return 'suspended';

  elsif p_decision = 'reinstate' then
    update public.organisation
    set verification_status = 'unverified'
    where id = p_org_id and verification_status = 'suspended';

    return public.recompute_organisation_status(p_org_id);

  elsif p_decision = 'revoke_domain' then
    update public.domain_verification
    set status = 'expired',
        last_error = coalesce(nullif(btrim(coalesce(p_admin_notes, '')), ''), 'Domain verification revoked by administrator')
    where organisation_id = p_org_id and status = 'verified';

    update public.organisation
    set domain_verified = false,
        domain_status = 'expired',
        domain_verified_at = null
    where id = p_org_id;

    return public.recompute_organisation_status(p_org_id);
  end if;

  return o.verification_status;
end;
$$;

commit;

