-- Let the driver confirm a KM reading even when OCR could not read the photo.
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
