-- Driver KM readings are accepted without owner approval.
-- Large trip distances are flagged, but the trip still completes.

create or replace function public.meter_readings_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
begin
  select * into v_trip from public.trips where id = new.trip_id;
  if not found or v_trip.company_id is distinct from new.company_id then
    raise exception 'Reading does not match this trip';
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is null then
      if new.status not in ('extracted', 'needs_review', 'confirmed') then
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
    if new.proposed_value is null then
      raise exception 'Enter the KM reading';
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

create or replace function public.assert_can_start(p_trip_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_value numeric;
begin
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

  select proposed_value
    into v_value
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
  v_driver uuid := public.auth_driver_id();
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

  if not found or v_reading.status not in ('extracted', 'needs_review', 'confirmed') then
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

  update public.meter_readings
  set proposed_value = p_value,
      status = 'confirmed',
      confirmed_by = auth.uid(),
      confirmed_at = now()
  where id = p_reading_id;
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

  perform set_config('ndl.trip_transition', 'finish', true);
  update public.trips
  set status = 'completed', end_km = v_end
  where id = p_trip_id;

  insert into public.trip_locations (
    trip_id, company_id, driver_id, latitude, longitude, source, client
  ) values (
    p_trip_id, v_trip.company_id, v_driver, p_lat, p_lng, 'destination', 'web'
  );

  perform public.notify_owners(
    v_trip.company_id,
    p_trip_id,
    'Trip completed',
    v_trip.trip_code || case
      when v_end - v_trip.start_km > v_limit then ' is complete. The distance is larger than usual.'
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
    jsonb_build_object('end_km', v_end, 'status', 'completed')
  );
end;
$$;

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

  if old.status = 'in_progress' and new.status = 'completed' and v_transition = 'finish' then
    perform public.assert_can_finish(new.id, new.end_km);
    select suspicious_km into v_limit from public.companies where id = new.company_id;
    v_distance = new.end_km - new.start_km;
    new.km_flagged = v_distance > v_limit;
    new.km_flag_reason = case when v_distance > v_limit then 'Distance is larger than the usual limit' else null end;
    new.actual_completion = now();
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

update public.meter_readings
set status = 'confirmed',
    confirmed_at = coalesce(confirmed_at, now())
where status = 'needs_review'
  and proposed_value is not null
  and superseded_at is null;

alter table public.trips disable trigger trips_before_update;
update public.trips
set status = 'completed',
    actual_completion = coalesce(actual_completion, now())
where status = 'pending_review';
alter table public.trips enable trigger trips_before_update;
