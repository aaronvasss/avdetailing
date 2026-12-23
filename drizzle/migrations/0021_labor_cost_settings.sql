ALTER TABLE public.cost_settings
  ADD COLUMN IF NOT EXISTS technician_hourly_rate numeric NOT NULL DEFAULT 20 CHECK (technician_hourly_rate >= 0),
  ADD COLUMN IF NOT EXISTS drive_minutes_per_job integer NOT NULL DEFAULT 30 CHECK (drive_minutes_per_job >= 0);
COMMENT ON COLUMN public.cost_settings.technician_hourly_rate IS 'Admin-only: hourly rate used to work out labor cost per job on the Profit page.';
COMMENT ON COLUMN public.cost_settings.drive_minutes_per_job IS 'Admin-only: drive minutes added to each job when working out labor cost.';