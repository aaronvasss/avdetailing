import { countsAsRevenue, type RevenueEligibility } from "./scheduled-revenue";
import { hasHourlyOverride } from "./worker-pay";

/** Admin-only job cost maths. "Not set" is always null, never 0. */
export type TravelMode = "flat" | "per_mile";
export interface TravelSettings {
  travel_mode: TravelMode;
  travel_flat_amount: number | null;
  travel_rate_per_mile: number | null;
}
/** Stored with the admin-only cost settings. Payroll never reads these. */
export interface LaborSettings { technician_hourly_rate: number; drive_minutes_per_job: number }
export const DEFAULT_LABOR_SETTINGS: LaborSettings = { technician_hourly_rate: 20, drive_minutes_per_job: 30 };
export type ProductCostType = "service" | "package" | "add_on";
export interface ProductCostRow { item_type: ProductCostType; item_id: string; product_cost: number }

export interface JobProfitInput {
  booking: RevenueEligibility & {
    status: string;
    payment_status?: string | null;
    total_price: number | null;
    assigned_worker_id?: string | null;
    worker_pay_rate?: number | null;
    actual_duration_minutes?: number | null;
    duration_minutes?: number | null;
    clock_in_at?: string | null;
    clock_out_at?: string | null;
  };
  /** Technician hourly rate and drive time; the defaults apply when omitted. */
  labor?: LaborSettings | null;
  /** True when the assigned person is the owner (admin): labor is $0. */
  ownerJob?: boolean;
  /** Package (or service) duration, used only when the booking has no duration of its own. */
  fallbackMinutes?: number | null;
  /** Product cost of the booked package (or its service); null when not set. */
  productCost: number | null;
  addOns?: { name: string; productCost: number | null }[];
  travel?: TravelSettings | null;
  costs?: { travel_miles: number | null; extra_expense: number | null } | null;
}

export interface JobProfit {
  /** False for excluded jobs/checkouts: every amount is 0. */
  counted: boolean;
  revenue: number;
  laborCost: number;
  /** True when labor uses the scheduled duration because no job time was logged. */
  laborEstimated: boolean;
  /** Assigned to the owner: $0 labor, never estimated or missing. */
  ownerJob: boolean;
  /** Time on the job (logged, else scheduled) and the drive time charged with it. */
  jobMinutes: number;
  driveMinutes: number;
  productCost: number;
  travelCost: number;
  extraExpense: number;
  profit: number;
  missing: string[];
}

const cents = (v: unknown) => Math.round(Number(v || 0) * 100);
const isSet = (v: unknown): v is number | string => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

/** Empty input means "not set" (null). Returns undefined for anything that is not a valid amount. */
export function parseCostInput(raw: string): number | null | undefined {
  const text = (raw ?? "").trim().replace(/^\$/, "");
  if (!text) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  return Number(text);
}

/** "45 min", "1h 45min", "3 hours", "~8 hours" or the midpoint of "2-3 hours"; null for anything else (such as days). */
export function parseDurationEstimate(text: string | null | undefined): number | null {
  const t = (text ?? "").trim().toLowerCase().replace(/^~/, "");
  let m = t.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)$/);
  if (m) return Math.round(((Number(m[1]) + Number(m[2])) / 2) * 60);
  m = t.match(/^(?:(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h))?\s*(?:(\d+)\s*(?:minutes?|mins?|m))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  return Math.round(Number(m[1] || 0) * 60 + Number(m[2] || 0));
}

/** Package duration when the booking's price identifies packages that agree on one; otherwise the service duration. */
export function resolveBookingFallbackMinutes(
  booking: { service_id: string; subtotal: number | null },
  packages: { service_id: string | null; price: number; duration_estimate?: string | null }[],
  serviceMinutes: number | null | undefined,
): number | null {
  const matches = booking.subtotal == null ? [] : packages.filter(p => p.service_id === booking.service_id && cents(p.price) === cents(booking.subtotal));
  const minutes = matches.map(p => parseDurationEstimate(p.duration_estimate));
  if (minutes.length && minutes.every(m => m != null && m === minutes[0])) return minutes[0];
  return Number(serviceMinutes) > 0 ? Number(serviceMinutes) : null;
}

/** Logged start/finish on the job, in minutes; 0 when nothing was logged. */
function loggedMinutes(b: JobProfitInput["booking"]): number {
  const actual = Number(b.actual_duration_minutes);
  if (actual > 0) return actual;
  const start = b.clock_in_at ? Date.parse(b.clock_in_at) : NaN; const end = b.clock_out_at ? Date.parse(b.clock_out_at) : NaN;
  const minutes = Math.round((end - start) / 60000);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

/**
 * Bookings store the service, not the chosen package. A package cost is used only when the
 * booking's service price matches packages of that service that all carry the same cost;
 * otherwise the service-level cost applies.
 */
export function resolveBookingProductCost(
  booking: { service_id: string; subtotal: number | null },
  packages: { id: string; service_id: string | null; price: number }[],
  costs: ProductCostRow[],
): number | null {
  const find = (type: ProductCostType, id: string) => costs.find(c => c.item_type === type && c.item_id === id)?.product_cost ?? null;
  const matches = booking.subtotal == null ? [] : packages.filter(p => p.service_id === booking.service_id && cents(p.price) === cents(booking.subtotal));
  const packageCosts = matches.map(p => find("package", p.id));
  if (packageCosts.length && packageCosts.every(c => c != null && cents(c) === cents(packageCosts[0]))) return Number(packageCosts[0]);
  const service = find("service", booking.service_id);
  return service == null ? null : Number(service);
}

/**
 * Revenue, costs and profit for one booking. Tips are never revenue.
 * Labor = hourly rate × (job time + drive time); the booking's pay override replaces the rate; owner jobs are $0.
 */
export function jobProfit({ booking, labor, ownerJob = false, fallbackMinutes, productCost, addOns = [], travel, costs }: JobProfitInput, now = new Date()): JobProfit {
  if (!countsAsRevenue(booking, now)) {
    return { counted: false, revenue: 0, laborCost: 0, laborEstimated: false, ownerJob: false, jobMinutes: 0, driveMinutes: 0, productCost: 0, travelCost: 0, extraExpense: 0, profit: 0, missing: [] };
  }
  const missing: string[] = [];
  // Eligible scheduled revenue: total price without tips.
  const revenue = cents(booking.total_price);

  const settings = labor ?? DEFAULT_LABOR_SETTINGS;
  const logged = loggedMinutes(booking);
  const scheduled = Number(booking.duration_minutes) > 0 ? Number(booking.duration_minutes) : Number(fallbackMinutes) > 0 ? Number(fallbackMinutes) : 0;
  const jobMinutes = logged || scheduled;
  const isOwnerJob = !!booking.assigned_worker_id && ownerJob;
  let laborCents = 0; let laborEstimated = false; let driveMinutes = 0;
  if (!booking.assigned_worker_id) missing.push("Labor: no worker assigned");
  else if (isOwnerJob) { /* the owner's own work costs no labor */ }
  else if (!jobMinutes) missing.push("Labor: no job time recorded");
  else {
    laborEstimated = !logged;
    driveMinutes = Math.max(0, Number(settings.drive_minutes_per_job) || 0);
    const rate = hasHourlyOverride(booking) ? Number(booking.worker_pay_rate) : Math.max(0, Number(settings.technician_hourly_rate) || 0);
    laborCents = Math.round(((jobMinutes + driveMinutes) / 60) * rate * 100);
  }
  const labor_ = laborCents;

  let product = 0;
  if (isSet(productCost)) product += cents(productCost); else missing.push("Product cost for the service");
  for (const addOn of addOns) {
    if (isSet(addOn.productCost)) product += cents(addOn.productCost); else missing.push(`Product cost for add-on: ${addOn.name}`);
  }

  let travelCents = 0;
  if (!travel) missing.push("Travel cost");
  else if (travel.travel_mode === "per_mile") {
    const rateSet = isSet(travel.travel_rate_per_mile); const milesSet = isSet(costs?.travel_miles);
    if (!rateSet) missing.push("Travel rate per mile");
    if (!milesSet) missing.push("Miles for this job");
    if (rateSet && milesSet) travelCents = Math.round(Number(costs!.travel_miles) * Number(travel.travel_rate_per_mile) * 100);
  } else if (isSet(travel.travel_flat_amount)) travelCents = cents(travel.travel_flat_amount);
  else missing.push("Travel cost");

  const extra = isSet(costs?.extra_expense) ? cents(costs!.extra_expense) : 0;
  return {
    counted: true, revenue: revenue / 100, laborCost: labor_ / 100, laborEstimated, ownerJob: isOwnerJob, jobMinutes, driveMinutes, productCost: product / 100,
    travelCost: travelCents / 100, extraExpense: extra / 100,
    profit: (revenue - labor_ - product - travelCents - extra) / 100, missing,
  };
}
