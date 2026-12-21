-- STAGED, NOT APPLIED. Apply only AFTER the website is republished with the
-- calendar that calls get_full_start_times; the currently published site still
-- calls get_day_bookings and would show taken times as open without it.
REVOKE EXECUTE ON FUNCTION public.get_day_bookings(date) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.get_day_bookings(date) IS 'DEPRECATED: replaced by get_full_start_times; service_role only';
