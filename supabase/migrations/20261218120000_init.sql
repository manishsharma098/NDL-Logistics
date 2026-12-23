-- NDL Logistics
-- Schema, verification rules, and row level security.
-- Run this entire script in the Supabase SQL editor, then provision the owner.

create extension if not exists pgcrypto;

create type public.user_role as enum ('owner', 'driver');
create type public.account_status as enum ('active', 'inactive');
create type public.vehicle_status as enum ('available', 'on_trip', 'maintenance', 'inactive');
create type public.trip_status as enum ('assigned', 'in_progress', 'pending_review', 'completed', 'cancelled');
create type public.photo_stage as enum ('empty_vehicle', 'loading', 'unloading', 'departure_meter', 'final_meter');
create type public.meter_kind as enum ('start', 'end');
create type public.meter_status as enum ('extracted', 'confirmed', 'needs_review', 'owner_approved', 'rejected');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  timezone text not null default 'Asia/Kolkata'
    check (timezone in ('Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'UTC')),
  suspicious_km numeric(8, 1) not null default 1500 check (suspicious_km between 50 and 10000),
  ocr_confidence_threshold numeric(4, 3) not null default 0.720
    check (ocr_confidence_threshold between 0.500 and 0.990),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  role public.user_role not null,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  phone text,
  email text,
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_format check (phone is null or phone ~ '^[0-9]{8,15}$'),
  constraint profiles_email_format check (
    email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  )
);

create unique index profiles_one_owner_per_company
  on public.profiles (company_id)
  where role = 'owner';

create unique index profiles_driver_phone_key
  on public.profiles (phone)
  where role = 'driver' and phone is not null;

create index profiles_company_idx on public.profiles (company_id);

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  address text not null check (char_length(trim(address)) between 4 and 300),
  licence_number text not null check (char_length(trim(licence_number)) between 4 and 40),
  licence_expiry date not null,
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, licence_number)
);

create index drivers_company_idx on public.drivers (company_id);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  registration_number text not null check (char_length(trim(registration_number)) between 4 and 20),
  vehicle_type text not null check (char_length(trim(vehicle_type)) between 2 and 40),
  make_model text not null check (char_length(trim(make_model)) between 2 and 80),
  capacity text not null check (char_length(trim(capacity)) between 1 and 40),
  assigned_driver_id uuid unique references public.drivers (id) on delete set null,
  status public.vehicle_status not null default 'available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, registration_number)
);

create index vehicles_company_idx on public.vehicles (company_id);

create sequence public.trip_code_seq;

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  trip_code text not null unique,
  driver_id uuid not null references public.drivers (id) on delete restrict,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  loading_location text not null check (char_length(trim(loading_location)) between 3 and 160),
  delivery_location text not null check (char_length(trim(delivery_location)) between 3 and 160),
  expected_departure timestamptz not null,
  expected_arrival timestamptz not null,
  notes text,
  status public.trip_status not null default 'assigned',
  actual_departure timestamptz,
  actual_completion timestamptz,
  start_km numeric(10, 0),
  end_km numeric(10, 0),
  total_km numeric(10, 0) generated always as (
    case
      when start_km is not null and end_km is not null then end_km - start_km
      else null
    end
  ) stored,
  km_flagged boolean not null default false,
  km_flag_reason text,
  cancel_reason text,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_km_order check (end_km is null or start_km is null or end_km >= start_km),
  constraint trips_arrival_after_departure check (expected_arrival > expected_departure),
  constraint trips_notes_len check (notes is null or char_length(notes) <= 1000),
  constraint trips_km_range check (
    (start_km is null or start_km between 0 and 9999999)
    and (end_km is null or end_km between 0 and 9999999)
  )
);

create unique index trips_one_open_vehicle
  on public.trips (vehicle_id)
  where status in ('assigned', 'in_progress', 'pending_review');

create unique index trips_one_open_driver
  on public.trips (driver_id)
  where status in ('assigned', 'in_progress', 'pending_review');

create index trips_company_created_idx on public.trips (company_id, created_at desc);
create index trips_driver_idx on public.trips (driver_id);
create index trips_vehicle_idx on public.trips (vehicle_id);

create table public.goods (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  quantity numeric(12, 3) not null check (quantity > 0 and quantity <= 1000000),
  weight numeric(12, 3) not null check (weight > 0 and weight <= 1000000),
  unit text not null check (unit in ('kg', 'tonne', 'quintal', 'piece', 'box', 'bag', 'litre')),
  driver_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trip_photos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  driver_id uuid not null references public.drivers (id),
  stage public.photo_stage not null,
  storage_path text not null unique,
  mime_type text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 8388608),
  latitude double precision,
  longitude double precision,
  accuracy_m double precision,
  server_received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint trip_photos_lat check (latitude is null or latitude between -90 and 90),
  constraint trip_photos_lng check (longitude is null or longitude between -180 and 180)
);

create index trip_photos_trip_stage_idx on public.trip_photos (trip_id, stage);

create table public.meter_readings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  photo_id uuid not null references public.trip_photos (id),
  kind public.meter_kind not null,
  extracted_value numeric(10, 0),
  proposed_value numeric(10, 0),
  confidence numeric(4, 3) not null check (confidence between 0 and 1),
  raw_text text not null default '',
  status public.meter_status not null,
  latitude double precision,
  longitude double precision,
  superseded_at timestamptz,
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint meter_values_range check (
    (extracted_value is null or extracted_value between 0 and 9999999)
    and (proposed_value is null or proposed_value between 0 and 9999999)
  )
);

create index meter_readings_trip_idx on public.meter_readings (trip_id, kind, created_at desc);

create table public.delivery_proofs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  unloaded_quantity numeric(12, 3) not null check (unloaded_quantity >= 0),
  damaged_quantity numeric(12, 3) not null default 0 check (damaged_quantity >= 0),
  missing_quantity numeric(12, 3) not null default 0 check (missing_quantity >= 0),
  notes text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  recorded_at timestamptz not null default now(),
  constraint delivery_notes_len check (notes is null or char_length(notes) <= 1000)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete cascade,
  driver_id uuid references public.drivers (id) on delete cascade,
  kind text not null check (kind in ('rc', 'insurance', 'fitness', 'invoice', 'challan', 'profile_photo')),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 8388608),
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint documents_one_parent check (num_nonnulls(vehicle_id, trip_id, driver_id) = 1)
);

create or replace function public.documents_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and (
    not public.is_owner()
    or new.company_id is distinct from public.auth_company_id()
    or new.uploaded_by is distinct from auth.uid()
  ) then
    raise exception 'Only the owner can upload documents';
  end if;

  if new.vehicle_id is not null and not exists (
    select 1 from public.vehicles where id = new.vehicle_id and company_id = new.company_id
  ) then
    raise exception 'Document does not match this vehicle';
  end if;

  if new.trip_id is not null and not exists (
    select 1 from public.trips where id = new.trip_id and company_id = new.company_id
  ) then
    raise exception 'Document does not match this trip';
  end if;

  if new.driver_id is not null and not exists (
    select 1 from public.drivers where id = new.driver_id and company_id = new.company_id
  ) then
    raise exception 'Document does not match this driver';
  end if;

  return new;
end;
$$;

create trigger documents_before_insert
before insert on public.documents
for each row execute function public.documents_before_insert();

create index documents_vehicle_idx on public.documents (vehicle_id);
create index documents_trip_idx on public.documents (trip_id);
create index documents_driver_idx on public.documents (driver_id);

create table public.trip_locations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  driver_id uuid not null references public.drivers (id),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision,
  source text not null check (source in ('departure', 'destination', 'ping')),
  client text not null default 'web' check (client in ('web', 'android')),
  server_received_at timestamptz not null default now()
);

create index trip_locations_trip_idx on public.trip_locations (trip_id, server_received_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  action text not null,
  entity text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_company_idx on public.audit_logs (company_id, created_at desc);

create table public.rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null,
  hit_count integer not null
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger companies_updated before update on public.companies
for each row execute function public.set_updated_at();
create trigger profiles_updated before update on public.profiles
for each row execute function public.set_updated_at();
create trigger drivers_updated before update on public.drivers
for each row execute function public.set_updated_at();
create trigger vehicles_updated before update on public.vehicles
for each row execute function public.set_updated_at();
create trigger trips_updated before update on public.trips
for each row execute function public.set_updated_at();
create trigger goods_updated before update on public.goods
for each row execute function public.set_updated_at();

create or replace function public.auth_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and status = 'active'
  )
$$;

create or replace function public.auth_driver_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select d.id
  from public.drivers d
  join public.profiles p on p.id = d.profile_id
  where d.profile_id = auth.uid()
    and p.role = 'driver'
    and p.status = 'active'
$$;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_key is null or length(p_key) < 3 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.rate_limit_buckets as bucket (bucket_key, window_start, hit_count)
  values (p_key, now(), 1)
  on conflict (bucket_key) do update
    set
      hit_count = case
        when bucket.window_start < now() - make_interval(secs => p_window_seconds) then 1
        else bucket.hit_count + 1
      end,
      window_start = case
        when bucket.window_start < now() - make_interval(secs => p_window_seconds) then now()
        else bucket.window_start
      end
  returning hit_count into v_count;

  return v_count <= p_limit;
end;
$$;

create or replace function public.assert_assignment(
  p_company_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid,
  p_trip_id uuid
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_driver_company uuid;
  v_driver_status public.account_status;
  v_vehicle_company uuid;
  v_vehicle_status public.vehicle_status;
begin
  select d.company_id, p.status
    into v_driver_company, v_driver_status
  from public.drivers d
  join public.profiles p on p.id = d.profile_id
  where d.id = p_driver_id;

  if v_driver_company is null or v_driver_company <> p_company_id then
    raise exception 'Choose a driver from your company';
  end if;
  if v_driver_status <> 'active' then
    raise exception 'This driver is inactive';
  end if;

  select company_id, status
    into v_vehicle_company, v_vehicle_status
  from public.vehicles
  where id = p_vehicle_id;

  if v_vehicle_company is null or v_vehicle_company <> p_company_id then
    raise exception 'Choose a vehicle from your company';
  end if;
  if v_vehicle_status <> 'available' then
    raise exception 'This vehicle is not available';
  end if;

  if exists (
    select 1 from public.trips
    where driver_id = p_driver_id
      and status in ('assigned', 'in_progress', 'pending_review')
      and id is distinct from p_trip_id
  ) then
    raise exception 'This driver already has an open trip';
  end if;

  if exists (
    select 1 from public.trips
    where vehicle_id = p_vehicle_id
      and status in ('assigned', 'in_progress', 'pending_review')
      and id is distinct from p_trip_id
  ) then
    raise exception 'This vehicle already has an open trip';
  end if;
end;
$$;

create or replace function public.verified_reading(p_trip_id uuid, p_kind public.meter_kind)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select proposed_value
  from public.meter_readings
  where trip_id = p_trip_id
    and kind = p_kind
    and superseded_at is null
    and status in ('confirmed', 'owner_approved')
  order by created_at desc
  limit 1
$$;

create or replace function public.assert_can_start(p_trip_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_company uuid;
  v_threshold numeric;
  v_value numeric;
  v_confidence numeric;
  v_status public.meter_status;
begin
  select company_id into v_company from public.trips where id = p_trip_id;
  select ocr_confidence_threshold into v_threshold from public.companies where id = v_company;

  if not exists (
    select 1 from public.trip_photos where trip_id = p_trip_id and stage = 'empty_vehicle'
  ) then
    raise exception 'Take a photo of the empty vehicle before starting';
  end if;

  if not exists (
    select 1 from public.trip_photos where trip_id = p_trip_id and stage = 'loading'
  ) then
    raise exception 'Take a photo of the goods being loaded before starting';
  end if;

  if not exists (
    select 1 from public.goods
    where trip_id = p_trip_id and driver_confirmed_at is not null
  ) then
    raise exception 'Confirm the goods details before starting';
  end if;

  select proposed_value, confidence, status
    into v_value, v_confidence, v_status
  from public.meter_readings
  where trip_id = p_trip_id
    and kind = 'start'
    and superseded_at is null
    and status in ('confirmed', 'owner_approved')
  order by created_at desc
  limit 1;

  if v_value is null then
    raise exception 'Verify the starting KM before starting the trip';
  end if;

  if v_status = 'confirmed' and v_confidence < v_threshold then
    raise exception 'The starting KM needs owner review before the trip can start';
  end if;
end;
$$;

create or replace function public.assert_can_finish(p_trip_id uuid, p_end_km numeric)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start numeric;
begin
  if p_end_km is null then
    raise exception 'Verify the final KM before finishing';
  end if;

  select start_km into v_start from public.trips where id = p_trip_id;
  if v_start is null then
    raise exception 'Starting KM is missing';
  end if;
  if p_end_km < v_start then
    raise exception 'Final KM cannot be lower than the starting KM';
  end if;

  if not exists (
    select 1 from public.trip_photos where trip_id = p_trip_id and stage = 'unloading'
  ) then
    raise exception 'Take unloading photos before finishing';
  end if;

  if not exists (
    select 1 from public.trip_photos where trip_id = p_trip_id and stage = 'final_meter'
  ) then
    raise exception 'Take a photo of the final KM meter before finishing';
  end if;

  if not exists (select 1 from public.delivery_proofs where trip_id = p_trip_id) then
    raise exception 'Enter the delivery details before finishing';
  end if;

  if not exists (
    select 1 from public.meter_readings
    where trip_id = p_trip_id
      and kind = 'end'
      and superseded_at is null
      and status in ('confirmed', 'owner_approved')
      and proposed_value = p_end_km
  ) then
    raise exception 'Final KM must match a verified meter reading';
  end if;
end;
$$;

create or replace function public.profiles_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    raise exception 'Accounts are created by the fleet administrator';
  end if;
  return new;
end;
$$;

create trigger profiles_before_insert
before insert on public.profiles
for each row execute function public.profiles_before_insert();

create or replace function public.profiles_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Account cannot be moved';
  end if;

  if new.role is distinct from old.role or new.company_id is distinct from old.company_id then
    if auth.uid() is not null then
      raise exception 'Account role cannot be changed';
    end if;
  end if;

  if auth.uid() is not null and not public.is_owner() then
    raise exception 'Only the owner can update accounts';
  end if;

  if auth.uid() is not null and new.id = auth.uid() and new.status <> 'active' then
    raise exception 'You cannot deactivate your own account';
  end if;

  if new.status = 'inactive' and old.status = 'active' and new.role = 'driver' then
    if exists (
      select 1
      from public.drivers d
      join public.trips t on t.driver_id = d.id
      where d.profile_id = new.id
        and t.status in ('assigned', 'in_progress', 'pending_review')
    ) then
      raise exception 'This driver has an open trip';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_before_update
before update on public.profiles
for each row execute function public.profiles_before_update();

create or replace function public.drivers_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company uuid;
  v_role public.user_role;
begin
  select company_id, role into v_company, v_role
  from public.profiles
  where id = new.profile_id;

  if v_role is distinct from 'driver' or v_company is distinct from new.company_id then
    raise exception 'Driver account does not match this company';
  end if;

  new.licence_number = upper(trim(new.licence_number));
  new.address = trim(new.address);
  return new;
end;
$$;

create trigger drivers_before_write
before insert or update on public.drivers
for each row execute function public.drivers_before_write();

create or replace function public.vehicles_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.registration_number = upper(trim(new.registration_number));

  if tg_op = 'UPDATE' then
    if new.company_id is distinct from old.company_id then
      raise exception 'Vehicle company cannot change';
    end if;

    if old.status = 'on_trip' and (
      new.registration_number is distinct from old.registration_number
      or new.assigned_driver_id is distinct from old.assigned_driver_id
      or new.status in ('maintenance', 'inactive')
    ) then
      raise exception 'This vehicle is on a trip';
    end if;

    if new.status = 'on_trip' and old.status is distinct from 'on_trip' then
      if not exists (
        select 1 from public.trips
        where vehicle_id = new.id and status = 'in_progress'
      ) then
        raise exception 'A vehicle is on a trip only while its trip is in progress';
      end if;
    end if;

    if new.status in ('maintenance', 'inactive') and exists (
      select 1 from public.trips
      where vehicle_id = new.id
        and status in ('assigned', 'in_progress', 'pending_review')
    ) then
      raise exception 'This vehicle has an open trip';
    end if;
  end if;

  return new;
end;
$$;

create trigger vehicles_before_write
before insert or update on public.vehicles
for each row execute function public.vehicles_before_write();

create or replace function public.trips_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only the owner can create a trip';
  end if;
  if new.company_id is distinct from public.auth_company_id() or new.created_by is distinct from auth.uid() then
    raise exception 'Trip does not belong to your company';
  end if;
  if new.status <> 'assigned' or new.start_km is not null or new.end_km is not null then
    raise exception 'Trips are created as assigned, without KM readings';
  end if;

  perform public.assert_assignment(new.company_id, new.driver_id, new.vehicle_id, new.id);
  new.trip_code = 'NDL-' || lpad(nextval('public.trip_code_seq')::text, 5, '0');
  new.notes = nullif(trim(coalesce(new.notes, '')), '');
  return new;
end;
$$;

create trigger trips_before_insert
before insert on public.trips
for each row execute function public.trips_before_insert();

create or replace function public.trips_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transition text := current_setting('ndl.trip_transition', true);
  v_limit numeric;
  v_distance numeric;
begin
  if new.id is distinct from old.id
     or new.company_id is distinct from old.company_id
     or new.trip_code is distinct from old.trip_code
     or new.created_by is distinct from old.created_by then
    raise exception 'Protected trip fields cannot change';
  end if;

  if new.status = old.status then
    if new.start_km is distinct from old.start_km
       or new.end_km is distinct from old.end_km
       or new.actual_departure is distinct from old.actual_departure
       or new.actual_completion is distinct from old.actual_completion
       or new.km_flagged is distinct from old.km_flagged
       or new.status <> 'assigned' and (
         new.driver_id is distinct from old.driver_id
         or new.vehicle_id is distinct from old.vehicle_id
         or new.loading_location is distinct from old.loading_location
         or new.delivery_location is distinct from old.delivery_location
         or new.expected_departure is distinct from old.expected_departure
         or new.expected_arrival is distinct from old.expected_arrival
       ) then
      raise exception 'This trip can no longer be edited';
    end if;

    if old.status = 'completed' or old.status = 'cancelled' then
      raise exception 'This trip is closed';
    end if;

    if old.status = 'assigned' and (
      new.driver_id is distinct from old.driver_id
      or new.vehicle_id is distinct from old.vehicle_id
    ) then
      if exists (select 1 from public.trip_photos where trip_id = old.id)
         or exists (select 1 from public.meter_readings where trip_id = old.id) then
        raise exception 'Driver and vehicle lock after trip photos are added';
      end if;
      perform public.assert_assignment(new.company_id, new.driver_id, new.vehicle_id, new.id);
    end if;

    return new;
  end if;

  if old.status in ('in_progress', 'pending_review', 'completed')
     and new.start_km is distinct from old.start_km then
    raise exception 'Starting KM is locked';
  end if;

  if old.status = 'assigned' and new.status = 'in_progress' and v_transition = 'start' then
    perform public.assert_can_start(new.id);
    if new.start_km is distinct from public.verified_reading(new.id, 'start') then
      raise exception 'Starting KM does not match the verified reading';
    end if;
    new.actual_departure = now();
    return new;
  end if;

  if old.status = 'in_progress' and new.status in ('completed', 'pending_review') and v_transition = 'finish' then
    perform public.assert_can_finish(new.id, new.end_km);
    select suspicious_km into v_limit from public.companies where id = new.company_id;
    v_distance = new.end_km - new.start_km;
    if v_distance > v_limit then
      if new.status <> 'pending_review' then
        raise exception 'This distance needs owner review';
      end if;
      new.km_flagged = true;
      new.km_flag_reason = 'Distance is larger than the review limit';
    else
      if new.status <> 'completed' then
        raise exception 'This distance can be completed directly';
      end if;
      new.km_flagged = false;
      new.km_flag_reason = null;
      new.actual_completion = now();
    end if;
    return new;
  end if;

  if old.status = 'pending_review' and new.status = 'completed' and v_transition = 'approve' then
    if not public.is_owner() then
      raise exception 'Only the owner can approve a flagged trip';
    end if;
    perform public.assert_can_finish(new.id, new.end_km);
    new.km_flagged = false;
    new.km_flag_reason = null;
    new.actual_completion = now();
    return new;
  end if;

  if old.status = 'pending_review' and new.status = 'in_progress' and v_transition = 'reject' then
    if not public.is_owner() then
      raise exception 'Only the owner can send a trip back to the driver';
    end if;
    new.end_km = null;
    new.km_flagged = false;
    new.km_flag_reason = null;
    new.actual_completion = null;
    return new;
  end if;

  if old.status in ('assigned', 'in_progress', 'pending_review')
     and new.status = 'cancelled'
     and v_transition = 'cancel' then
    if not public.is_owner() then
      raise exception 'Only the owner can cancel a trip';
    end if;
    return new;
  end if;

  raise exception 'This trip status change is not allowed';
end;
$$;

create trigger trips_before_update
before update on public.trips
for each row execute function public.trips_before_update();

create or replace function public.trips_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'in_progress' and old.status in ('assigned', 'pending_review') then
    update public.vehicles
    set status = 'on_trip'
    where id = new.vehicle_id;
  elsif new.status in ('completed', 'cancelled')
        and old.status in ('assigned', 'in_progress', 'pending_review') then
    update public.vehicles
    set status = 'available'
    where id = new.vehicle_id and status = 'on_trip';
  end if;
  return new;
end;
$$;

create trigger trips_after_update
after update on public.trips
for each row execute function public.trips_after_update();

create or replace function public.goods_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company uuid;
begin
  select company_id into v_company from public.trips where id = new.trip_id;
  if v_company is null or v_company is distinct from new.company_id then
    raise exception 'Goods do not match this trip';
  end if;
  if auth.uid() is not null and not public.is_owner() then
    raise exception 'Only the owner can add goods';
  end if;
  return new;
end;
$$;

create trigger goods_before_insert
before insert on public.goods
for each row execute function public.goods_before_insert();

create or replace function public.goods_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status public.trip_status;
begin
  if new.trip_id is distinct from old.trip_id or new.company_id is distinct from old.company_id then
    raise exception 'Goods cannot be moved to another trip';
  end if;

  select status into v_status from public.trips where id = new.trip_id;
  if v_status in ('completed', 'cancelled') then
    raise exception 'Goods are locked';
  end if;

  if auth.uid() is not null and not public.is_owner() then
    if new.name is distinct from old.name
       or new.quantity is distinct from old.quantity
       or new.weight is distinct from old.weight
       or new.unit is distinct from old.unit then
      raise exception 'Drivers cannot edit goods details';
    end if;
  end if;

  return new;
end;
$$;

create trigger goods_before_update
before update on public.goods
for each row execute function public.goods_before_update();

create or replace function public.trip_photos_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
begin
  select * into v_trip from public.trips where id = new.trip_id;
  if not found or v_trip.company_id is distinct from new.company_id or v_trip.driver_id is distinct from new.driver_id then
    raise exception 'Photo does not match this trip';
  end if;

  if public.auth_driver_id() is null or public.auth_driver_id() is distinct from new.driver_id then
    raise exception 'Only the assigned driver can add inspection photos';
  end if;

  if new.stage in ('empty_vehicle', 'loading', 'departure_meter') and v_trip.status <> 'assigned' then
    raise exception 'This photo is no longer accepted';
  end if;
  if new.stage in ('unloading', 'final_meter') and v_trip.status <> 'in_progress' then
    raise exception 'This photo is no longer accepted';
  end if;
  if new.stage in ('departure_meter', 'final_meter')
     and (new.latitude is null or new.longitude is null) then
    raise exception 'Location is required for the KM meter photo';
  end if;

  if (
    select count(*) from public.trip_photos
    where trip_id = new.trip_id and stage = new.stage
  ) >= 8 then
    raise exception 'Photo limit reached for this step';
  end if;

  return new;
end;
$$;

create trigger trip_photos_before_insert
before insert on public.trip_photos
for each row execute function public.trip_photos_before_insert();

create or replace function public.meter_readings_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_threshold numeric;
begin
  select * into v_trip from public.trips where id = new.trip_id;
  if not found or v_trip.company_id is distinct from new.company_id then
    raise exception 'Reading does not match this trip';
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is null then
      if new.status not in ('extracted', 'needs_review') then
        raise exception 'Invalid reading status';
      end if;
    elsif public.is_owner() then
      if new.status <> 'owner_approved' or new.proposed_value is null then
        raise exception 'Owner readings must be approved with a KM value';
      end if;
    else
      raise exception 'Meter readings cannot be inserted directly';
    end if;

    if new.kind = 'start' and v_trip.status <> 'assigned' then
      raise exception 'Starting KM is locked';
    end if;
    if new.kind = 'end' and v_trip.status <> 'in_progress'
       and not (v_trip.status = 'pending_review' and public.is_owner()) then
      raise exception 'Final KM is not open';
    end if;

    update public.meter_readings
    set status = 'rejected', superseded_at = now()
    where trip_id = new.trip_id
      and kind = new.kind
      and superseded_at is null;

    return new;
  end if;

  if old.superseded_at is not null then
    raise exception 'This reading is no longer active';
  end if;

  if new.trip_id is distinct from old.trip_id
     or new.kind is distinct from old.kind
     or new.photo_id is distinct from old.photo_id
     or new.extracted_value is distinct from old.extracted_value
     or new.confidence is distinct from old.confidence
     or new.raw_text is distinct from old.raw_text
     or new.company_id is distinct from old.company_id then
    raise exception 'Reading evidence cannot be edited';
  end if;

  if new.status = 'rejected' and new.superseded_at is not null then
    return new;
  end if;

  if v_trip.status in ('completed', 'cancelled') then
    raise exception 'Trip readings are locked';
  end if;
  if old.kind = 'start' and v_trip.status <> 'assigned' then
    raise exception 'Starting KM is locked';
  end if;

  if new.status = 'confirmed' then
    if new.extracted_value is null or new.proposed_value is distinct from new.extracted_value then
      raise exception 'Only the detected reading can be confirmed';
    end if;
    select ocr_confidence_threshold into v_threshold
    from public.companies where id = new.company_id;
    if new.confidence < v_threshold then
      raise exception 'This reading needs owner review';
    end if;
  elsif new.status = 'owner_approved' then
    if not public.is_owner() then
      raise exception 'Only the owner can approve a reading';
    end if;
    if new.proposed_value is null then
      raise exception 'Enter the KM reading';
    end if;
  elsif new.status = 'needs_review' then
    null;
  else
    raise exception 'Invalid reading status';
  end if;

  return new;
end;
$$;

create trigger meter_readings_guard
before insert or update on public.meter_readings
for each row execute function public.meter_readings_guard();

create or replace function public.notifications_before_update()
returns trigger
language plpgsql
as $$
begin
  if new.company_id is distinct from old.company_id
     or new.recipient_id is distinct from old.recipient_id
     or new.trip_id is distinct from old.trip_id
     or new.title is distinct from old.title
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at then
    raise exception 'Notifications cannot be edited';
  end if;
  return new;
end;
$$;

create trigger notifications_before_update
before update on public.notifications
for each row execute function public.notifications_before_update();

create or replace function public.companies_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Company cannot be changed';
  end if;
  if auth.uid() is not null and not public.is_owner() then
    raise exception 'Only the owner can update company settings';
  end if;
  return new;
end;
$$;

create trigger companies_before_update
before update on public.companies
for each row execute function public.companies_before_update();

create or replace function public.notify_owners(
  p_company_id uuid,
  p_trip_id uuid,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (company_id, recipient_id, trip_id, title, body)
  select p_company_id, id, p_trip_id, p_title, p_body
  from public.profiles
  where company_id = p_company_id and role = 'owner' and status = 'active';
end;
$$;

create or replace function public.start_trip(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_driver uuid := public.auth_driver_id();
  v_start numeric;
begin
  if v_driver is null then
    raise exception 'Only an active driver can start a trip';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Allow location access to start the trip';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and driver_id = v_driver
  for update;

  if not found then
    raise exception 'Trip not found';
  end if;

  v_start := public.verified_reading(p_trip_id, 'start');
  perform set_config('ndl.trip_transition', 'start', true);

  update public.trips
  set status = 'in_progress', start_km = v_start
  where id = p_trip_id;

  insert into public.trip_locations (
    trip_id, company_id, driver_id, latitude, longitude, source, client
  ) values (
    p_trip_id, v_trip.company_id, v_driver, p_lat, p_lng, 'departure', 'web'
  );

  perform public.notify_owners(
    v_trip.company_id,
    p_trip_id,
    'Trip started',
    v_trip.trip_code || ' is now in progress'
  );

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_trip.company_id,
    auth.uid(),
    'trip.start',
    'trips',
    p_trip_id,
    jsonb_build_object('start_km', v_start, 'latitude', p_lat, 'longitude', p_lng)
  );
end;
$$;

create or replace function public.complete_trip(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_driver uuid := public.auth_driver_id();
  v_end numeric;
  v_limit numeric;
  v_status public.trip_status;
begin
  if v_driver is null then
    raise exception 'Only an active driver can finish a trip';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Allow location access to finish the trip';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and driver_id = v_driver
  for update;

  if not found then
    raise exception 'Trip not found';
  end if;

  v_end := public.verified_reading(p_trip_id, 'end');
  select suspicious_km into v_limit from public.companies where id = v_trip.company_id;
  if v_end is null or v_trip.start_km is null then
    raise exception 'Both KM readings are required';
  end if;

  v_status := case
    when v_end - v_trip.start_km > v_limit then 'pending_review'::public.trip_status
    else 'completed'::public.trip_status
  end;

  perform set_config('ndl.trip_transition', 'finish', true);
  update public.trips
  set status = v_status, end_km = v_end
  where id = p_trip_id;

  insert into public.trip_locations (
    trip_id, company_id, driver_id, latitude, longitude, source, client
  ) values (
    p_trip_id, v_trip.company_id, v_driver, p_lat, p_lng, 'destination', 'web'
  );

  perform public.notify_owners(
    v_trip.company_id,
    p_trip_id,
    case when v_status = 'pending_review' then 'Trip needs review' else 'Trip completed' end,
    v_trip.trip_code || case
      when v_status = 'pending_review' then ' has an unusually large distance'
      else ' is complete'
    end
  );

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_trip.company_id,
    auth.uid(),
    'trip.finish',
    'trips',
    p_trip_id,
    jsonb_build_object('end_km', v_end, 'status', v_status)
  );
end;
$$;

create or replace function public.approve_trip(p_trip_id uuid, p_end_km numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_photo uuid;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can approve a trip';
  end if;
  if p_end_km is null or p_end_km < 0 or p_end_km > 9999999 then
    raise exception 'Enter the final KM';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and company_id = public.auth_company_id()
  for update;

  if not found or v_trip.status <> 'pending_review' then
    raise exception 'This trip is not waiting for review';
  end if;

  if p_end_km is distinct from public.verified_reading(p_trip_id, 'end') then
    select id into v_photo
    from public.trip_photos
    where trip_id = p_trip_id and stage = 'final_meter'
    order by server_received_at desc
    limit 1;

    if v_photo is null then
      raise exception 'A final meter photo is required';
    end if;

    insert into public.meter_readings (
      trip_id, company_id, photo_id, kind, extracted_value, proposed_value,
      confidence, raw_text, status, confirmed_by, confirmed_at
    ) values (
      p_trip_id, v_trip.company_id, v_photo, 'end', null, p_end_km,
      0, 'Owner correction', 'owner_approved', auth.uid(), now()
    );
  end if;

  perform set_config('ndl.trip_transition', 'approve', true);
  update public.trips
  set status = 'completed', end_km = p_end_km
  where id = p_trip_id;

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_trip.company_id, auth.uid(), 'trip.approve', 'trips', p_trip_id,
    jsonb_build_object('end_km', p_end_km)
  );
end;
$$;

create or replace function public.return_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company uuid;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can send a trip back';
  end if;

  select company_id into v_company
  from public.trips
  where id = p_trip_id and company_id = public.auth_company_id() and status = 'pending_review';

  if v_company is null then
    raise exception 'This trip is not waiting for review';
  end if;

  perform set_config('ndl.trip_transition', 'reject', true);
  update public.trips set status = 'in_progress' where id = p_trip_id;

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id)
  values (v_company, auth.uid(), 'trip.return', 'trips', p_trip_id);
end;
$$;

create or replace function public.cancel_trip(p_trip_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  if not public.is_owner() then
    raise exception 'Only the owner can cancel a trip';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'Enter a short reason for cancelling';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and company_id = public.auth_company_id()
  for update;

  if not found then
    raise exception 'Trip not found';
  end if;

  perform set_config('ndl.trip_transition', 'cancel', true);
  update public.trips
  set status = 'cancelled', cancel_reason = v_reason
  where id = p_trip_id;

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_trip.company_id, auth.uid(), 'trip.cancel', 'trips', p_trip_id,
    jsonb_build_object('reason', v_reason)
  );
end;
$$;

create or replace function public.confirm_goods(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver uuid := public.auth_driver_id();
begin
  if v_driver is null then
    raise exception 'Only the assigned driver can confirm goods';
  end if;

  update public.goods g
  set driver_confirmed_at = coalesce(g.driver_confirmed_at, now())
  from public.trips t
  where g.trip_id = p_trip_id
    and t.id = g.trip_id
    and t.driver_id = v_driver
    and t.status = 'assigned';

  if not found then
    raise exception 'Goods cannot be confirmed on this trip';
  end if;
end;
$$;

create or replace function public.save_delivery(
  p_trip_id uuid,
  p_unloaded numeric,
  p_damaged numeric,
  p_missing numeric,
  p_notes text,
  p_lat double precision,
  p_lng double precision
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_driver uuid := public.auth_driver_id();
begin
  if v_driver is null then
    raise exception 'Only the assigned driver can record delivery';
  end if;
  if p_lat is null or p_lng is null then
    raise exception 'Allow location access to record the delivery';
  end if;
  if p_unloaded < 0 or p_damaged < 0 or p_missing < 0 then
    raise exception 'Quantities cannot be negative';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and driver_id = v_driver and status = 'in_progress';

  if not found then
    raise exception 'Delivery can be recorded while the trip is in progress';
  end if;

  insert into public.delivery_proofs (
    trip_id, company_id, unloaded_quantity, damaged_quantity, missing_quantity,
    notes, latitude, longitude
  ) values (
    p_trip_id, v_trip.company_id, p_unloaded, p_damaged, p_missing,
    nullif(left(trim(coalesce(p_notes, '')), 1000), ''), p_lat, p_lng
  )
  on conflict (trip_id) do update
    set unloaded_quantity = excluded.unloaded_quantity,
        damaged_quantity = excluded.damaged_quantity,
        missing_quantity = excluded.missing_quantity,
        notes = excluded.notes,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        recorded_at = now();
end;
$$;

create or replace function public.confirm_meter(p_reading_id uuid, p_value numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reading public.meter_readings;
  v_trip public.trips;
  v_threshold numeric;
  v_driver uuid := public.auth_driver_id();
  v_status public.meter_status;
begin
  if v_driver is null then
    raise exception 'Only the assigned driver can confirm a reading';
  end if;
  if p_value is null or p_value < 0 or p_value > 9999999 then
    raise exception 'Enter the KM shown on the meter';
  end if;

  select * into v_reading
  from public.meter_readings
  where id = p_reading_id and superseded_at is null
  for update;

  if not found or not (
    v_reading.status = 'extracted'
    or (v_reading.status = 'needs_review' and v_reading.proposed_value is null)
  ) then
    raise exception 'This reading is not waiting for confirmation';
  end if;

  select * into v_trip from public.trips where id = v_reading.trip_id and driver_id = v_driver;
  if not found then
    raise exception 'Trip not found';
  end if;
  if v_reading.kind = 'start' and v_trip.status <> 'assigned' then
    raise exception 'Starting KM is locked';
  end if;
  if v_reading.kind = 'end' and v_trip.status <> 'in_progress' then
    raise exception 'Final KM is not open';
  end if;

  select ocr_confidence_threshold into v_threshold
  from public.companies where id = v_trip.company_id;

  if v_reading.extracted_value is not null
     and v_reading.extracted_value = p_value
     and v_reading.confidence >= v_threshold then
    v_status := 'confirmed';
  else
    v_status := 'needs_review';
  end if;

  update public.meter_readings
  set proposed_value = p_value,
      status = v_status,
      confirmed_by = auth.uid(),
      confirmed_at = now()
  where id = p_reading_id;

  if v_status = 'needs_review' then
    perform public.notify_owners(
      v_trip.company_id,
      v_trip.id,
      'KM reading needs review',
      v_trip.trip_code || ' has a meter reading waiting for approval'
    );
  end if;
end;
$$;

create or replace function public.approve_meter(p_reading_id uuid, p_value numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reading public.meter_readings;
  v_trip public.trips;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can approve a reading';
  end if;
  if p_value is null or p_value < 0 or p_value > 9999999 then
    raise exception 'Enter the KM reading';
  end if;

  select * into v_reading
  from public.meter_readings
  where id = p_reading_id
    and company_id = public.auth_company_id()
    and superseded_at is null
    and status = 'needs_review'
  for update;

  if not found then
    raise exception 'This reading is not waiting for review';
  end if;

  select * into v_trip from public.trips where id = v_reading.trip_id;
  if v_reading.kind = 'start' and v_trip.status <> 'assigned' then
    raise exception 'Starting KM is locked';
  end if;
  if v_reading.kind = 'end' and v_trip.status not in ('in_progress', 'pending_review') then
    raise exception 'Final KM is not open';
  end if;

  update public.meter_readings
  set proposed_value = p_value,
      status = 'owner_approved',
      confirmed_by = auth.uid(),
      confirmed_at = now()
  where id = p_reading_id;

  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_reading.company_id, auth.uid(), 'meter.approve', 'meter_readings', p_reading_id,
    jsonb_build_object('value', p_value, 'kind', v_reading.kind, 'trip_id', v_reading.trip_id)
  );
end;
$$;

create or replace function public.record_location(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy double precision
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_driver uuid := public.auth_driver_id();
begin
  if v_driver is null then
    raise exception 'Only the assigned driver can share location';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Location is invalid';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and driver_id = v_driver and status = 'in_progress';

  if not found then
    raise exception 'Location is recorded only during an active trip';
  end if;

  if exists (
    select 1 from public.trip_locations
    where trip_id = p_trip_id
      and source = 'ping'
      and server_received_at > now() - interval '20 seconds'
  ) then
    return;
  end if;

  insert into public.trip_locations (
    trip_id, company_id, driver_id, latitude, longitude, accuracy_m, source, client
  ) values (
    p_trip_id, v_trip.company_id, v_driver, p_lat, p_lng, p_accuracy, 'ping', 'web'
  );
end;
$$;

create or replace function public.assign_vehicle_driver(
  p_vehicle_id uuid,
  p_driver_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vehicle public.vehicles;
  v_driver_company uuid;
  v_driver_status public.account_status;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can assign vehicles';
  end if;

  select * into v_vehicle
  from public.vehicles
  where id = p_vehicle_id and company_id = public.auth_company_id();

  if not found then
    raise exception 'Vehicle not found';
  end if;
  if v_vehicle.status = 'on_trip' then
    raise exception 'This vehicle is on a trip';
  end if;

  if p_driver_id is null then
    update public.vehicles set assigned_driver_id = null where id = p_vehicle_id;
    return;
  end if;

  select d.company_id, p.status
    into v_driver_company, v_driver_status
  from public.drivers d
  join public.profiles p on p.id = d.profile_id
  where d.id = p_driver_id;

  if v_driver_company is null or v_driver_company is distinct from public.auth_company_id() then
    raise exception 'Driver not found';
  end if;
  if v_driver_status <> 'active' then
    raise exception 'This driver is inactive';
  end if;

  update public.vehicles
  set assigned_driver_id = null
  where assigned_driver_id = p_driver_id
    and id <> p_vehicle_id
    and company_id = public.auth_company_id();

  update public.vehicles
  set assigned_driver_id = p_driver_id
  where id = p_vehicle_id;
end;
$$;

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;
alter table public.trips enable row level security;
alter table public.goods enable row level security;
alter table public.trip_photos enable row level security;
alter table public.meter_readings enable row level security;
alter table public.delivery_proofs enable row level security;
alter table public.documents enable row level security;
alter table public.trip_locations enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limit_buckets enable row level security;

create policy companies_select on public.companies
for select to authenticated
using (id = public.auth_company_id());

create policy companies_update on public.companies
for update to authenticated
using (public.is_owner() and id = public.auth_company_id())
with check (public.is_owner() and id = public.auth_company_id());

create policy profiles_select on public.profiles
for select to authenticated
using (id = auth.uid() or (public.is_owner() and company_id = public.auth_company_id()));

create policy profiles_update on public.profiles
for update to authenticated
using (public.is_owner() and company_id = public.auth_company_id())
with check (public.is_owner() and company_id = public.auth_company_id());

create policy drivers_select on public.drivers
for select to authenticated
using (
  profile_id = auth.uid()
  or (public.is_owner() and company_id = public.auth_company_id())
);

create policy drivers_update on public.drivers
for update to authenticated
using (public.is_owner() and company_id = public.auth_company_id())
with check (public.is_owner() and company_id = public.auth_company_id());

create policy vehicles_select on public.vehicles
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or assigned_driver_id = public.auth_driver_id()
  or exists (
    select 1 from public.trips t
    where t.vehicle_id = vehicles.id and t.driver_id = public.auth_driver_id()
  )
);

create policy vehicles_insert on public.vehicles
for insert to authenticated
with check (public.is_owner() and company_id = public.auth_company_id());

create policy vehicles_update on public.vehicles
for update to authenticated
using (public.is_owner() and company_id = public.auth_company_id())
with check (public.is_owner() and company_id = public.auth_company_id());

create policy trips_select on public.trips
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or driver_id = public.auth_driver_id()
);

create policy trips_insert on public.trips
for insert to authenticated
with check (
  public.is_owner()
  and company_id = public.auth_company_id()
  and created_by = auth.uid()
);

create policy trips_update on public.trips
for update to authenticated
using (public.is_owner() and company_id = public.auth_company_id())
with check (public.is_owner() and company_id = public.auth_company_id());

create policy goods_select on public.goods
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or exists (
    select 1 from public.trips t
    where t.id = goods.trip_id and t.driver_id = public.auth_driver_id()
  )
);

create policy goods_insert on public.goods
for insert to authenticated
with check (public.is_owner() and company_id = public.auth_company_id());

create policy goods_update on public.goods
for update to authenticated
using (public.is_owner() and company_id = public.auth_company_id())
with check (public.is_owner() and company_id = public.auth_company_id());

create policy trip_photos_select on public.trip_photos
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or driver_id = public.auth_driver_id()
);

create policy trip_photos_insert on public.trip_photos
for insert to authenticated
with check (
  company_id = public.auth_company_id()
  and driver_id = public.auth_driver_id()
);

create policy meter_select on public.meter_readings
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or exists (
    select 1 from public.trips t
    where t.id = meter_readings.trip_id and t.driver_id = public.auth_driver_id()
  )
);

create policy meter_update on public.meter_readings
for update to authenticated
using (
  company_id = public.auth_company_id()
  and (
    public.is_owner()
    or exists (
      select 1 from public.trips t
      where t.id = meter_readings.trip_id and t.driver_id = public.auth_driver_id()
    )
  )
)
with check (company_id = public.auth_company_id());

create policy delivery_select on public.delivery_proofs
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or exists (
    select 1 from public.trips t
    where t.id = delivery_proofs.trip_id and t.driver_id = public.auth_driver_id()
  )
);

create policy documents_select on public.documents
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or (driver_id = public.auth_driver_id() and kind = 'profile_photo')
);

create policy documents_insert on public.documents
for insert to authenticated
with check (
  public.is_owner()
  and company_id = public.auth_company_id()
  and uploaded_by = auth.uid()
);

create policy documents_delete on public.documents
for delete to authenticated
using (public.is_owner() and company_id = public.auth_company_id());

create policy locations_select on public.trip_locations
for select to authenticated
using (
  (public.is_owner() and company_id = public.auth_company_id())
  or driver_id = public.auth_driver_id()
);

create policy notifications_select on public.notifications
for select to authenticated
using (recipient_id = auth.uid());

create policy notifications_update on public.notifications
for update to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid());

create policy audit_select on public.audit_logs
for select to authenticated
using (public.is_owner() and company_id = public.auth_company_id());

create policy audit_insert on public.audit_logs
for insert to authenticated
with check (
  actor_id = auth.uid()
  and company_id = public.auth_company_id()
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'trip-evidence',
    'trip-evidence',
    false,
    8388608,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'documents',
    'documents',
    false,
    8388608,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy trip_evidence_owner_read on storage.objects
for select to authenticated
using (
  bucket_id = 'trip-evidence'
  and public.is_owner()
  and (storage.foldername(name))[1] = public.auth_company_id()::text
);

create policy trip_evidence_driver_read on storage.objects
for select to authenticated
using (
  bucket_id = 'trip-evidence'
  and (storage.foldername(name))[1] = public.auth_company_id()::text
  and exists (
    select 1 from public.trips t
    where t.id::text = (storage.foldername(name))[2]
      and t.driver_id = public.auth_driver_id()
  )
);

create policy trip_evidence_driver_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'trip-evidence'
  and (storage.foldername(name))[1] = public.auth_company_id()::text
  and exists (
    select 1 from public.trips t
    where t.id::text = (storage.foldername(name))[2]
      and t.driver_id = public.auth_driver_id()
      and t.company_id = public.auth_company_id()
  )
);

create policy documents_owner_all on storage.objects
for all to authenticated
using (
  bucket_id = 'documents'
  and public.is_owner()
  and (storage.foldername(name))[1] = public.auth_company_id()::text
)
with check (
  bucket_id = 'documents'
  and public.is_owner()
  and (storage.foldername(name))[1] = public.auth_company_id()::text
);

create policy documents_driver_read on storage.objects
for select to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = public.auth_company_id()::text
  and (storage.foldername(name))[2] = 'drivers'
  and (storage.foldername(name))[3] = public.auth_driver_id()::text
);

revoke all on table public.rate_limit_buckets from anon, authenticated;
revoke all on sequence public.trip_code_seq from anon, authenticated, public;

revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function public.auth_company_id() to authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.auth_driver_id() to authenticated;
grant execute on function public.start_trip(uuid, double precision, double precision) to authenticated;
grant execute on function public.complete_trip(uuid, double precision, double precision) to authenticated;
grant execute on function public.approve_trip(uuid, numeric) to authenticated;
grant execute on function public.return_trip(uuid) to authenticated;
grant execute on function public.cancel_trip(uuid, text) to authenticated;
grant execute on function public.confirm_goods(uuid) to authenticated;
grant execute on function public.save_delivery(uuid, numeric, numeric, numeric, text, double precision, double precision) to authenticated;
grant execute on function public.confirm_meter(uuid, numeric) to authenticated;
grant execute on function public.approve_meter(uuid, numeric) to authenticated;
grant execute on function public.record_location(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.assign_vehicle_driver(uuid, uuid) to authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
