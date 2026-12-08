select jsonb_build_object(
 'tables', (select jsonb_agg(to_jsonb(t) order by t.table_name) from (
   select table_name, jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable) order by ordinal_position) as columns
   from information_schema.columns where table_schema='public' group by table_name
 ) t),
 'constraints', (select jsonb_agg(jsonb_build_object('table',r.relname,'type',c.contype,'definition',pg_get_constraintdef(c.oid)) order by r.relname,c.conname)
   from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace where n.nspname='public'),
 'rls', (select jsonb_agg(jsonb_build_object('table',relname,'enabled',relrowsecurity) order by relname)
   from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),
 'policies', (select jsonb_agg(jsonb_build_object('table',tablename,'name',policyname,'command',cmd) order by tablename,policyname) from pg_policies where schemaname in ('public','storage')),
 'buckets', (select jsonb_agg(jsonb_build_object('name',name,'public',public,'limit',file_size_limit,'types',allowed_mime_types)) from storage.buckets)
) as schema_snapshot;
