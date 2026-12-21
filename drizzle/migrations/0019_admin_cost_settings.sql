CREATE TABLE public.product_costs (
  item_type text NOT NULL CHECK (item_type IN ('service','package','add_on')),
  item_id uuid NOT NULL,
  product_cost numeric(10,2) NOT NULL CHECK (product_cost >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_type, item_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_costs TO authenticated;
GRANT ALL ON public.product_costs TO service_role;
ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage product costs" ON public.product_costs FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.cost_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  travel_mode text NOT NULL DEFAULT 'flat' CHECK (travel_mode IN ('flat','per_mile')),
  travel_flat_amount numeric(10,2) CHECK (travel_flat_amount >= 0),
  travel_rate_per_mile numeric(10,3) CHECK (travel_rate_per_mile >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cost_settings TO authenticated;
GRANT ALL ON public.cost_settings TO service_role;
ALTER TABLE public.cost_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage cost settings" ON public.cost_settings FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.cost_settings (id) VALUES (true);

CREATE TABLE public.booking_costs (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  travel_miles numeric(8,1) CHECK (travel_miles >= 0),
  extra_expense numeric(10,2) CHECK (extra_expense >= 0),
  expense_note text CHECK (char_length(expense_note) <= 500),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_costs TO authenticated;
GRANT ALL ON public.booking_costs TO service_role;
ALTER TABLE public.booking_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage booking costs" ON public.booking_costs FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));