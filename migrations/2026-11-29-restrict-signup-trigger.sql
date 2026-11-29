-- The auth.users trigger invokes this function; clients do not need direct RPC access.
revoke execute on function public.create_student_profile() from authenticated;
