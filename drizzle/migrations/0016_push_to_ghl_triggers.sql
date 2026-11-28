CREATE OR REPLACE FUNCTION public.push_to_ghl_notify() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE secret text; ev text;
BEGIN
  BEGIN
    ev := CASE WHEN TG_TABLE_NAME='clients' THEN 'new_client' ELSE 'new_booking' END;
    SELECT token INTO secret FROM public.portal_scheduler_credentials WHERE id=true;
    IF secret IS NULL OR to_regnamespace('net') IS NULL THEN RETURN NEW; END IF;
    PERFORM net.http_post(
      url := 'https://prcrvuzncffsblsxblim.supabase.co/functions/v1/push-to-ghl',
      headers := jsonb_build_object('Content-Type','application/json','X-Reminder-Scheduler',secret),
      body := jsonb_build_object('event',ev,'id',NEW.id));
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'push-to-ghl enqueue failed: %', SQLERRM;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.push_to_ghl_notify() FROM public, anon, authenticated;
CREATE TRIGGER push_to_ghl_clients AFTER INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION public.push_to_ghl_notify();
CREATE TRIGGER push_to_ghl_bookings AFTER INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.push_to_ghl_notify();