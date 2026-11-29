import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.exec([
  'create role anon; create role authenticated;',
  'create schema auth; create schema storage;',
  'create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);',
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
  'grant usage on schema auth, public, storage to authenticated;',
  'grant execute on function auth.uid() to authenticated;',
  'create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);',
  'create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);',
  'alter table storage.objects enable row level security;'
].join('\n'))
for (const file of ['database.sql', 'migrations/2026-11-29-organisations.sql', 'migrations/2026-11-29-organisation-management.sql', 'migrations/2026-11-29-organisation-groups.sql', 'migrations/2026-11-29-organisation-group-invitations.sql', 'migrations/2026-11-29-organisation-group-home.sql']) {
  await db.exec(await readFile(new URL('../' + file, import.meta.url), 'utf8'))
}
const ids = [1, 2, 3, 4].map(n => '00000000-0000-0000-0000-00000000000' + n)
for (const [i, id] of ids.entries()) {
  await db.query('insert into auth.users values($1,$2,$3)', [id, 'student' + i + '@example.test', { first_name: 'Student' + i, last_name: 'Test', department: 'CS' }])
}
const asUser = async id => {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
  await db.exec('set role authenticated')
}
const rpc = async (sql, params = []) => (await db.query(sql, params)).rows[0]

await asUser(ids[0])
const { org_id: orgId } = await rpc("select create_organisation('Test Society') as org_id")
const { invite_code: inviteCode } = (await rpc('select my_organisations() as orgs')).orgs[0]
for (const id of ids.slice(1, 3)) {
  await asUser(id)
  await rpc('select join_organisation($1)', [inviteCode])
}
await asUser(ids[2])
await assert.rejects(db.query("select create_organisation_group($1,'Robotics',$2)", [orgId, ids[2]]), /Only organisation owners/)
await asUser(ids[0])
const { group_id: groupId } = await rpc("select create_organisation_group($1,'Robotics',$2,'Build practical robotics projects') as group_id", [orgId, ids[1]])
assert.equal((await rpc('select organisation_groups($1) as groups', [orgId])).groups[0].description, 'Build practical robotics projects')
await assert.rejects(db.query("select create_organisation_group($1,'Invalid',$2,'x')", [orgId, ids[1]]), /between 2 and 600/)
await assert.rejects(db.query('select set_organisation_group_description($1,$2)', [groupId, 'x'.repeat(601)]), /between 2 and 600/)
await assert.rejects(db.query("select create_organisation_group($1,'Bad Head',$2)", [orgId, ids[3]]), /Choose a Group Head/)
const { group_id: inviteGroup } = await rpc("select create_organisation_group($1,'Design',$2) as group_id", [orgId, ids[0]])
await assert.rejects(db.query('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[3]]), /Choose a member/)
await rpc('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[2]])
await assert.rejects(db.query('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[2]]), /already has a group invitation/)
await asUser(ids[2])
assert.equal((await rpc('select my_group_invitations($1) as invites', [orgId])).invites[0].group_id, inviteGroup)
await assert.rejects(db.query('select * from organisation_group_invitation'), /permission denied/)
await assert.rejects(db.query('select organisation_group_invitations($1)', [inviteGroup]), /Only organisation owners/)
await assert.rejects(db.query('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[1]]), /Only organisation owners/)
await rpc('select respond_group_invitation($1,false)', [inviteGroup])
assert.equal((await rpc('select my_group_invitations($1) as invites', [orgId])).invites.length, 0)
await asUser(ids[0])
await rpc('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[2]])
await asUser(ids[2])
await rpc('select respond_group_invitation($1,true)', [inviteGroup])
assert.equal((await rpc('select organisation_groups($1) as groups', [orgId])).groups.find(group => group.id === inviteGroup).my_role, 'member')
await asUser(ids[0])
await rpc('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[1]])
assert.equal((await rpc('select organisation_group_invitations($1) as invites', [inviteGroup])).invites.length, 1)
await rpc('select cancel_group_invitation($1,$2)', [inviteGroup, ids[1]])
assert.equal((await rpc('select organisation_group_invitations($1) as invites', [inviteGroup])).invites.length, 0)
await rpc('select invite_organisation_group_member($1,$2)', [inviteGroup, ids[1]])
await asUser(ids[1])
await rpc('select join_organisation_group($1)', [inviteGroup])
assert.equal((await rpc('select my_group_invitations($1) as invites', [orgId])).invites.length, 0)
await asUser(ids[0])
await rpc('select delete_organisation_group($1)', [inviteGroup])
await asUser(ids[3])
await assert.rejects(db.query('select organisation_groups($1)', [orgId]), /Join this organisation/)
await assert.rejects(db.query('select join_organisation_group($1)', [groupId]), /Join the organisation/)
await assert.rejects(db.query('select organisation_group_directory($1)', [groupId]), /Join this organisation/)
await assert.rejects(db.query('select group_portfolio($1,$2)', [groupId, ids[1]]), /Join this organisation/)
await asUser(ids[2])
const { groups } = await rpc('select organisation_groups($1) as groups', [orgId])
assert.equal(groups[0].head_id, ids[1])
assert.equal(groups[0].my_role, null)
assert.equal((await rpc('select organisation_group_directory($1) as people', [groupId])).people.length, 1)
assert.equal((await rpc('select group_portfolio($1,$2) as work', [groupId, ids[1]])).work.projects.length, 0)
await assert.rejects(db.query("select set_organisation_group_description($1,'Changed')", [groupId]), /Only organisation administrators/)
await rpc('select join_organisation_group($1)', [groupId])
await assert.rejects(db.query('select * from organisation_group_member'), /permission denied/)

await db.exec('reset role')
const certs = [1, 2].map(n => '10000000-0000-0000-0000-00000000000' + n)
const projects = [1, 2].map(n => '20000000-0000-0000-0000-00000000000' + n)
await db.query("insert into category values($1,'Skills')", [ids[2]])
for (const [i, id] of certs.entries()) {
  await db.query("insert into certificate(certificate_id,title,issuer,issue_date,file_path,student_id,category_name) values($1,$2,'Academy','2026-01-01',$3,$4,'Skills')", [id, 'Certificate ' + (i + 1), 'certificates/' + ids[2] + '/' + id + '.pdf', ids[2]])
}
for (const [i, id] of projects.entries()) {
  await db.query("insert into project(project_id,title,file_path,start_date,end_date,student_id) values($1,$2,$3,'2026-01-01','2026-02-01',$4)", [id, 'Project ' + (i + 1), 'projects/' + ids[2] + '/' + id + '.pdf', ids[2]])
}
await asUser(ids[2])
await assert.rejects(db.query('select set_group_shares($1,$2,$3)', [groupId, [certs[0], ids[1]], []]), /only items from your own collection/)
await rpc('select set_group_shares($1,$2,$3)', [groupId, [certs[0]], [projects[0]]])
const { mine } = await rpc('select group_portfolio($1,$2) as mine', [groupId, ids[2]])
assert.equal(mine.certificates.length, 1)
assert.equal(mine.projects.length, 1)
assert.equal(mine.certificates[0].certificate_id, certs[0])
await db.exec('reset role; reset request.jwt.claim.sub; set role authenticated')
await assert.rejects(db.query('select group_portfolio($1,$2)', [groupId, ids[2]]), /Join this organisation/)
await asUser(ids[1])
await rpc("select set_organisation_group_description($1,'Run robotics workshops')", [groupId])
assert.equal((await rpc('select organisation_groups($1) as groups', [orgId])).groups[0].description, 'Run robotics workshops')
const { shared } = await rpc('select group_portfolio($1,$2) as shared', [groupId, ids[2]])
assert.equal(shared.projects[0].project_id, projects[0])
assert.equal(shared.certificates.some(c => c.certificate_id === certs[1]), false)
const { directory } = await rpc('select organisation_group_directory($1) as directory', [groupId])
assert.equal(directory.length, 2)
assert.equal('email' in directory[0], false)
await assert.rejects(db.query('select leave_organisation_group($1)', [groupId]), /assign another Group Head/)
await asUser(ids[0])
await rpc('select assign_group_head($1,$2)', [groupId, ids[2]])
await asUser(ids[1])
assert.equal((await rpc('select group_portfolio($1,$2) as work', [groupId, ids[2]])).work.certificates.length, 1)
await rpc('select leave_organisation_group($1)', [groupId])
await asUser(ids[0])
await assert.rejects(db.query('select manage_organisation_member($1,$2,$3)', [orgId, ids[2], null]), /Assign another Group Head/)
await rpc('select assign_group_head($1,$2)', [groupId, ids[1]])
await rpc('select manage_organisation_member($1,$2,$3)', [orgId, ids[2], null])
assert.equal((await rpc('select organisation_group_directory($1) as directory', [groupId])).directory.length, 1)
await rpc('select delete_organisation_group($1)', [groupId])
assert.equal((await rpc('select organisation_groups($1) as groups', [orgId])).groups.length, 0)
await db.close()
console.log('PASS: group creation, invitations, head assignment, self-join, selected sharing, access boundaries, membership cleanup, and deletion.')
