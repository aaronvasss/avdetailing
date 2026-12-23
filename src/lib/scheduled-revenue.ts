import { appointmentInstant, centralCalendarDate } from '../../supabase/functions/_shared/appointment-calendar';

/**
 * The one revenue rule for admin Overview, Analytics and Profit: every booking on the schedule
 * counts at its total price (tips are stored separately and never added) on its appointment date,
 * unless it is cancelled, a no-show, or an abandoned/failed checkout.
 */
export const REVENUE_EXCLUDED_STATUSES = ['cancelled', 'canceled', 'no_show'];
export interface RevenueEligibility {
  status?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  created_at?: string | null;
}

/** Use booking creation time, not appointment time, to age an online pending checkout. */
export function countsAsRevenue(booking: RevenueEligibility, now = new Date()): boolean {
  if (REVENUE_EXCLUDED_STATUSES.includes(booking.status || '')) return false;
  if (booking.payment_status === 'expired' || booking.payment_status === 'failed') return false;
  if (booking.payment_status === 'pending' && booking.payment_method === 'online' && booking.created_at) {
    const createdAt = new Date(booking.created_at).getTime();
    if (Number.isFinite(createdAt) && now.getTime() - createdAt > 2 * 60 * 60 * 1000) return false;
  }
  return true;
}

export type RevenueStage = 'completed' | 'upcoming';
export interface RevenueBooking extends RevenueEligibility {
  scheduled_date: string;
  scheduled_time?: string | null;
  status: string;
  total_price: number | string | null;
}

/** "Completed" once the job is marked completed or its Central start time has passed; otherwise "upcoming". */
export function revenueStage(booking: Pick<RevenueBooking, 'scheduled_date' | 'scheduled_time' | 'status'>, now = new Date()): RevenueStage {
  if (booking.status === 'completed') return 'completed';
  try {
    return appointmentInstant(booking.scheduled_date, booking.scheduled_time || '00:00').getTime() <= now.getTime() ? 'completed' : 'upcoming';
  } catch {
    return booking.scheduled_date < centralCalendarDate(now) ? 'completed' : 'upcoming';
  }
}

export interface RevenueSplit { completed: number; upcoming: number; total: number; jobs: number }

/** Revenue for appointment dates from start to end (inclusive, Central calendar days); omit both for every booking given. */
export function revenueSplit(bookings: RevenueBooking[], start?: string, end?: string, now = new Date()): RevenueSplit {
  let completed = 0; let upcoming = 0; let jobs = 0;
  for (const b of bookings) {
    if (!countsAsRevenue(b, now) || (start && b.scheduled_date < start) || (end && b.scheduled_date > end)) continue;
    const cents = Math.round(Number(b.total_price || 0) * 100);
    if (revenueStage(b, now) === 'completed') completed += cents; else upcoming += cents;
    jobs += 1;
  }
  return { completed: completed / 100, upcoming: upcoming / 100, total: (completed + upcoming) / 100, jobs };
}

export const wholeDollars = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
export const revenueSplitText = (split: Pick<RevenueSplit, 'completed' | 'upcoming'>) =>
  `Completed ${wholeDollars(split.completed)} · Upcoming ${wholeDollars(split.upcoming)}`;
