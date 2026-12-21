CREATE OR REPLACE FUNCTION public.get_full_start_times(_date date, _duration_minutes integer)
RETURNS TABLE(start_minutes integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_start int; v_end int; v_buffer int; v_default int; v_interval int; v_capacity int; v_dur int;
  v_today date := (now() AT TIME ZONE 'America/Chicago')::date;
  v_val text;
BEGIN
  -- Only today and the bookable future; never past schedules.
  IF _date IS NULL OR _date < v_today OR _date > v_today + 400 THEN
    RETURN;
  END IF;

  SELECT value INTO v_val FROM public.business_settings WHERE key = 'business_hours_start';
  v_start := CASE WHEN v_val ~ '^\d{1,2}:\d{2}' THEN split_part(v_val, ':', 1)::int * 60 + split_part(v_val, ':', 2)::int ELSE 360 END;
  v_val := NULL;
  SELECT value INTO v_val FROM public.business_settings WHERE key = 'business_hours_end';
  v_end := CASE WHEN v_val ~ '^\d{1,2}:\d{2}' THEN split_part(v_val, ':', 1)::int * 60 + split_part(v_val, ':', 2)::int ELSE 1200 END;
  v_val := NULL;
  SELECT value INTO v_val FROM public.business_settings WHERE key = 'buffer_minutes';
  v_buffer := CASE WHEN v_val ~ '^\d+$' THEN v_val::int ELSE 30 END;
  v_val := NULL;
  SELECT value INTO v_val FROM public.business_settings WHERE key = 'default_duration';
  v_default := CASE WHEN v_val ~ '^\d+$' AND v_val::int > 0 THEN v_val::int ELSE 135 END;
  v_val := NULL;
  SELECT value INTO v_val FROM public.business_settings WHERE key = 'slot_interval';
  v_interval := CASE WHEN v_val ~ '^\d+$' AND v_val::int >= 5 THEN v_val::int ELSE 30 END;

  v_capacity := GREATEST(1, COALESCE(public.get_booking_capacity(), 1));
  v_dur := LEAST(GREATEST(COALESCE(_duration_minutes, v_default), 15), 1440);

  RETURN QUERY
  SELECT g.m::int
  FROM generate_series(v_start, v_end, v_interval) AS g(m)
  WHERE (
    SELECT count(*) FROM public.bookings b
    WHERE b.scheduled_date = _date
      AND b.status IN ('pending','confirmed','in_progress')
      AND g.m < (extract(hour from b.scheduled_time)::int * 60 + extract(minute from b.scheduled_time)::int)
                + COALESCE(NULLIF(b.duration_minutes, 0), v_default) + v_buffer
      AND g.m + v_dur + v_buffer > (extract(hour from b.scheduled_time)::int * 60 + extract(minute from b.scheduled_time)::int)
  ) >= v_capacity
  ORDER BY 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_full_start_times(date, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_full_start_times(date, integer) TO anon, authenticated, service_role;