-- ============================================================================
-- 0017 RENTAL (additive)
-- User directory for assigning rental requests. profiles RLS only exposes the
-- caller's own row unless identity.users.read is granted, so rental staff could
-- not pick a colleague. This function returns the minimal (id, name, email) of
-- active users who can process rental requests, to rental readers only.
-- ============================================================================

create or replace function public.rental_assignable_users()
returns table (id uuid, full_name text, email text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform app.assert_permission('rental.requests.read', 'rental.quotations.read', 'rental.orders.read');
  return query
    select p.id, p.full_name, p.email::text
    from public.profiles p
    where p.is_active and p.id = any (app.users_with_permission('rental.requests.write'))
    order by p.full_name;
end $$;

revoke execute on function public.rental_assignable_users() from public, anon;
grant execute on function public.rental_assignable_users() to authenticated, service_role;
