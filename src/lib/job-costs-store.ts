import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_LABOR_SETTINGS, type LaborSettings, type ProductCostRow, type ProductCostType, type TravelSettings } from "./job-costs";

/** Admin-only tables (RLS): other roles get no rows and their writes are rejected. */
export async function fetchProductCosts(): Promise<ProductCostRow[]> {
  const { data, error } = await supabase.from("product_costs").select("item_type, item_id, product_cost").order("item_id").limit(1000);
  if (error) throw new Error(error.message);
  return (data || []).map(r => ({ item_type: r.item_type as ProductCostType, item_id: r.item_id, product_cost: Number(r.product_cost) }));
}

/** null removes the row, so "not set" stays different from $0. */
export async function saveProductCost(itemType: ProductCostType, itemId: string, cost: number | null) {
  const { error } = cost == null
    ? await supabase.from("product_costs").delete().eq("item_type", itemType).eq("item_id", itemId)
    : await supabase.from("product_costs").upsert({ item_type: itemType, item_id: itemId, product_cost: cost, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export const DEFAULT_TRAVEL_SETTINGS: TravelSettings = { travel_mode: "flat", travel_flat_amount: null, travel_rate_per_mile: null };

export async function fetchTravelSettings(): Promise<TravelSettings> {
  const { data, error } = await supabase.from("cost_settings").select("travel_mode, travel_flat_amount, travel_rate_per_mile").eq("id", true).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_TRAVEL_SETTINGS;
  return {
    travel_mode: data.travel_mode === "per_mile" ? "per_mile" : "flat",
    travel_flat_amount: data.travel_flat_amount == null ? null : Number(data.travel_flat_amount),
    travel_rate_per_mile: data.travel_rate_per_mile == null ? null : Number(data.travel_rate_per_mile),
  };
}

export async function saveTravelSettings(settings: TravelSettings) {
  const { error } = await supabase.from("cost_settings").upsert({ id: true, ...settings, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Technician hourly rate and drive time per job; the defaults apply until a row exists. */
export async function fetchLaborSettings(): Promise<LaborSettings> {
  const { data, error } = await supabase.from("cost_settings").select("technician_hourly_rate, drive_minutes_per_job").eq("id", true).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_LABOR_SETTINGS;
  return { technician_hourly_rate: Number(data.technician_hourly_rate), drive_minutes_per_job: Number(data.drive_minutes_per_job) };
}

export async function saveLaborSettings(settings: LaborSettings) {
  const { error } = await supabase.from("cost_settings").upsert({ id: true, ...settings, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export interface BookingCosts { travel_miles: number | null; extra_expense: number | null; expense_note: string | null }

export async function fetchBookingCosts(bookingId: string): Promise<BookingCosts> {
  const { data, error } = await supabase.from("booking_costs").select("travel_miles, extra_expense, expense_note").eq("booking_id", bookingId).maybeSingle();
  if (error) throw new Error(error.message);
  return {
    travel_miles: data?.travel_miles == null ? null : Number(data.travel_miles),
    extra_expense: data?.extra_expense == null ? null : Number(data.extra_expense),
    expense_note: data?.expense_note ?? null,
  };
}

export async function saveBookingCosts(bookingId: string, costs: BookingCosts) {
  const empty = costs.travel_miles == null && costs.extra_expense == null && !costs.expense_note;
  const { error } = empty
    ? await supabase.from("booking_costs").delete().eq("booking_id", bookingId)
    : await supabase.from("booking_costs").upsert({ booking_id: bookingId, ...costs, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
