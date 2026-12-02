DROP POLICY IF EXISTS "Allow guest and user bookings" ON public.bookings;
CREATE POLICY "Staff can insert bookings" ON public.bookings FOR INSERT TO authenticated WITH CHECK ((select public.is_staff()));

DROP POLICY IF EXISTS "Anyone can report an error" ON public.app_error_logs;
CREATE POLICY "Anyone can report an error" ON public.app_error_logs FOR INSERT TO anon, authenticated
WITH CHECK (
  (user_id IS NULL OR user_id = (select auth.uid()))
  AND resolved_at IS NULL AND resolved_by IS NULL
  AND source IN ('client','browser','frontend','web')
  AND severity IN ('error','warning','info')
  AND length(message) <= 2000
  AND coalesce(length(stack),0) <= 10000
  AND coalesce(length(url),0) <= 2000
  AND pg_column_size(context) <= 16000
);

CREATE OR REPLACE FUNCTION public.is_known_sms_recipient(_phone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH d AS (SELECT right(regexp_replace(coalesce(_phone,''),'\D','','g'),10) AS v)
  SELECT length((SELECT v FROM d)) = 10 AND (
    EXISTS(SELECT 1 FROM bookings WHERE right(regexp_replace(coalesce(guest_phone,''),'\D','','g'),10)=(SELECT v FROM d))
    OR EXISTS(SELECT 1 FROM clients WHERE right(regexp_replace(coalesce(phone,''),'\D','','g'),10)=(SELECT v FROM d))
    OR EXISTS(SELECT 1 FROM profiles WHERE right(regexp_replace(coalesce(phone,''),'\D','','g'),10)=(SELECT v FROM d))
    OR EXISTS(SELECT 1 FROM worker_profiles WHERE right(regexp_replace(coalesce(phone,''),'\D','','g'),10)=(SELECT v FROM d))
    OR EXISTS(SELECT 1 FROM sms_messages WHERE direction='inbound' AND right(regexp_replace(coalesce(from_number,''),'\D','','g'),10)=(SELECT v FROM d))
    OR (SELECT v FROM d) IN ('2255216264','2252284796')
  )
$$;
REVOKE EXECUTE ON FUNCTION public.is_known_sms_recipient(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_known_sms_recipient(text) TO service_role;