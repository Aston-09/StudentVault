-- Grant execute on public.is_platform_admin() so RLS policies on storage.objects can evaluate it for authenticated users.
begin;

grant execute on function public.is_platform_admin() to authenticated;

commit;

