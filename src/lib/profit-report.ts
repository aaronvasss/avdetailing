import { centralCalendarDate } from '../../supabase/functions/_shared/appointment-calendar';
import { monthEndOf, shiftOverviewDate } from './admin-overview';
import { revenueStage, type RevenueStage } from './scheduled-revenue';
import { csvCell } from './csv-cell';
import { jobProfit, resolveBookingFallbackMinutes, resolveBookingProductCost, type JobProfit, type LaborSettings, type ProductCostRow, type TravelSettings } from './job-costs';

/** Profit report maths. Dates are Central calendar days (bookings.scheduled_date), never the viewer's zone. */
export type ProfitPeriodKind = 'month' | 'last-month' | 'ytd' | 'custom';
export const PROFIT_PERIODS: { id: ProfitPeriodKind; label: string }[] = [
  { id: 'month', label: 'This month' }, { id: 'last-month', label: 'Last month' },
  { id: 'ytd', label: 'Year to date' }, { id: 'custom', label: 'Custom range' },
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function profitPeriod(kind: ProfitPeriodKind, now = new Date(), custom?: { from?: string | null; to?: string | null }) {
  const today = centralCalendarDate(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  if (kind === 'last-month') {
    const to = shiftOverviewDate(monthStart, -1);
    return { from: `${to.slice(0, 7)}-01`, to };
  }
  if (kind === 'ytd') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (kind === 'custom' && custom?.from && custom?.to && DAY.test(custom.from) && DAY.test(custom.to) && custom.from <= custom.to) {
    return { from: custom.from, to: custom.to };
  }
  // This month runs to its last day so jobs still on the schedule show as upcoming.
  return { from: monthStart, to: monthEndOf(today) };
}

export interface ProfitBookingRow {
  id: string; scheduled_date: string; scheduled_time?: string | null; status: string; payment_status?: string | null;
  payment_method?: string | null; created_at?: string | null;
  total_price: number | null; subtotal: number | null; service_id: string;
  vehicle_type: string | null; boat_type?: string | null; aircraft_type?: string | null;
  assigned_worker_id: string | null; worker_pay_rate: number | null;
  actual_duration_minutes: number | null; duration_minutes: number | null;
  clock_in_at?: string | null; clock_out_at?: string | null;
  guest_name: string | null; custom_service_description?: string | null;
  services?: { name: string; category: string; duration_minutes?: number | null } | null;
  booking_add_ons?: { add_on_id: string | null; name: string }[] | null;
}
export interface ProfitContext {
  packages: { id: string; service_id: string | null; price: number; duration_estimate?: string | null }[];
  productCosts: ProductCostRow[];
  travel: TravelSettings | null;
  bookingCosts: Record<string, { travel_miles: number | null; extra_expense: number | null }>;
  /** Technician hourly rate and drive time per job. */
  labor: LaborSettings;
  /** Admin user ids: jobs assigned to them are owner jobs with $0 labor. */
  ownerIds: string[];
  workerNames: Record<string, string>;
}
export interface ProfitJob {
  id: string; date: string; customer: string; service: string; vehicle: string; worker: string;
  /** Completed: marked completed or already started. Upcoming: still on the schedule. */
  stage: RevenueStage;
  result: JobProfit;
}

/** Car, Truck, SUV, RV, Boat or Aircraft; "Not recorded" rather than a guess. */
export function vehicleGroup(row: Pick<ProfitBookingRow, 'vehicle_type' | 'boat_type' | 'aircraft_type' | 'services'>): string {
  const category = (row.services?.category || '').toLowerCase();
  const type = (row.vehicle_type || '').toLowerCase();
  if (category === 'aircraft' || row.aircraft_type || type.includes('aircraft')) return 'Aircraft';
  if (category === 'boat' || row.boat_type || type.includes('boat')) return 'Boat';
  if (category === 'rv' || /\brv\b|motorhome/.test(type)) return 'RV';
  if (type.includes('suv')) return 'SUV';
  if (type.includes('truck')) return 'Truck';
  if (/car|sedan|coupe/.test(type)) return 'Car';
  return 'Not recorded';
}

export const OWNER_JOB_LABEL = 'Owner job';

/** Scheduled jobs subject to the shared cancellation and checkout exclusions. */
export function buildProfitJobs(rows: ProfitBookingRow[], ctx: ProfitContext, now = new Date()): ProfitJob[] {
  const jobs: ProfitJob[] = [];
  for (const row of rows) {
    const addOnCost = (id: string | null) => ctx.productCosts.find(c => c.item_type === 'add_on' && c.item_id === id)?.product_cost ?? null;
    const result = jobProfit({
      booking: row,
      labor: ctx.labor, ownerJob: !!row.assigned_worker_id && ctx.ownerIds.includes(row.assigned_worker_id),
      fallbackMinutes: resolveBookingFallbackMinutes(row, ctx.packages, row.services?.duration_minutes),
      productCost: resolveBookingProductCost(row, ctx.packages, ctx.productCosts),
      addOns: (row.booking_add_ons || []).map(a => ({ name: a.name, productCost: addOnCost(a.add_on_id) })),
      travel: ctx.travel, costs: ctx.bookingCosts[row.id] ?? null,
    }, now);
    if (!result.counted) continue;
    jobs.push({
      id: row.id, date: row.scheduled_date, customer: row.guest_name || 'Customer',
      service: row.services?.name || 'Service not recorded', vehicle: vehicleGroup(row),
      worker: result.ownerJob ? OWNER_JOB_LABEL : row.assigned_worker_id ? ctx.workerNames[row.assigned_worker_id] || 'Unknown worker' : 'Unassigned',
      stage: revenueStage(row, now), result,
    });
  }
  return jobs;
}

export const inPeriod = (jobs: ProfitJob[], from: string, to: string) => jobs.filter(j => j.date >= from && j.date <= to);
export const isFlagged = (job: ProfitJob) => job.result.laborEstimated || job.result.missing.length > 0;
const jobCosts = (r: JobProfit) => Math.round((r.laborCost + r.productCost + r.travelCost + r.extraExpense) * 100);

export interface ProfitTotals {
  jobs: number; revenue: number;
  /** revenue = revenueCompleted + revenueUpcoming. */
  revenueCompleted: number; revenueUpcoming: number;
  /** Known costs only. When costMissing > 0 the real costs are higher and the real profit lower. */
  costs: number; profit: number;
  /** null when there is no revenue to divide by. */
  margin: number | null;
  estimated: number; costMissing: number;
}

/** Totals over every scheduled job, completed and upcoming alike. */
export function profitTotals(jobs: ProfitJob[]): ProfitTotals {
  const sum = (list: ProfitJob[]) => list.reduce((total, j) => total + Math.round(j.result.revenue * 100), 0);
  const completed = sum(jobs.filter(j => j.stage === 'completed'));
  const upcoming = sum(jobs.filter(j => j.stage === 'upcoming'));
  const revenue = completed + upcoming;
  const costs = jobs.reduce((total, j) => total + jobCosts(j.result), 0);
  return {
    jobs: jobs.length, revenue: revenue / 100, revenueCompleted: completed / 100, revenueUpcoming: upcoming / 100,
    costs: costs / 100, profit: (revenue - costs) / 100,
    margin: revenue > 0 ? Math.round(((revenue - costs) / revenue) * 1000) / 10 : null,
    estimated: jobs.filter(j => j.result.laborEstimated).length,
    costMissing: jobs.filter(j => j.result.missing.length > 0).length,
  };
}

export interface LaborLine { jobs: number; hours: number; labor: number; revenue: number }
/** Technician labor (job time plus drive time) beside the owner's own jobs, which carry $0 labor. */
export function laborSummary(jobs: ProfitJob[]): { technician: LaborLine; owner: LaborLine } {
  const line = (list: ProfitJob[]): LaborLine => ({
    jobs: list.length,
    hours: Math.round(list.reduce((t, j) => t + j.result.jobMinutes + j.result.driveMinutes, 0) / 6) / 10,
    labor: list.reduce((t, j) => t + Math.round(j.result.laborCost * 100), 0) / 100,
    revenue: list.reduce((t, j) => t + Math.round(j.result.revenue * 100), 0) / 100,
  });
  return { technician: line(jobs.filter(j => !j.result.ownerJob && j.result.laborCost > 0)), owner: line(jobs.filter(j => j.result.ownerJob)) };
}

export type ProfitGroup = ProfitTotals & { key: string };
export function groupProfit(jobs: ProfitJob[], keyOf: (job: ProfitJob) => string, order: 'key' | 'revenue' = 'revenue'): ProfitGroup[] {
  const groups = new Map<string, ProfitJob[]>();
  for (const job of jobs) groups.set(keyOf(job), [...(groups.get(keyOf(job)) || []), job]);
  const rows = [...groups].map(([key, list]) => ({ key, ...profitTotals(list) }));
  return rows.sort((a, b) => order === 'key' ? a.key.localeCompare(b.key) : b.revenue - a.revenue || a.key.localeCompare(b.key));
}
export const monthKey = (job: ProfitJob) => job.date.slice(0, 7);
export function monthLabel(key: string): string {
  return new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export interface ProfitDataHealth {
  /** Jobs that already happened without logged job time; upcoming jobs cannot have any yet. */
  estimatedLabor: ProfitJob[]; missingLabor: ProfitJob[];
  missingProduct: ProfitJob[]; missingMiles: ProfitJob[];
  travelMode: 'flat' | 'per_mile'; travelSet: boolean;
}
export function profitDataHealth(jobs: ProfitJob[], travel: TravelSettings | null): ProfitDataHealth {
  const has = (job: ProfitJob, start: string) => job.result.missing.some(m => m.startsWith(start));
  const travelMode = travel?.travel_mode === 'per_mile' ? 'per_mile' : 'flat';
  return {
    estimatedLabor: jobs.filter(j => j.stage === 'completed' && j.result.laborEstimated),
    missingLabor: jobs.filter(j => has(j, 'Labor')),
    missingProduct: jobs.filter(j => has(j, 'Product cost')),
    missingMiles: jobs.filter(j => has(j, 'Miles')),
    travelMode,
    travelSet: travelMode === 'per_mile' ? travel?.travel_rate_per_mile != null : travel?.travel_flat_amount != null,
  };
}

export const GOAL_YEAR = 2027;
export const GOAL_TARGETS = { revenue: 350000, profit: 200000 };

/** Months left in the year from this Central day through Dec 31, counting the rest of the current month as a fraction. */
export function monthsLeftInYear(today: string): number {
  const [year, month, day] = today.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return 12 - month + (daysInMonth - day + 1) / daysInMonth;
}

export interface GoalLine { actual: number; target: number; percent: number; remaining: number; monthlyPace: number }
/** Targets apply to 2027 only; other years report totals without targets (null). */
export function goalProgress(year: number, totals: { revenue: number; profit: number }, today: string): { revenue: GoalLine; profit: GoalLine } | null {
  if (year !== GOAL_YEAR) return null;
  const months = today.startsWith(`${year}-`) ? monthsLeftInYear(today) : today < `${year}-01-01` ? 12 : 0;
  const line = (actual: number, target: number): GoalLine => {
    const remaining = Math.max(0, Math.round((target - actual) * 100) / 100);
    return {
      actual, target, remaining,
      percent: Math.max(0, Math.min(100, Math.round((actual / target) * 1000) / 10)),
      monthlyPace: remaining === 0 ? 0 : months > 0 ? Math.round((remaining / months) * 100) / 100 : remaining,
    };
  };
  return { revenue: line(totals.revenue, GOAL_TARGETS.revenue), profit: line(totals.profit, GOAL_TARGETS.profit) };
}

export const money = (value: number) => `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const marginText = (margin: number | null) => (margin == null ? '—' : `${margin.toFixed(1)}%`);
export function costNote(t: { estimated: number; costMissing: number }): string {
  return [t.costMissing ? 'Cost missing' : '', t.estimated ? 'Estimated' : ''].filter(Boolean).join(', ');
}

export function profitCsv(period: { from: string; to: string }, jobs: ProfitJob[]): string {
  const row = (cells: unknown[]) => cells.map(csvCell).join(',');
  const totals = profitTotals(jobs);
  const amounts = (t: ProfitTotals) => [t.jobs, t.revenue.toFixed(2), t.revenueCompleted.toFixed(2), t.revenueUpcoming.toFixed(2), t.costs.toFixed(2), t.profit.toFixed(2), t.margin == null ? '' : t.margin.toFixed(1), t.estimated, t.costMissing];
  const head = ['Jobs', 'Revenue (no tips)', 'Completed revenue', 'Upcoming revenue', 'Known costs', 'Profit', 'Margin %', 'Jobs with estimated labor', 'Jobs with a cost missing'];
  const lines = [
    row(['AV Detailing profit report', `${period.from} to ${period.to}`, 'Central Time']),
    row(['Revenue is scheduled jobs at total price without tips; excludes cancelled/no-show jobs, expired/failed payments, and online pending checkouts more than 2 hours old.']),
    row(['Labor is the hourly rate × (job time + drive time per job); a booking pay override replaces the rate. Owner jobs carry $0 labor. Labor from scheduled time is estimated but counted.']),
    row(['Missing costs are not counted as $0: where a cost is missing, real costs are higher and real profit is lower.']),
    '', row(['Summary', ...head]), row(['All scheduled jobs', ...amounts(totals)]),
  ];
  const sections: [string, ProfitGroup[], (key: string) => string][] = [
    ['By month', groupProfit(jobs, monthKey, 'key'), monthLabel], ['By service', groupProfit(jobs, j => j.service), k => k],
    ['By vehicle type', groupProfit(jobs, j => j.vehicle), k => k], ['By worker', groupProfit(jobs, j => j.worker), k => k],
  ];
  for (const [title, groups, label] of sections) {
    lines.push('', row([title, ...head]));
    for (const g of groups) lines.push(row([label(g.key), ...amounts(g)]));
  }
  lines.push('', row(['Jobs', 'Date', 'Customer', 'Service', 'Vehicle type', 'Worker', 'Completed or upcoming', 'Revenue', 'Labor', 'Labor estimated', 'Product', 'Travel', 'Extra expense', 'Profit', 'Missing']));
  for (const j of [...jobs].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const r = j.result;
    lines.push(row(['', j.date, j.customer, j.service, j.vehicle, j.worker, j.stage === 'completed' ? 'Completed' : 'Upcoming', r.revenue.toFixed(2), r.laborCost.toFixed(2),
      r.laborEstimated ? 'Yes' : 'No', r.productCost.toFixed(2), r.travelCost.toFixed(2), r.extraExpense.toFixed(2), r.profit.toFixed(2), r.missing.join('; ')]));
  }
  return lines.join('\n');
}
