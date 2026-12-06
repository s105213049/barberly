-- Role changes are admin-only (or server-side with no auth.uid(), e.g. SQL editor / service role).
-- M1.1 let a signed-in customer upgrade their own row to 'shop' for the old "Become a shop" button.
-- That button was removed in M1.2 (a shop is chosen at sign-up via the Shop tab, which sets the role
-- in handle_new_user), and a stale browser tab still running the old page flipped a customer to
-- shop on 2026-12-06. So no API user may change a role any more.
create or replace function public.guard_profile_role()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Changing role from % to % is not allowed', old.role, new.role
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Restore the customer account that was flipped (it owns no barbers).
update public.profiles set role = 'customer'
where email = 'apingping0712@gmail.com' and role = 'shop'
  and not exists (select 1 from public.barbers b where b.shop_id = profiles.id);
