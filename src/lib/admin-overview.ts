import { appointmentInstant, centralCalendarDate } from '../../supabase/functions/_shared/appointment-calendar';

export const OVERVIEW_PAID_STATUSES = ['paid', 'completed'];

/** Calendar arithmetic on date-only values, never in the viewer's timezone. */
export function shiftOverviewDate(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function overviewPeriods(now = new Date()) {
  const today = centralCalendarDate(now);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const weekStart = shiftOverviewDate(today, -((weekday + 6) % 7));
  const monthStart = `${today.slice(0, 7)}-01`;
  return {
    today, weekStart, weekEnd: shiftOverviewDate(weekStart, 6), monthStart,
    monthStartInstant: appointmentInstant(monthStart, '00:00').toISOString(),
    tomorrowInstant: appointmentInstant(shiftOverviewDate(today, 1), '00:00').toISOString(),
  };
}

type RevenueBooking = { scheduled_date: string; status: string; payment_status: string | null; total_price: number | null };
export function overviewRevenue(bookings: RevenueBooking[], start: string, end: string): number {
  return bookings.filter(b => b.scheduled_date >= start && b.scheduled_date <= end &&
    b.status !== 'cancelled' && OVERVIEW_PAID_STATUSES.includes(b.payment_status || ''))
    .reduce((cents, b) => cents + Math.round(Number(b.total_price || 0) * 100), 0) / 100;
}

type TipPayment = { booking_id: string | null; amount_cents: number | null; created_at: string | null };
type TipBooking = { id: string; scheduled_date: string; tip_amount: number | null };

/** Paid ledger tips win over the manual booking total; never add both for one booking. */
export function overviewMonthTips(payments: TipPayment[], bookings: TipBooking[],
  recordedBookingIds: Set<string>, start: string, end: string): number {
  let cents = payments.reduce((sum, p) => {
    if (!p.created_at) return sum;
    const day = centralCalendarDate(new Date(p.created_at));
    return day >= start && day <= end ? sum + Number(p.amount_cents || 0) : sum;
  }, 0);
  const ledgerBookings = new Set([...recordedBookingIds, ...payments.map(p => p.booking_id).filter(Boolean)]);
  const counted = new Set<string>();
  for (const b of bookings) {
    if (counted.has(b.id) || ledgerBookings.has(b.id) || b.scheduled_date < start || b.scheduled_date > end) continue;
    counted.add(b.id);
    cents += Math.round(Number(b.tip_amount || 0) * 100);
  }
  return cents / 100;
}

export function overviewCustomerCount(profiles: { user_id: string }[], roles: { user_id: string; role: string }[]): number {
  const excluded = new Set(roles.filter(r => ['admin', 'staff', 'manager', 'worker'].includes(r.role)).map(r => r.user_id));
  return new Set(profiles.filter(p => !excluded.has(p.user_id)).map(p => p.user_id)).size;
}

/** Read every matching row, even when the server's response cap is below 1,000. */
export async function readOverviewRows<T>(page: (from: number, to: number) => PromiseLike<{
  data: T[] | null; error: { message: string } | null;
}>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}