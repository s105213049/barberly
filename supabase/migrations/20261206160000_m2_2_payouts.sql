-- ============================================================
-- M2.2 — commission settlement (admin -> shop payouts)
-- payouts batch table + bookings.payout_id FK + owed_bookings view
-- + admin RPCs build_payout / mark_payout_transferred / cancel_payout + RLS.
-- No money moves here: the admin transfers outside the app and records it.
--
-- Deviations from the course skill (on purpose):
--  * no `drop view if exists` (the view is new; DROP statements trigger a
--    confirmation dialog in Jo's app that never renders).
--  * is_admin() is NOT recreated: it already exists with the same body (M2.1).
--  * the three RPCs revoke EXECUTE from PUBLIC and anon, then grant it to
--    authenticated only (the skill only revoked anon, which leaves PUBLIC).
--  * bookings.payout_id writes inside the RPCs pass guard_booking_update
--    because SECURITY DEFINER runs them as the owner, not 'authenticated'.
-- ============================================================

-- 1) payouts: one batch for ONE shop. shop_id is NOT unique (many payouts per shop).
create table if not exists public.payouts (
  id                    uuid primary key default gen_random_uuid(),
  shop_id               uuid not null references public.profiles(id) on delete cascade,
  shop_name             text,
  status                text not null default 'pending_transfer'
                          check (status in ('pending_transfer','transferred','cancelled')),
  gross                 integer not null default 0,
  platform_pct          numeric(5,4) not null,
  platform_cut          integer not null default 0,
  shop_cut              integer not null default 0,
  bookings_count        integer not null default 0,
  note                  text,
  bank_reference        text,
  created_by            uuid references public.profiles(id),
  created_at            timestamptz not null default now(),
  marked_transferred_at timestamptz,
  transferred_by        uuid references public.profiles(id)
);
create index if not exists idx_payouts_shop   on public.payouts(shop_id);
create index if not exists idx_payouts_status on public.payouts(status);
create index if not exists idx_bookings_payout on public.bookings(payout_id);

-- bookings.payout_id was a bare uuid since M1.2; add its FK now that payouts exists.
do $$
begin
  if not exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'bookings'
      and constraint_name = 'bookings_payout_id_fkey'
  ) then
    alter table public.bookings
      add constraint bookings_payout_id_fkey
      foreign key (payout_id) references public.payouts(id) on delete set null;
  end if;
end $$;

-- 2) The live owed pool: paid bookings not yet in a payout, with the split derived
--    from the rate in force on the paid date. security_invoker so bookings RLS applies.
create or replace view public.owed_bookings
  with (security_invoker = true) as
select b.id as booking_id, b.price, b.paid_at,
       b.customer_id,
       bar.shop_id, bar.id as barber_id, bar.name as barber_name,
       p.display_name as shop_name,
       r.platform_pct,
       round(b.price * r.platform_pct)::int               as platform_cut,
       (b.price - round(b.price * r.platform_pct))::int   as shop_cut
from public.bookings b
join public.services s   on s.id = b.service_id
join public.barbers bar  on bar.id = s.barber_id
join public.profiles p   on p.id = bar.shop_id
cross join lateral (
  select platform_pct from public.commission_rates
  where effective_from <= coalesce(b.paid_at::date, current_date)
  order by effective_from desc limit 1
) r
where b.status = 'paid' and b.payout_id is null;

-- 3) RLS
alter table public.payouts enable row level security;

create policy "bookings_select_admin" on public.bookings
  for select using (public.is_admin());

create policy "payouts_select_admin_or_owner" on public.payouts
  for select using (public.is_admin() or shop_id = (select auth.uid()));
create policy "payouts_insert_admin" on public.payouts
  for insert with check (public.is_admin());
create policy "payouts_update_admin" on public.payouts
  for update using (public.is_admin());

-- 4) Admin RPCs (atomic, SECURITY DEFINER, guarded by is_admin()).
create or replace function public.build_payout(p_booking_ids uuid[], p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_shop_id uuid;
  v_shop_count integer;
  v_shop_name text;
  v_rate numeric(5,4);
  v_gross integer;
  v_count integer;
  v_platform_cut integer;
  v_payout_id uuid;
  v_stamped integer;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  -- lock the selected owed rows so a concurrent build can't grab the same bookings
  perform 1 from public.bookings
  where id = any(p_booking_ids) and status = 'paid' and payout_id is null
  for update;

  -- no min(uuid) aggregate in Postgres: take the single shop via array_agg
  select count(distinct bar.shop_id), (array_agg(distinct bar.shop_id))[1],
         coalesce(sum(b.price), 0), count(*)
    into v_shop_count, v_shop_id, v_gross, v_count
  from public.bookings b
  join public.services s  on s.id = b.service_id
  join public.barbers bar on bar.id = s.barber_id
  where b.id = any(p_booking_ids)
    and b.status = 'paid' and b.payout_id is null;

  if v_count = 0 then
    raise exception 'no owed bookings in selection';
  end if;
  if v_shop_count <> 1 then
    raise exception 'all selected bookings must belong to the SAME shop (got % shops)', v_shop_count;
  end if;

  select display_name into v_shop_name from public.profiles where id = v_shop_id;
  select platform_pct into v_rate
  from public.commission_rates
  where effective_from <= current_date
  order by effective_from desc limit 1;
  if v_rate is null then
    raise exception 'no commission rate in force';
  end if;

  v_platform_cut := round(v_gross * v_rate)::int;

  insert into public.payouts
    (shop_id, shop_name, status, gross, platform_pct, platform_cut, shop_cut, bookings_count, note, created_by)
  values
    (v_shop_id, v_shop_name, 'pending_transfer', v_gross, v_rate,
     v_platform_cut, (v_gross - v_platform_cut), v_count, nullif(trim(p_note), ''), auth.uid())
  returning id into v_payout_id;

  update public.bookings
  set payout_id = v_payout_id
  where id = any(p_booking_ids)
    and status = 'paid' and payout_id is null;
  get diagnostics v_stamped = row_count;
  if v_stamped <> v_count then
    raise exception 'selection changed while building the payout, please retry';
  end if;

  return v_payout_id;
end;
$$;

create or replace function public.mark_payout_transferred(p_payout_id uuid, p_bank_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  update public.payouts
  set status = 'transferred',
      marked_transferred_at = now(),
      transferred_by = auth.uid(),
      bank_reference = coalesce(nullif(trim(p_bank_reference), ''), bank_reference)
  where id = p_payout_id and status = 'pending_transfer';

  if not found then
    raise exception 'payout not found or not pending_transfer (a transferred/cancelled payout is immutable)';
  end if;
end;
$$;

create or replace function public.cancel_payout(p_payout_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  -- flip the payout first so a transferred/cancelled one is rejected before touching bookings
  update public.payouts
  set status = 'cancelled'
  where id = p_payout_id and status = 'pending_transfer';

  if not found then
    raise exception 'payout not found or not pending_transfer (a transferred payout is immutable)';
  end if;

  update public.bookings
  set payout_id = null
  where payout_id = p_payout_id;
end;
$$;

revoke execute on function public.build_payout(uuid[], text)          from public, anon;
revoke execute on function public.mark_payout_transferred(uuid, text) from public, anon;
revoke execute on function public.cancel_payout(uuid)                 from public, anon;
grant  execute on function public.build_payout(uuid[], text)          to authenticated;
grant  execute on function public.mark_payout_transferred(uuid, text) to authenticated;
grant  execute on function public.cancel_payout(uuid)                 to authenticated;
