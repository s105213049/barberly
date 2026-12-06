-- M1.1: shop-side schema. One shop (profiles.role = 'shop') runs MANY barbers.
-- Money columns are whole units of platform_settings.currency (e.g. 300 = NT$300).

-- platform_settings: exactly one row of platform-wide config.
create table if not exists public.platform_settings (
  id                   boolean primary key default true check (id),
  currency             text not null default 'twd',
  currency_minor_units integer not null default 0,   -- display decimals only, not Stripe's exponent
  slot_minutes         integer not null default 30 check (slot_minutes > 0),
  updated_at           timestamptz not null default now()
);
insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

-- barbers: many per shop (shop_id is NOT unique). No bank columns: payout target is on profiles.
create table if not exists public.barbers (
  id         uuid primary key default gen_random_uuid(),
  shop_id    uuid not null references public.profiles(id) on delete cascade,
  name       text not null,
  intro      text,
  address    text,
  created_at timestamptz not null default now()
);
create index if not exists idx_barbers_shop on public.barbers(shop_id);

-- services: the bookable menu for a barber.
create table if not exists public.services (
  id             uuid primary key default gen_random_uuid(),
  barber_id      uuid not null references public.barbers(id) on delete cascade,
  name           text not null,
  category       text not null check (category in ('cut','color','perm','beard')),
  price          integer not null check (price >= 0),
  required_slots integer not null check (required_slots >= 1),
  created_at     timestamptz not null default now()
);

-- bookable_slots: published time windows, no status column (availability is derived later).
create table if not exists public.bookable_slots (
  id         uuid primary key default gen_random_uuid(),
  barber_id  uuid not null references public.barbers(id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- barber_photos: portfolio metadata; files live in the barber-photos Storage bucket.
create table if not exists public.barber_photos (
  id           uuid primary key default gen_random_uuid(),
  barber_id    uuid not null references public.barbers(id) on delete cascade,
  storage_path text not null,
  caption      text,
  is_featured  boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists idx_services_barber       on public.services(barber_id);
create index if not exists idx_bookable_slots_barber on public.bookable_slots(barber_id);
create index if not exists idx_photos_barber         on public.barber_photos(barber_id);
create index if not exists idx_photos_featured       on public.barber_photos(barber_id, is_featured);
