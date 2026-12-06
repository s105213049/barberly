-- M1.1: RLS for the shop tables, admin read path for profiles, and the role lock.

alter table public.platform_settings enable row level security;
alter table public.barbers           enable row level security;
alter table public.services          enable row level security;
alter table public.bookable_slots    enable row level security;
alter table public.barber_photos     enable row level security;

-- is the current user an admin? SECURITY DEFINER so it can be used inside profiles' own policy.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- platform_settings: world-readable config, admin-only writes.
create policy "platform_settings_read" on public.platform_settings
  for select using (true);
create policy "platform_settings_admin" on public.platform_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- barbers: public read; only a shop account creates barbers, and only for itself.
create policy "shops_select_public" on public.barbers for select using (true);
create policy "shops_insert_own" on public.barbers for insert to authenticated
  with check (
    auth.uid() = shop_id
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'shop')
  );
create policy "shops_update_own" on public.barbers for update to authenticated
  using (auth.uid() = shop_id) with check (auth.uid() = shop_id);
create policy "shops_delete_own" on public.barbers for delete to authenticated
  using (auth.uid() = shop_id);

-- services / slots / photos: public read; writes only under a barber the caller owns.
create policy "services_select_public" on public.services for select using (true);
create policy "services_write_own" on public.services for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = services.barber_id and b.shop_id = auth.uid()))
  with check (exists (select 1 from public.barbers b where b.id = services.barber_id and b.shop_id = auth.uid()));

create policy "slots_select_public" on public.bookable_slots for select using (true);
create policy "slots_write_own" on public.bookable_slots for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = bookable_slots.barber_id and b.shop_id = auth.uid()))
  with check (exists (select 1 from public.barbers b where b.id = bookable_slots.barber_id and b.shop_id = auth.uid()));

create policy "photos_select_public" on public.barber_photos for select using (true);
create policy "photos_write_own" on public.barber_photos for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_photos.barber_id and b.shop_id = auth.uid()))
  with check (exists (select 1 from public.barbers b where b.id = barber_photos.barber_id and b.shop_id = auth.uid()));

-- public browse projection of barbers; security_invoker respects barbers' RLS.
create or replace view public.barbers_public with (security_invoker = on) as
  select id, shop_id, name, intro, address, created_at from public.barbers;

-- bank fields live on profiles: readable by the shop itself (profiles_select_own) or an admin.
create policy "profiles_select_admin" on public.profiles
  for select to authenticated using (public.is_admin());

-- Role lock: through the API a user may only upgrade their own role customer -> shop.
-- Admins can change roles; SQL run without a signed-in user (migrations) is not restricted.
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin()
     and not (auth.uid() = old.id and old.role = 'customer' and new.role = 'shop') then
    raise exception 'Changing role from % to % is not allowed', old.role, new.role
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create or replace trigger guard_profile_role
  before update of role on public.profiles
  for each row execute function public.guard_profile_role();

-- Sign-up may only create customer or shop accounts (never admin from sign-up metadata).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role)
  values (
    new.id,
    new.email,
    case when new.raw_user_meta_data->>'role' = 'shop' then 'shop' else 'customer' end
  );
  return new;
end;
$$;

-- Trigger functions are not meant to be called over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
