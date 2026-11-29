import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth, public, storage to authenticated;
grant execute on function auth.uid() to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
`)
await db.exec(await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
await db.exec('grant all on all tables in schema public to authenticated; grant select on storage.objects to authenticated')
await db.exec(await readFile(new URL('../migrations/2026-11-29-organisations.sql', import.meta.url), 'utf8'))
await db.exec(await readFile(new URL('../migrations/2026-11-29-organisation-management.sql', import.meta.url), 'utf8'))
await db.query("insert into auth.users values($1,$2,$3)",['00000000-0000-0000-0000-000000000001','student0@example.test',{first_name:'Student0',last_name:'Test',department:'CS'}])
await db.exec(await readFile(new URL('../migrations/2026-11-29-eight-digit-student-ids.sql', import.meta.url), 'utf8'))
const ids = [1,2,3,4].map(n => '00000000-0000-0000-0000-00000000000' + n)
for (const [i,id] of ids.entries()) if (i > 0) await db.query("insert into auth.users values($1,$2,$3)",[id,'student'+i+'@example.test',{first_name:'Student'+i,last_name:'Test',department:'CS'}])
await db.exec(`
create sequence public.student_code_sequence start with 10000000;
alter table public.student alter column student_code set default nextval('public.student_code_sequence')::text;
drop trigger student_code_immutable on public.student;
with ranked as (select student_id, row_number() over (order by email) as n from student)
update student set student_code = (9999999 + ranked.n)::text from ranked where student.student_id = ranked.student_id;
create trigger student_code_immutable before update of student_code on public.student
for each row execute function public.keep_student_code();
`)
await db.exec(await readFile(new URL('../migrations/2026-11-29-eight-digit-student-ids.sql', import.meta.url), 'utf8'))
const studentCodes = (await db.query('select student_code from student order by email')).rows.map(row => row.student_code)
assert.equal(new Set(studentCodes).size, ids.length)
assert.ok(studentCodes.every(code => /^[0-9]{8}$/.test(code)))
assert.ok(studentCodes.some((code, index) => index > 0 && Number(code) !== Number(studentCodes[index - 1]) + 1))
assert.equal((await db.query("select to_regclass('public.student_code_sequence') as sequence")).rows[0].sequence, null)
await db.exec(await readFile(new URL('../migrations/2026-11-29-eight-digit-student-ids.sql', import.meta.url), 'utf8'))
assert.deepEqual((await db.query('select student_code from student order by email')).rows.map(row => row.student_code), studentCodes)
await assert.rejects(db.query('update student set student_code=$1 where student_id=$2',['87654321',ids[0]]),/cannot be changed/)
const asUser = async id => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]); await db.exec('set role authenticated') }
const rpc = async (sql,params=[]) => (await db.query(sql,params)).rows[0]
await asUser(ids[0])
const { id: org } = await rpc("select create_organisation('Test Society') as id")
const { orgs } = await rpc('select my_organisations() as orgs')
assert.equal(orgs[0].role,'owner')
const code = orgs[0].invite_code
await assert.rejects(db.query("insert into organisation_member values($1,$2,'owner',now())",[org,ids[1]]),/permission denied/)
await asUser(ids[1]); await rpc('select join_organisation($1)',[code])
await assert.rejects(db.query('select manage_organisation_member($1,$2,$3)',[org,ids[1],'administrator']),/Only the owner/)
await asUser(ids[0]); await rpc('select manage_organisation_member($1,$2,$3)',[org,ids[1],'administrator'])
await asUser(ids[2]); await rpc('select join_organisation($1)',[code])
await asUser(ids[1])
await assert.rejects(db.query('select manage_organisation_member($1,$2,$3)',[org,ids[0],null]),/owner cannot/)
await rpc('select manage_organisation_member($1,$2,$3)',[org,ids[2],null])
await asUser(ids[2]); await assert.rejects(db.query('select organisation_directory($1)',[org]),/Join this organisation/)
await asUser(ids[3]); await assert.rejects(db.query('select member_portfolio($1)',[ids[0]]),/members only/)
await asUser(ids[1]); const { portfolio } = await rpc('select member_portfolio($1) as portfolio',[ids[0]])
assert.deepEqual(portfolio,{projects:[],certificates:[]})
const { people } = await rpc('select organisation_directory($1) as people',[org])
assert.equal(people.length,2); assert.equal('email' in people[0],false)
await rpc('select rotate_organisation_invite($1)',[org])
await asUser(ids[2]); await assert.rejects(db.query('select join_organisation($1)',[code]),/invalid/)
await db.exec('reset role')
await db.query("insert into project(project_id,title,file_path,start_date,end_date,student_id) values(gen_random_uuid(),'Private project',$1,'2026-01-01','2026-02-01',$2)",['projects/'+ids[0]+'/report.pdf',ids[0]])
await db.query("insert into storage.objects(bucket_id,name) values('student-files',$1)",['projects/'+ids[0]+'/report.pdf'])
await asUser(ids[1]); assert.equal((await db.query('select * from storage.objects')).rows.length,1)
assert.equal((await db.query('select * from project')).rows.length,0)
await asUser(ids[3]); assert.equal((await db.query('select * from storage.objects')).rows.length,0)
await assert.rejects(db.query('select rename_organisation($1,$2)',[org,'Wrong Name']),/Only the owner/)
await assert.rejects(db.query('select delete_organisation($1)',[org]),/Only the owner/)
await asUser(ids[1])
await assert.rejects(db.query('select invite_organisation_member($1,$2,$3)',[org,'student2@example.test','administrator']),/cannot assign/)
await rpc('select invite_organisation_member($1,$2,$3)',[org,'student2@example.test','member'])
await asUser(ids[2])
assert.equal((await rpc('select my_organisation_invitations() as invitations')).invitations.length,1)
await assert.rejects(db.query('select organisation_directory($1)',[org]),/Join this organisation/)
await rpc('select respond_organisation_invitation($1,$2)',[org,true])
assert.equal((await rpc('select my_organisations() as orgs')).orgs[0].role,'member')
await assert.rejects(db.query('select invite_organisation_member($1,$2,$3)',[org,'student3@example.test','member']),/Only owners/)
await assert.rejects(db.query('select rename_organisation($1,$2)',[org,'Wrong Name']),/Only the owner/)
await asUser(ids[0])
await rpc('select rename_organisation($1,$2)',[org,'Renamed Society'])
assert.equal((await rpc('select my_organisations() as orgs')).orgs[0].name,'Renamed Society')
await assert.rejects(db.query('select invite_organisation_member($1,$2,$3)',[org,'student2@example.test','member']),/already a member/)
await assert.rejects(db.query('select invite_organisation_member_by_id($1,$2,$3)',[org,'123','member']),/8-digit/)
await assert.rejects(db.query('select invite_organisation_member_by_id($1,$2,$3)',[org,'99999999','member']),/No student account/)
await rpc('select invite_organisation_member_by_id($1,$2,$3)',[org,studentCodes[3],'member'])
assert.equal((await rpc('select organisation_invitations($1) as invitations',[org])).invitations.length,1)
await rpc('select cancel_organisation_invitation($1,$2)',[org,ids[3]])
await asUser(ids[3]); assert.equal((await rpc('select my_organisation_invitations() as invitations')).invitations.length,0)
await asUser(ids[0])
await rpc('select delete_organisation($1)',[org])
assert.equal((await rpc('select my_organisations() as orgs')).orgs.length,0)
await db.close()
console.log('PASS: organisation creation, role boundaries, invitation acceptance and cancellation, rename and delete permissions, directory privacy, invite rotation, and shared-file isolation.')
