-- Organisation Registration, DNS TXT Domain Verification, Identity Review, and Platform Admin Controls.
-- Apply after migrations/2026-11-29-organisation-management.sql.
begin;

-- 1. Extend public.organisation without breaking existing rows or RPCs
alter table public.organisation
  add column if not exists organisation_type text check (organisation_type in ('college', 'company')),
  add column if not exists official_email text,
  add column if not exists website_url text,
  add column if not exists website_domain text,
  add column if not exists address text,
  add column if not exists description text not null default '',
  add column if not exists logo_url text,
  add column if not exists owner_id uuid references public.student(student_id) on delete set null,
  add column if not exists institution_name text,
  add column if not exists affiliation_info text,
  add column if not exists registered_company_name text,
  add column if not exists company_registration_id text,
  add column if not exists registered_address text,
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected', 'suspended')),
  add column if not exists domain_status text not null default 'not_verified'
    check (domain_status in ('not_verified', 'pending', 'verified', 'expired')),
  add column if not exists domain_verified boolean not null default false,
  add column if not exists domain_verified_at timestamptz,
  add column if not exists identity_status text not null default 'not_submitted'
    check (identity_status in ('not_submitted', 'pending_review', 'approved', 'rejected')),
  add column if not exists identity_verified_at timestamptz;

update public.organisation o
set owner_id = m.student_id
from public.organisation_member m
where m.organisation_id = o.id
  and m.role = 'owner'
  and o.owner_id is null;

create unique index if not exists organisation_verified_domain_uidx
  on public.organisation (lower(website_domain))
  where domain_verified = true and website_domain is not null;

create index if not exists organisation_verification_status_idx
  on public.organisation (verification_status);

create index if not exists organisation_website_domain_idx
  on public.organisation (lower(website_domain))
  where website_domain is not null;

-- 2. Platform administrators table (strictly separate from organisation roles)
create table if not exists public.platform_admin (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.platform_admin enable row level security;
revoke all on public.platform_admin from anon, authenticated;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.platform_admin where user_id = auth.uid()
  );
$$;

create or replace function public.am_i_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin();
$$;

-- 3. Domain normalization and claim protection helpers
create or replace function public.normalize_domain(raw_input text) returns text
language plpgsql immutable strict set search_path = '' as $$
declare
  cleaned text;
  labels text[];
  lbl text;
  tld text;
begin
  cleaned := lower(btrim(raw_input));
  if cleaned = '' then
    raise exception 'Domain cannot be empty';
  end if;

  -- Strip URL scheme if provided
  cleaned := regexp_replace(cleaned, '^[a-z][a-z0-9+.-]*://', '');
  -- Reject credentials in URL
  if cleaned ~ '@' then
    raise exception 'Domain cannot contain credentials';
  end if;
  -- Strip path, query, fragment, port, trailing dots
  cleaned := split_part(cleaned, '/', 1);
  cleaned := split_part(cleaned, '?', 1);
  cleaned := split_part(cleaned, '#', 1);
  if cleaned ~ '^\[.*\]' or cleaned ~ '^[0-9.:]+$' then
    raise exception 'IP addresses are not allowed as domains';
  end if;
  cleaned := split_part(cleaned, ':', 1);
  cleaned := regexp_replace(cleaned, '\.+$', '');
  -- Strip leading www.
  cleaned := regexp_replace(cleaned, '^www\.', '');

  if char_length(cleaned) < 4 or char_length(cleaned) > 253 then
    raise exception 'Enter a valid domain name';
  end if;
  if cleaned !~ '^[a-z0-9.-]+$' or position('.' in cleaned) = 0 then
    raise exception 'Enter a valid domain name (for example: jklu.edu.in)';
  end if;
  if cleaned ~ '\.\.' or cleaned ~ '^\.' or cleaned ~ '\.$' then
    raise exception 'Enter a valid domain name';
  end if;

  -- Reject localhost and private/reserved local suffixes
  if cleaned = 'localhost'
     or cleaned ~ '\.(localhost|local|internal|lan|home|corp|arpa|localdomain|invalid|test|example)$' then
    raise exception 'Local and reserved domains are not permitted';
  end if;

  labels := string_to_array(cleaned, '.');
  if array_length(labels, 1) < 2 then
    raise exception 'Enter a full domain name with a top-level domain';
  end if;

  foreach lbl in array labels loop
    if char_length(lbl) not between 1 and 63 then
      raise exception 'Invalid domain label length';
    end if;
    if lbl ~ '^-' or lbl ~ '-$' then
      raise exception 'Invalid domain label format';
    end if;
  end loop;

  tld := labels[array_length(labels, 1)];
  if char_length(tld) < 2 or tld ~ '^[0-9]+$' then
    raise exception 'Invalid top-level domain';
  end if;

  return cleaned;
end;
$$;

create or replace function public.domain_ancestors(norm_domain text) returns text[]
language plpgsql immutable strict set search_path = '' as $$
declare
  parts text[] := string_to_array(norm_domain, '.');
  ancestors text[] := array[]::text[];
  i int;
begin
  if array_length(parts, 1) <= 2 then
    return ancestors;
  end if;
  for i in 2 .. (array_length(parts, 1) - 1) loop
    ancestors := array_append(ancestors, array_to_string(parts[i:array_length(parts, 1)], '.'));
  end loop;
  return ancestors;
end;
$$;

create or replace function public.domain_is_claimed(norm_domain text, exclude_org_id uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.organisation o
    where o.domain_verified = true
      and o.website_domain is not null
      and (exclude_org_id is null or o.id <> exclude_org_id)
      and (
        lower(o.website_domain) = norm_domain
        or lower(o.website_domain) = any(public.domain_ancestors(norm_domain))
      )
  );
$$;

-- 4. DOMAIN_VERIFICATION table
create table if not exists public.domain_verification (
  verification_id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisation(id) on delete cascade,
  domain text not null,
  verification_token_hash text not null unique,
  verification_method text not null default 'dns_txt' check (verification_method in ('dns_txt', 'manual_document')),
  status text not null default 'pending' check (status in ('pending', 'verified', 'expired', 'failed', 'superseded')),
  last_error text,
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_by uuid references public.student(student_id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists domain_verification_org_idx
  on public.domain_verification (organisation_id, created_at desc);
create unique index if not exists domain_verification_pending_dns_uidx
  on public.domain_verification (organisation_id)
  where status = 'pending' and verification_method = 'dns_txt';

alter table public.domain_verification enable row level security;
revoke all on public.domain_verification from anon, authenticated;

-- 5. ORGANISATION_VERIFICATION table (identity review & manual fallback)
create table if not exists public.organisation_verification (
  request_id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisation(id) on delete cascade,
  submitted_by uuid not null references public.student(student_id) on delete cascade,
  verification_mode text not null default 'standard' check (verification_mode in ('standard', 'manual_fallback')),
  proof_file_path text,
  supporting_url text,
  registration_reference text,
  evidence_notes text,
  identity_status text not null default 'pending_review' check (identity_status in ('pending_review', 'approved', 'rejected')),
  admin_notes text,
  reviewed_by uuid references public.student(student_id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists organisation_verification_org_idx
  on public.organisation_verification (organisation_id, submitted_at desc);
create index if not exists organisation_verification_status_idx
  on public.organisation_verification (identity_status);

alter table public.organisation_verification enable row level security;
revoke all on public.organisation_verification from anon, authenticated;

-- 6. Private Storage Bucket for organisation logos & verification documents
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organisation-files', 'organisation-files', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_org_manager_path(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and split_part(file_name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.organisation_member m
      where m.organisation_id = split_part(file_name, '/', 2)::uuid
        and m.student_id = auth.uid()
        and m.role in ('owner', 'administrator')
    );
$$;

create or replace function public.is_org_member_logo(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1
    from public.organisation o
    join public.organisation_member m on m.organisation_id = o.id
    where o.logo_url = file_name
      and m.student_id = auth.uid()
  );
$$;

drop policy if exists "Org users can upload organisation files" on storage.objects;
create policy "Org users can upload organisation files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'organisation-files'
  and (
    (
      split_part(name, '/', 1) = 'logos'
      and split_part(name, '/', 2) = auth.uid()::text
      and lower(name) ~ '\.(jpe?g|png)$'
    )
    or (
      split_part(name, '/', 1) = 'verification'
      and split_part(name, '/', 3) = auth.uid()::text
      and public.is_org_manager_path(name)
      and lower(name) ~ '\.(pdf|jpe?g|png)$'
    )
  )
);

drop policy if exists "Org users and admins can read permitted organisation files" on storage.objects;
create policy "Org users and admins can read permitted organisation files" on storage.objects for select to authenticated
using (
  bucket_id = 'organisation-files'
  and (
    (
      split_part(name, '/', 1) = 'logos'
      and (
        split_part(name, '/', 2) = auth.uid()::text
        or public.is_platform_admin()
        or public.is_org_member_logo(name)
      )
    )
    or (
      split_part(name, '/', 1) = 'verification'
      and (
        public.is_platform_admin()
        or public.is_org_manager_path(name)
      )
    )
  )
);

drop policy if exists "Org users can delete own uploaded organisation files" on storage.objects;
create policy "Org users can delete own uploaded organisation files" on storage.objects for delete to authenticated
using (
  bucket_id = 'organisation-files'
  and (
    (split_part(name, '/', 1) = 'logos' and split_part(name, '/', 2) = auth.uid()::text)
    or (split_part(name, '/', 1) = 'verification' and split_part(name, '/', 3) = auth.uid()::text and public.is_org_manager_path(name))
  )
);

-- 7. Status computation helper
create or replace function public.recompute_organisation_status(target_org_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  next_status text;
begin
  select * into o from public.organisation where id = target_org_id;
  if not found then
    return null;
  end if;

  if o.verification_status = 'suspended' then
    return 'suspended';
  end if;

  if o.domain_verified = true and o.identity_status = 'approved' then
    next_status := 'verified';
  elsif o.identity_status = 'rejected' then
    next_status := 'rejected';
  elsif o.domain_status = 'pending'
     or o.identity_status = 'pending_review'
     or o.domain_verified = true
     or o.identity_status = 'approved' then
    next_status := 'pending';
  else
    next_status := 'unverified';
  end if;

  update public.organisation
  set verification_status = next_status
  where id = target_org_id;

  return next_status;
end;
$$;

-- 8. Update my_organisations to surface verification status while preserving legacy keys
create or replace function public.my_organisations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'organisation_type', o.organisation_type,
    'website_domain', o.website_domain,
    'website_url', o.website_url,
    'logo_url', o.logo_url,
    'verification_status', o.verification_status,
    'domain_status', o.domain_status,
    'domain_verified', o.domain_verified,
    'identity_status', o.identity_status,
    'role', m.role,
    'invite_code', case when m.role in ('owner','administrator') then o.invite_code end,
    'member_count', (select count(*) from public.organisation_member x where x.organisation_id = o.id)
  ) order by o.created_at), '[]'::jsonb)
  from public.organisation o
  join public.organisation_member m on m.organisation_id = o.id
  where m.student_id = auth.uid();
$$;

-- 9. Update legacy create_organisation to set owner_id cleanly
create or replace function public.create_organisation(org_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to create an organisation'; end if;
  if char_length(btrim(org_name)) not between 2 and 80 or org_name is null then raise exception 'Use a name between 2 and 80 characters'; end if;
  insert into public.organisation(name, owner_id) values (btrim(org_name), auth.uid()) returning id into org_id;
  insert into public.organisation_member values (org_id, auth.uid(), 'owner', now());
  return org_id;
end; $$;

-- 10. Dedicated Organisation Registration RPC (College / University or Company)
create or replace function public.register_organisation(
  p_name text,
  p_type text,
  p_official_email text,
  p_website_url text,
  p_website_domain text,
  p_address text,
  p_description text default '',
  p_logo_url text default null,
  p_institution_name text default null,
  p_affiliation_info text default null,
  p_registered_company_name text default null,
  p_company_registration_id text default null,
  p_registered_address text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org_id uuid;
  norm_domain text;
  clean_website text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to register an organisation';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 80 then
    raise exception 'Organisation name must be between 2 and 80 characters';
  end if;
  if p_type not in ('college', 'company') then
    raise exception 'Select either College / University or Company';
  end if;
  if p_official_email is null or btrim(p_official_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid official email address';
  end if;
  if p_address is null or char_length(btrim(p_address)) < 5 then
    raise exception 'Enter the organisation address';
  end if;

  norm_domain := public.normalize_domain(coalesce(nullif(btrim(p_website_domain), ''), p_website_url));
  clean_website := btrim(coalesce(p_website_url, ''));
  if clean_website = '' then
    clean_website := 'https://' || norm_domain;
  elsif clean_website !~* '^https?://' then
    clean_website := 'https://' || clean_website;
  end if;

  if public.domain_is_claimed(norm_domain, null) then
    raise exception 'This domain is already verified by another organisation';
  end if;

  if p_type = 'college' and (p_institution_name is null or char_length(btrim(p_institution_name)) < 2) then
    raise exception 'Enter the official institution name';
  end if;
  if p_type = 'company' and (p_registered_company_name is null or char_length(btrim(p_registered_company_name)) < 2) then
    raise exception 'Enter the registered company name';
  end if;
  if p_type = 'company' and (p_company_registration_id is null or char_length(btrim(p_company_registration_id)) < 3) then
    raise exception 'Enter the CIN/LLPIN or business registration identifier';
  end if;

  insert into public.organisation(
    name,
    organisation_type,
    official_email,
    website_url,
    website_domain,
    address,
    description,
    logo_url,
    owner_id,
    institution_name,
    affiliation_info,
    registered_company_name,
    company_registration_id,
    registered_address,
    verification_status,
    domain_status,
    domain_verified,
    identity_status
  ) values (
    btrim(p_name),
    p_type,
    lower(btrim(p_official_email)),
    clean_website,
    norm_domain,
    btrim(p_address),
    coalesce(btrim(p_description), ''),
    nullif(btrim(coalesce(p_logo_url, '')), ''),
    auth.uid(),
    nullif(btrim(coalesce(p_institution_name, '')), ''),
    nullif(btrim(coalesce(p_affiliation_info, '')), ''),
    nullif(btrim(coalesce(p_registered_company_name, '')), ''),
    nullif(btrim(coalesce(p_company_registration_id, '')), ''),
    nullif(btrim(coalesce(p_registered_address, '')), ''),
    'unverified',
    'not_verified',
    false,
    'not_submitted'
  ) returning id into org_id;

  insert into public.organisation_member(organisation_id, student_id, role, joined_at)
  values (org_id, auth.uid(), 'owner', now());

  return org_id;
end;
$$;

-- 11. Update organisation profile & logo (owner only; changing domain resets domain verification)
create or replace function public.update_organisation_profile(
  p_org_id uuid,
  p_name text default null,
  p_official_email text default null,
  p_website_url text default null,
  p_website_domain text default null,
  p_address text default null,
  p_description text default null,
  p_logo_url text default null,
  p_institution_name text default null,
  p_affiliation_info text default null,
  p_registered_company_name text default null,
  p_company_registration_id text default null,
  p_registered_address text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  next_domain text;
  domain_changed boolean := false;
begin
  if not exists (
    select 1 from public.organisation_member
    where organisation_id = p_org_id and student_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Only the organisation owner can update organisation details';
  end if;

  select * into o from public.organisation where id = p_org_id for update;
  if not found then raise exception 'Organisation not found'; end if;

  if p_website_domain is not null and btrim(p_website_domain) <> '' then
    next_domain := public.normalize_domain(p_website_domain);
    if next_domain is distinct from o.website_domain then
      if public.domain_is_claimed(next_domain, p_org_id) then
        raise exception 'This domain is already verified by another organisation';
      end if;
      domain_changed := true;
    end if;
  else
    next_domain := o.website_domain;
  end if;

  update public.organisation
  set
    name = coalesce(nullif(btrim(p_name), ''), name),
    official_email = coalesce(nullif(lower(btrim(p_official_email)), ''), official_email),
    website_url = coalesce(nullif(btrim(p_website_url), ''), website_url),
    website_domain = next_domain,
    address = coalesce(nullif(btrim(p_address), ''), address),
    description = coalesce(p_description, description),
    logo_url = coalesce(nullif(btrim(p_logo_url), ''), logo_url),
    institution_name = coalesce(nullif(btrim(p_institution_name), ''), institution_name),
    affiliation_info = coalesce(nullif(btrim(p_affiliation_info), ''), affiliation_info),
    registered_company_name = coalesce(nullif(btrim(p_registered_company_name), ''), registered_company_name),
    company_registration_id = coalesce(nullif(btrim(p_company_registration_id), ''), company_registration_id),
    registered_address = coalesce(nullif(btrim(p_registered_address), ''), registered_address),
    domain_verified = case when domain_changed then false else domain_verified end,
    domain_status = case when domain_changed then 'not_verified' else domain_status end,
    domain_verified_at = case when domain_changed then null else domain_verified_at end
  where id = p_org_id;

  if domain_changed then
    update public.domain_verification
    set status = 'superseded'
    where organisation_id = p_org_id and status = 'pending';
    perform public.recompute_organisation_status(p_org_id);
  end if;
end;
$$;

-- 12. Organisation profile & verification overview RPCs
create or replace function public.organisation_details(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  my_role text;
begin
  select role into my_role
  from public.organisation_member
  where organisation_id = org_id and student_id = auth.uid();

  if my_role is null and not public.is_platform_admin() then
    raise exception 'Join this organisation to view its profile';
  end if;

  select * into o from public.organisation where id = org_id;
  if not found then
    raise exception 'Organisation not found';
  end if;

  return jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'organisation_type', o.organisation_type,
    'official_email', case when my_role in ('owner', 'administrator') or public.is_platform_admin() then o.official_email end,
    'website_url', o.website_url,
    'website_domain', o.website_domain,
    'address', o.address,
    'description', o.description,
    'logo_url', o.logo_url,
    'institution_name', o.institution_name,
    'affiliation_info', o.affiliation_info,
    'registered_company_name', o.registered_company_name,
    'company_registration_id', case when my_role in ('owner', 'administrator') or public.is_platform_admin() then o.company_registration_id end,
    'registered_address', o.registered_address,
    'verification_status', o.verification_status,
    'domain_status', o.domain_status,
    'domain_verified', o.domain_verified,
    'domain_verified_at', o.domain_verified_at,
    'identity_status', o.identity_status,
    'identity_verified_at', o.identity_verified_at,
    'created_at', o.created_at,
    'role', my_role,
    'invite_code', case when my_role in ('owner', 'administrator') then o.invite_code end
  );
end;
$$;

create or replace function public.verification_overview(org_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  my_role text;
begin
  select role into my_role
  from public.organisation_member
  where organisation_id = org_id and student_id = auth.uid();

  if (my_role not in ('owner', 'administrator') or my_role is null) and not public.is_platform_admin() then
    raise exception 'Only organisation owners and administrators can manage verification';
  end if;

  select * into o from public.organisation where id = org_id;
  if not found then raise exception 'Organisation not found'; end if;

  return jsonb_build_object(
    'organisation', public.organisation_details(org_id),
    'domain_verifications', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'verification_id', d.verification_id,
        'domain', d.domain,
        'verification_method', d.verification_method,
        'status', case when d.status = 'pending' and d.expires_at <= now() then 'expired' else d.status end,
        'last_error', d.last_error,
        'expires_at', d.expires_at,
        'verified_at', d.verified_at,
        'created_at', d.created_at
      ) order by d.created_at desc), '[]'::jsonb)
      from public.domain_verification d
      where d.organisation_id = org_id
    ),
    'identity_requests', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'request_id', r.request_id,
        'verification_mode', r.verification_mode,
        'proof_file_path', r.proof_file_path,
        'supporting_url', r.supporting_url,
        'registration_reference', r.registration_reference,
        'evidence_notes', r.evidence_notes,
        'identity_status', r.identity_status,
        'admin_notes', r.admin_notes,
        'submitted_at', r.submitted_at,
        'reviewed_at', r.reviewed_at
      ) order by r.submitted_at desc), '[]'::jsonb)
      from public.organisation_verification r
      where r.organisation_id = org_id
    )
  );
end;
$$;

-- 13. Identity verification submission RPC (standard or manual fallback)
create or replace function public.submit_identity_verification(
  p_org_id uuid,
  p_mode text default 'standard',
  p_proof_file_path text default null,
  p_supporting_url text default null,
  p_registration_reference text default null,
  p_evidence_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  o public.organisation%rowtype;
  req_id uuid;
begin
  if not exists (
    select 1 from public.organisation_member
    where organisation_id = p_org_id and student_id = auth.uid() and role in ('owner', 'administrator')
  ) then
    raise exception 'Only organisation owners and administrators can submit verification evidence';
  end if;

  if p_mode not in ('standard', 'manual_fallback') then
    raise exception 'Invalid verification mode';
  end if;

  select * into o from public.organisation where id = p_org_id for update;
  if not found then raise exception 'Organisation not found'; end if;
  if o.verification_status = 'suspended' then
    raise exception 'Suspended organisations cannot submit verification requests';
  end if;
  if p_proof_file_path is null and (p_supporting_url is null or btrim(p_supporting_url) = '') then
    raise exception 'Provide a supporting document or official verification webpage';
  end if;
  if p_proof_file_path is not null and split_part(p_proof_file_path, '/', 1) <> 'verification' then
    raise exception 'Invalid verification document path';
  end if;

  insert into public.organisation_verification(
    organisation_id,
    submitted_by,
    verification_mode,
    proof_file_path,
    supporting_url,
    registration_reference,
    evidence_notes,
    identity_status
  ) values (
    p_org_id,
    auth.uid(),
    p_mode,
    nullif(btrim(coalesce(p_proof_file_path, '')), ''),
    nullif(btrim(coalesce(p_supporting_url, '')), ''),
    nullif(btrim(coalesce(p_registration_reference, '')), ''),
    nullif(btrim(coalesce(p_evidence_notes, '')), ''),
    'pending_review'
  ) returning request_id into req_id;

  update public.organisation
  set identity_status = 'pending_review',
      identity_verified_at = null
  where id = p_org_id;

  perform public.recompute_organisation_status(p_org_id);
  return req_id;
end;
$$;

-- 14. Server-only domain verification state mutations (service_role ONLY)
create or replace function public.store_domain_verification_token(
  p_org_id uuid,
  p_domain text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_actor uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  norm_domain text;
  ver_id uuid;
  o public.organisation%rowtype;
begin
  select * into o from public.organisation where id = p_org_id for update;
  if not found then raise exception 'Organisation not found'; end if;
  if o.verification_status = 'suspended' then
    raise exception 'Suspended organisations cannot verify domains';
  end if;

  norm_domain := public.normalize_domain(p_domain);
  if public.domain_is_claimed(norm_domain, p_org_id) then
    raise exception 'This domain is already verified by another organisation';
  end if;

  update public.domain_verification
  set status = 'superseded'
  where organisation_id = p_org_id and status = 'pending' and verification_method = 'dns_txt';

  insert into public.domain_verification(
    organisation_id, domain, verification_token_hash, verification_method, status, expires_at, created_by
  ) values (
    p_org_id, norm_domain, p_token_hash, 'dns_txt', 'pending', p_expires_at, p_actor
  ) returning verification_id into ver_id;

  update public.organisation
  set website_domain = norm_domain,
      domain_status = 'pending',
      domain_verified = false,
      domain_verified_at = null
  where id = p_org_id;

  perform public.recompute_organisation_status(p_org_id);
  return ver_id;
end;
$$;

create or replace function public.complete_domain_verification(
  p_verification_id uuid,
  p_org_id uuid,
  p_domain text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  norm_domain text := public.normalize_domain(p_domain);
  dv public.domain_verification%rowtype;
  next_status text;
  now_ts timestamptz := now();
begin
  perform 1 from public.organisation where id = p_org_id for update;

  select * into dv
  from public.domain_verification
  where verification_id = p_verification_id and organisation_id = p_org_id
  for update;

  if not found or dv.status <> 'pending' or dv.expires_at <= now_ts then
    raise exception 'Verification token is no longer active';
  end if;
  if public.domain_is_claimed(norm_domain, p_org_id) then
    raise exception 'This domain has already been verified by another organisation';
  end if;

  update public.domain_verification
  set status = 'verified',
      verified_at = now_ts,
      last_error = null
  where verification_id = p_verification_id;

  update public.organisation
  set website_domain = norm_domain,
      domain_status = 'verified',
      domain_verified = true,
      domain_verified_at = now_ts
  where id = p_org_id;

  next_status := public.recompute_organisation_status(p_org_id);
  return jsonb_build_object(
    'verified', true,
    'domain', norm_domain,
    'domain_status', 'verified',
    'verification_status', next_status,
    'verified_at', now_ts
  );
end;
$$;

create or replace function public.expire_domain_verification(
  p_verification_id uuid,
  p_org_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.domain_verification
  set status = 'expired'
  where verification_id = p_verification_id and organisation_id = p_org_id and status = 'pending';

  update public.organisation
  set domain_status = 'expired',
      domain_verified = false
  where id = p_org_id and domain_verified = false;

  perform public.recompute_organisation_status(p_org_id);
end;
$$;

create or replace function public.record_domain_verification_attempt_error(
  p_verification_id uuid,
  p_error text
) returns void
language sql security definer set search_path = '' as $$
  update public.domain_verification
  set last_error = p_error
  where verification_id = p_verification_id and status = 'pending';
$$;

-- 15. Platform Admin Dashboard RPCs (enforces public.is_platform_admin())
create or replace function public.admin_list_organisations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator privileges required';
  end if;

  return jsonb_build_object(
    'stats', (
      select jsonb_build_object(
        'total', count(*),
        'verified', count(*) filter (where verification_status = 'verified'),
        'pending', count(*) filter (where verification_status = 'pending'),
        'rejected', count(*) filter (where verification_status = 'rejected'),
        'suspended', count(*) filter (where verification_status = 'suspended'),
        'unverified', count(*) filter (where verification_status = 'unverified')
      )
      from public.organisation
    ),
    'organisations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id,
        'name', o.name,
        'organisation_type', o.organisation_type,
        'official_email', o.official_email,
        'website_url', o.website_url,
        'website_domain', o.website_domain,
        'address', o.address,
        'description', o.description,
        'institution_name', o.institution_name,
        'affiliation_info', o.affiliation_info,
        'registered_company_name', o.registered_company_name,
        'company_registration_id', o.company_registration_id,
        'registered_address', o.registered_address,
        'verification_status', o.verification_status,
        'domain_status', o.domain_status,
        'domain_verified', o.domain_verified,
        'domain_verified_at', o.domain_verified_at,
        'identity_status', o.identity_status,
        'identity_verified_at', o.identity_verified_at,
        'created_at', o.created_at,
        'latest_domain_verification', (
          select jsonb_build_object(
            'verification_id', d.verification_id,
            'domain', d.domain,
            'verification_method', d.verification_method,
            'status', d.status,
            'last_error', d.last_error,
            'verified_at', d.verified_at,
            'created_at', d.created_at
          )
          from public.domain_verification d
          where d.organisation_id = o.id
          order by d.created_at desc
          limit 1
        ),
        'latest_identity_request', (
          select jsonb_build_object(
            'request_id', r.request_id,
            'verification_mode', r.verification_mode,
            'proof_file_path', r.proof_file_path,
            'supporting_url', r.supporting_url,
            'registration_reference', r.registration_reference,
            'evidence_notes', r.evidence_notes,
            'identity_status', r.identity_status,
            'admin_notes', r.admin_notes,
            'submitted_at', r.submitted_at,
            'reviewed_at', r.reviewed_at
          )
          from public.organisation_verification r
          where r.organisation_id = o.id
          order by r.submitted_at desc
          limit 1
        )
      ) order by
        case o.verification_status
          when 'pending' then 0
          when 'unverified' then 1
          when 'rejected' then 2
          when 'verified' then 3
          else 4
        end,
        o.created_at desc
      ), '[]'::jsonb)
      from public.organisation o
    )
  );
end;
$$;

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
    if latest_req.request_id is null then
      raise exception 'An identity verification submission is required before approval';
    end if;

    if p_approve_manual_domain then
      if o.website_domain is null then
        raise exception 'Organisation must have an official domain before domain verification can be approved';
      end if;
      if latest_req.request_id is null or latest_req.verification_mode <> 'manual_fallback' then
        raise exception 'Manual domain approval requires a manual fallback verification request';
      end if;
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

-- 16. Privilege grants
revoke all on function
  public.is_platform_admin(),
  public.am_i_platform_admin(),
  public.normalize_domain(text),
  public.domain_ancestors(text),
  public.domain_is_claimed(text, uuid),
  public.is_org_manager_path(text),
  public.is_org_member_logo(text),
  public.recompute_organisation_status(uuid),
  public.register_organisation(text,text,text,text,text,text,text,text,text,text,text,text,text),
  public.update_organisation_profile(uuid,text,text,text,text,text,text,text,text,text,text,text,text),
  public.organisation_details(uuid),
  public.verification_overview(uuid),
  public.submit_identity_verification(uuid,text,text,text,text,text),
  public.store_domain_verification_token(uuid,text,text,timestamptz,uuid),
  public.complete_domain_verification(uuid,uuid,text),
  public.expire_domain_verification(uuid,uuid),
  public.record_domain_verification_attempt_error(uuid,text),
  public.admin_list_organisations(),
  public.admin_review_organisation(uuid,text,text,boolean)
from public, anon, authenticated;

grant execute on function
  public.is_platform_admin(),
  public.am_i_platform_admin(),
  public.normalize_domain(text),
  public.domain_ancestors(text),
  public.domain_is_claimed(text, uuid),
  public.is_org_manager_path(text),
  public.is_org_member_logo(text),
  public.register_organisation(text,text,text,text,text,text,text,text,text,text,text,text,text),
  public.update_organisation_profile(uuid,text,text,text,text,text,text,text,text,text,text,text,text),
  public.organisation_details(uuid),
  public.verification_overview(uuid),
  public.submit_identity_verification(uuid,text,text,text,text,text),
  public.admin_list_organisations(),
  public.admin_review_organisation(uuid,text,text,boolean)
to authenticated;

grant execute on function
  public.store_domain_verification_token(uuid,text,text,timestamptz,uuid),
  public.complete_domain_verification(uuid,uuid,text),
  public.expire_domain_verification(uuid,uuid),
  public.record_domain_verification_attempt_error(uuid,text)
to service_role;

commit;
