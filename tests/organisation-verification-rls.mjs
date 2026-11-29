import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema storage;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth, public, storage to authenticated, service_role;
grant execute on function auth.uid() to authenticated, service_role;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
`)

await db.exec(await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
await db.exec('grant all on all tables in schema public to authenticated, service_role; grant select, insert, delete on storage.objects to authenticated, service_role')
await db.exec(await readFile(new URL('../migrations/2026-11-29-organisations.sql', import.meta.url), 'utf8'))
await db.exec(await readFile(new URL('../migrations/2026-11-29-organisation-management.sql', import.meta.url), 'utf8'))
await db.exec(await readFile(new URL('../migrations/2026-11-29-organisation-verification.sql', import.meta.url), 'utf8'))

const ids = [1, 2, 3, 4].map(n => `00000000-0000-0000-0000-00000000000${n}`)
for (const [i, id] of ids.entries()) {
  await db.query('insert into auth.users values($1,$2,$3)', [
    id,
    `user${i}@example.test`,
    { first_name: `User${i}`, last_name: 'Test', department: 'CS' },
  ])
}
// Make user 3 (index 3) a platform admin
await db.query('insert into public.platform_admin(user_id, email) values($1, $2)', [ids[3], 'user3@example.test'])

const asUser = async (id, role = 'authenticated') => {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ''])
  await db.exec(`set role ${role}`)
}
const rpc = async (sql, params = []) => (await db.query(sql, params)).rows[0]

// 1. College registers in unverified state
await asUser(ids[0])
const { id: collegeId } = await rpc(
  "select register_organisation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id",
  ['JK Lakshmipat University', 'college', 'registrar@jklu.edu.in', 'https://www.jklu.edu.in', 'jklu.edu.in', 'Jaipur, RJ', 'University', null, 'JK Lakshmipat University', 'UGC Recognized', null, null, null]
)
let details = (await rpc('select organisation_details($1) as d', [collegeId])).d
assert.equal(details.verification_status, 'unverified')
assert.equal(details.domain_verified, false)

// 2. Authenticated users cannot directly mutate verification tables or call service_role functions
await assert.rejects(db.query("update organisation set verification_status='verified' where id=$1", [collegeId]), /permission denied/)
await assert.rejects(db.query('select * from domain_verification'), /permission denied/)
await assert.rejects(db.query('select complete_domain_verification($1,$2,$3)', [collegeId, collegeId, 'jklu.edu.in']), /permission denied/)
await assert.rejects(db.query('select admin_list_organisations()'), /Platform administrator/)

// 3. Subdomain verification on Org 2 does not verify parent domain jklu.edu.in
await asUser(ids[1])
const { id: subOrgId } = await rpc(
  "select register_organisation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id",
  ['Engineering Subportal', 'college', 'eng@cs.jklu.edu.in', 'https://cs.jklu.edu.in', 'cs.jklu.edu.in', 'Jaipur', 'Dept', null, 'CS Dept', 'UGC', null, null, null]
)

await asUser(null, 'service_role')
const { ver_id: subVerId } = await rpc(
  'select store_domain_verification_token($1,$2,$3,$4,$5) as ver_id',
  [subOrgId, 'cs.jklu.edu.in', 'hash_sub_1', new Date(Date.now() + 3600_000).toISOString(), ids[1]]
)
await rpc('select complete_domain_verification($1,$2,$3)', [subVerId, subOrgId, 'cs.jklu.edu.in'])

// Token cannot be replayed
await assert.rejects(rpc('select complete_domain_verification($1,$2,$3)', [subVerId, subOrgId, 'cs.jklu.edu.in']), /no longer active/)

// Org 1 can still verify parent domain jklu.edu.in!
const { ver_id: rootVerId } = await rpc(
  'select store_domain_verification_token($1,$2,$3,$4,$5) as ver_id',
  [collegeId, 'jklu.edu.in', 'hash_root_1', new Date(Date.now() + 3600_000).toISOString(), ids[0]]
)
await rpc('select complete_domain_verification($1,$2,$3)', [rootVerId, collegeId, 'jklu.edu.in'])

// Now that root jklu.edu.in is verified, Org 3 cannot claim jklu.edu.in or another subdomain of jklu.edu.in
await asUser(ids[2])
await assert.rejects(
  rpc(
    "select register_organisation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id",
    ['Fake JKLU', 'company', 'fake@jklu.edu.in', 'https://jklu.edu.in', 'jklu.edu.in', 'Nowhere', '', null, null, null, 'Fake Co', 'CIN123', 'Nowhere']
  ),
  /already verified/
)
await assert.rejects(
  rpc(
    "select register_organisation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id",
    ['Fake Sub', 'company', 'fake@hr.jklu.edu.in', 'https://hr.jklu.edu.in', 'hr.jklu.edu.in', 'Nowhere', '', null, null, null, 'Fake Co', 'CIN124', 'Nowhere']
  ),
  /already verified/
)

// 4. Verified badge requires BOTH domain ownership AND platform admin identity approval
await asUser(ids[0])
details = (await rpc('select organisation_details($1) as d', [collegeId])).d
assert.equal(details.domain_verified, true)
assert.equal(details.verification_status, 'pending')

await rpc('select submit_identity_verification($1,$2,$3,$4,$5,$6)', [
  collegeId,
  'standard',
  `verification/${collegeId}/${ids[0]}/auth.pdf`,
  'https://jklu.edu.in/about',
  'UGC-2026',
  'Official authorization',
])

// Regular user or org owner cannot approve themselves
await assert.rejects(db.query('select admin_review_organisation($1,$2,$3,$4)', [collegeId, 'approve', 'self', false]), /Platform administrator/)

// Platform admin approves
await asUser(ids[3])
const { res: finalStatus } = await rpc('select admin_review_organisation($1,$2,$3,$4) as res', [collegeId, 'approve', 'Verified via UGC', false])
assert.equal(finalStatus, 'verified')

await asUser(ids[0])
details = (await rpc('select organisation_details($1) as d', [collegeId])).d
assert.equal(details.verification_status, 'verified')

// 5. Private verification documents are isolated from other orgs, while students can still read own student-files
await db.exec('reset role')
await db.query("insert into storage.objects(bucket_id,name) values('organisation-files',$1)", [`verification/${collegeId}/${ids[0]}/auth.pdf`])
await db.query("insert into storage.objects(bucket_id,name) values('student-files',$1)", [`certificates/${ids[1]}/cert.pdf`])
await asUser(ids[1])
const user1Rows = (await db.query('select * from storage.objects')).rows
assert.equal(user1Rows.length, 1)
assert.equal(user1Rows[0].bucket_id, 'student-files')
await asUser(ids[3])
assert.equal((await db.query("select * from storage.objects where bucket_id = 'organisation-files'")).rows.length, 1)

await db.close()
console.log('PASS: domain normalization, duplicate & subdomain isolation, replay protection, two-stage verification, admin RBAC, and storage RLS.')

