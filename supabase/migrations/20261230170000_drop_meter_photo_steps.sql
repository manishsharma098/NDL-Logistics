-- Drivers can start and finish a trip without meter photos.
-- Trip distance is the planned route distance recorded at finish.

create or replace function public.assert_can_start(p_trip_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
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
    raise exception 'Trip distance is missing';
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

  if not exists (select 1 from public.delivery_proofs where trip_id = p_trip_id) then
    raise exception 'Enter the delivery details before finishing';
  end if;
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

  perform public.assert_can_start(p_trip_id);
  v_start := coalesce(public.verified_reading(p_trip_id, 'start'), 0);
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

drop function if exists public.complete_trip(uuid, double precision, double precision);

create or replace function public.complete_trip(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_distance numeric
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
  if p_distance is null or p_distance < 0 or p_distance > 9999999 then
    raise exception 'Trip distance is missing';
  end if;

  select * into v_trip
  from public.trips
  where id = p_trip_id and driver_id = v_driver
  for update;

  if not found then
    raise exception 'Trip not found';
  end if;

  v_start := coalesce(v_trip.start_km, 0);
  v_end := v_start + round(p_distance);
  select suspicious_km into v_limit from public.companies where id = v_trip.company_id;

  perform set_config('ndl.trip_transition', 'finish', true);
  v_status := case
    when v_end - v_start > v_limit then 'pending_review'::public.trip_status
    else 'completed'::public.trip_status
  end;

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
    jsonb_build_object('end_km', v_end, 'distance', round(p_distance), 'status', v_status)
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
    if new.start_km is null then
      raise exception 'Starting KM is missing';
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

revoke all on function public.complete_trip(uuid, double precision, double precision, numeric) from public, anon;
grant execute on function public.complete_trip(uuid, double precision, double precision, numeric) to authenticated;
grant execute on function public.start_trip(uuid, double precision, double precision) to authenticated;
grant execute on function public.approve_trip(uuid, numeric) to authenticated;
