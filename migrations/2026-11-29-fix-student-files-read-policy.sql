-- Ensure authenticated students can read and delete their own files in student-files.
begin;

drop policy if exists "Student can read their own files" on storage.objects;
create policy "Student can read their own files" on storage.objects
for select to authenticated
using (
  bucket_id = 'student-files'
  and (
    auth.uid()::text = (string_to_array(name, '/'))[2]
    or auth.uid()::text = (string_to_array(name, '/'))[1]
  )
);

drop policy if exists "Student can delete their own files" on storage.objects;
create policy "Student can delete their own files" on storage.objects
for delete to authenticated
using (
  bucket_id = 'student-files'
  and (
    auth.uid()::text = (string_to_array(name, '/'))[2]
    or auth.uid()::text = (string_to_array(name, '/'))[1]
  )
);

grant execute on function public.is_platform_admin() to authenticated;

commit;

