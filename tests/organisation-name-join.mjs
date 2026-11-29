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
for (const file of ['2026-11-29-organisations.sql', '2026-11-29-organisation-management.sql', '2026-11-29-organisation-verification.sql', '2026-11-29-join-organisation-by-name.sql']) {
  await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
}
const ids = [1, 2, 3].map(n => `00000000-0000-0000-0000-00000000000${n}`)
for (const [i, id] of ids.entries()) await db.query('insert into auth.users values($1,$2,$3)', [id, `user${i}@example.test`, { first_name: `User${i}`, last_name: 'Test', department: 'CS' }])
const asUser = async id => {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ''])
  await db.exec('set role authenticated')
}
const rpc = async (sql, params = []) => (await db.query(sql, params)).rows[0]

await asUser(ids[0])
const org1 = (await rpc("select create_organisation('North College') as id")).id
await asUser(ids[1])
const org2 = (await rpc("select create_organisation('North College') as id")).id
await asUser(ids[2])
const matches = (await rpc('select search_organisations($1) as results', ['nOrTh'])).results
assert.equal(matches.length, 2)
assert.deepEqual(matches.map(item => item.member_count), [1, 1])
assert.ok(matches.every(item => item.name === 'North College' && item.verification_status === 'unverified' && !('invite_code' in item)))
assert.deepEqual((await rpc('select search_organisations($1) as results', ['z'])).results, [])
await rpc('select join_organisation_by_id($1)', [org2])
assert.equal((await rpc('select my_organisations() as orgs')).orgs[0].role, 'member')
assert.equal((await rpc('select search_organisations($1) as results', ['North'])).results.find(item => item.id === org2).member_count, 2)
await assert.rejects(rpc('select join_organisation_by_id($1)', ['00000000-0000-0000-0000-000000000099']), /Organisation not found/)
await asUser(null)
await assert.rejects(rpc('select search_organisations($1)', ['North']), /Sign in/)
await assert.rejects(rpc('select join_organisation_by_id($1)', [org1]), /Sign in/)
await db.close()
console.log('PASS: name search, duplicate names, public result fields, member counts, join, and sign-in checks.')
