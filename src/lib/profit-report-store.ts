import { supabase } from "@/integrations/supabase/client";
import { readOverviewRows } from "./admin-overview";
import { fetchLaborSettings, fetchProductCosts, fetchTravelSettings } from "./job-costs-store";
import type { ProfitBookingRow, ProfitContext } from "./profit-report";

/** Every booking and cost row for the range, read in full pages. Admin-only data (RLS). */
export async function fetchProfitData(from: string, to: string): Promise<{ rows: ProfitBookingRow[]; ctx: ProfitContext }> {
  const [rows, costRows, packagesRes, ownerRes, productCosts, travel, labor] = await Promise.all([
    readOverviewRows<ProfitBookingRow>((a, b) => supabase.from("bookings")
      .select("id, scheduled_date, scheduled_time, status, payment_status, payment_method, created_at, total_price, subtotal, service_id, vehicle_type, boat_type, aircraft_type, assigned_worker_id, worker_pay_rate, actual_duration_minutes, duration_minutes, clock_in_at, clock_out_at, guest_name, services(name, category, duration_minutes), booking_add_ons(add_on_id, name)")
      .gte("scheduled_date", from).lte("scheduled_date", to).order("scheduled_date").order("id").range(a, b) as any),
    readOverviewRows<{ booking_id: string; travel_miles: number | null; extra_expense: number | null }>((a, b) => supabase.from("booking_costs")
      .select("booking_id, travel_miles, extra_expense").order("booking_id").range(a, b)),
    supabase.from("service_packages").select("id, service_id, price, duration_estimate").order("id").limit(1000),
    supabase.from("user_roles").select("user_id").eq("role", "admin").order("user_id").limit(1000),
    fetchProductCosts(), fetchTravelSettings(), fetchLaborSettings(),
  ]);
  if (packagesRes.error) throw new Error(packagesRes.error.message);
  if (ownerRes.error) throw new Error(ownerRes.error.message);

  const workerIds = [...new Set(rows.map(r => r.assigned_worker_id).filter(Boolean))] as string[];
  const workerNames: Record<string, string> = {};
  if (workerIds.length) {
    const { data, error } = await supabase.from("profiles").select("user_id, full_name, email").in("user_id", workerIds);
    if (error) throw new Error(error.message);
    for (const p of data || []) workerNames[p.user_id] = p.full_name || p.email || "Unknown worker";
  }
  return {
    rows,
    ctx: {
      packages: (packagesRes.data || []).map(p => ({ id: p.id, service_id: p.service_id, price: Number(p.price), duration_estimate: p.duration_estimate })),
      productCosts, travel, labor, workerNames,
      bookingCosts: Object.fromEntries(costRows.map(c => [c.booking_id, {
        travel_miles: c.travel_miles == null ? null : Number(c.travel_miles), extra_expense: c.extra_expense == null ? null : Number(c.extra_expense),
      }])),
      ownerIds: (ownerRes.data || []).map(r => r.user_id),
    },
  };
}
