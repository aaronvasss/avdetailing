import { appointmentInstant } from "./appointment-calendar.ts";

/** Roles must come from a server-validated user's protected user_roles rows. */
export function canOverrideBookingHours(roles: readonly string[], requested: unknown): boolean {
  return requested === true && roles.includes("admin");
}

export interface BookingScheduleSettings { open: number; close: number; latest: number; buffer: number; defaultDuration: number; capacity: number }

const toMin = (t: string) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };

/** True when a Chicago wall-clock appointment start is already behind `now`. */
export function appointmentStartIsPast(date: string, time: string, now: Date): boolean {
  try { return appointmentInstant(date, time).getTime() < now.getTime(); } catch { return false; }
}

/**
 * Schedule rules for creating a booking. Returns an error message or null.
 * - Verified admin with explicit opt-in (canOverrideHours): no restriction at all.
 * - Staff/manager: hours enforced; blocked dates/capacity/past are not.
 * - Customers and the public: hours, latest start, past, blocked dates, buffer and capacity.
 */
export function bookingScheduleProblem(a: {
  canOverrideHours: boolean; isStaff: boolean;
  date: string; time: string; duration: number | null; now: Date;
  settings: BookingScheduleSettings; blocked: boolean;
  dayBookings: Array<{ scheduled_time: string; duration_minutes: number | null }>;
}): string | null {
  if (a.canOverrideHours && a.isStaff) return null;
  const s = a.settings;
  const start = toMin(a.time);
  const dur = Math.min(Number(a.duration) || s.defaultDuration, s.close - s.open);
  if (!a.canOverrideHours && (start < s.open || start > s.latest || start + dur > s.close)) {
    return "This time is outside our booking hours. Please choose another time.";
  }
  if (a.isStaff) return null;
  if (appointmentStartIsPast(a.date, a.time, a.now)) return "That time has already passed. Please choose a later time.";
  if (a.blocked) return "This date is unavailable. Please choose another day.";
  const end = start + dur + s.buffer;
  const overlaps = a.dayBookings.filter((b) => {
    const bs = toMin(String(b.scheduled_time));
    return start < bs + (b.duration_minutes || s.defaultDuration) + s.buffer && end > bs;
  }).length;
  if (overlaps >= Math.max(1, Number(s.capacity) || 1)) {
    return "All of our technicians are booked at this time. Please choose a different time.";
  }
  return null;
}

/** Only internal (staff/admin) records whose start is already in the past are saved silently. */
export function shouldSkipBookingNotifications(isStaffCaller: boolean, date: string, time: string, now: Date): boolean {
  return isStaffCaller && appointmentStartIsPast(date, time, now);
}
