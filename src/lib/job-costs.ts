import { bookingHourlyRate, type WorkerProfileLike } from "./worker-pay";
import { OVERVIEW_PAID_STATUSES } from "./admin-overview";

/** Admin-only job cost maths. "Not set" is always null, never 0. */
export type TravelMode = "flat" | "per_mile";
export interface TravelSettings {
  travel_mode: TravelMode;
  travel_flat_amount: number | null;
  travel_rate_per_mile: number | null;
}
export type ProductCostType = "service" | "package" | "add_on";
export interface ProductCostRow { item_type: ProductCostType; item_id: string; product_cost: number }

export interface JobProfitInput {
  booking: {
    status: string;
    payment_status: string | null;
    total_price: number | null;
    assigned_worker_id?: string | null;
    worker_pay_rate?: number | null;
    actual_duration_minutes?: number | null;
    duration_minutes?: number | null;
  };
  workerProfile?: WorkerProfileLike | null;
  /** Product cost of the booked package (or its service); null when not set. */
  productCost: number | null;
  addOns?: { name: string; productCost: number | null }[];
  travel?: TravelSettings | null;
  costs?: { travel_miles: number | null; extra_expense: number | null } | null;
}

export interface JobProfit {
  /** False for cancelled and no-show jobs: every amount is 0. */
  counted: boolean;
  revenue: number;
  laborCost: number;
  /** True when labor uses the scheduled duration because no job time was logged. */
  laborEstimated: boolean;
  productCost: number;
  travelCost: number;
  extraExpense: number;
  profit: number;
  missing: string[];
}

const NOT_COUNTED = ["cancelled", "canceled", "no_show"];
const cents = (v: unknown) => Math.round(Number(v || 0) * 100);
const isSet = (v: unknown): v is number | string => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

/** Empty input means "not set" (null). Returns undefined for anything that is not a valid amount. */
export function parseCostInput(raw: string): number | null | undefined {
  const text = (raw ?? "").trim().replace(/^\$/, "");
  if (!text) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  return Number(text);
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

/** Revenue, costs and profit for one booking. Tips are never revenue. */
export function jobProfit({ booking, workerProfile, productCost, addOns = [], travel, costs }: JobProfitInput): JobProfit {
  if (NOT_COUNTED.includes(booking.status)) {
    return { counted: false, revenue: 0, laborCost: 0, laborEstimated: false, productCost: 0, travelCost: 0, extraExpense: 0, profit: 0, missing: [] };
  }
  const missing: string[] = [];
  const revenue = OVERVIEW_PAID_STATUSES.includes(booking.payment_status || "") ? cents(booking.total_price) : 0;

  let labor = 0; let laborEstimated = false;
  if (!booking.assigned_worker_id) missing.push("Labor: no worker assigned");
  else {
    const actual = Number(booking.actual_duration_minutes);
    const scheduled = Number(booking.duration_minutes);
    const minutes = actual > 0 ? actual : scheduled > 0 ? scheduled : 0;
    if (!minutes) missing.push("Labor: no job time recorded");
    else {
      laborEstimated = !(actual > 0);
      labor = Math.round((minutes / 60) * bookingHourlyRate(booking, workerProfile) * 100);
    }
  }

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
    counted: true, revenue: revenue / 100, laborCost: labor / 100, laborEstimated, productCost: product / 100,
    travelCost: travelCents / 100, extraExpense: extra / 100,
    profit: (revenue - labor - product - travelCents - extra) / 100, missing,
  };
}
