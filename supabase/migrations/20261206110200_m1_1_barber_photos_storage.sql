-- M1.1: public barber-photos bucket. Anyone can view; only the owning shop writes,
-- and only under '<barber_id>/...' for a barber it owns.
insert into storage.buckets (id, name, public)
values ('barber-photos', 'barber-photos', true)
on conflict (id) do update set public = true;

create policy "barber_photos_read" on storage.objects
  for select using (bucket_id = 'barber-photos');

create policy "barber_photos_write_own" on storage.objects for all to authenticated
  using (
    bucket_id = 'barber-photos'
    and exists (
      select 1 from public.barbers b
      where b.shop_id = auth.uid() and b.id::text = split_part(storage.objects.name, '/', 1)
    )
  )
  with check (
    bucket_id = 'barber-photos'
    and exists (
      select 1 from public.barbers b
      where b.shop_id = auth.uid() and b.id::text = split_part(storage.objects.name, '/', 1)
    )
  );
