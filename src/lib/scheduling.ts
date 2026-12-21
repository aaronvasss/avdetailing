import { format, parse, addMinutes, isBefore, isAfter, areIntervalsOverlapping } from "date-fns";
import {
  parseTimeToMinutes,
  minutesToDbTime,
  minutesTo12h,
  businessNowMinutes,
  isBusinessToday,
} from "@/lib/time-format";

// ============= SCHEDULING CONSTANTS (defaults — overridden by DB settings) =============

export const WORKING_HOURS = {
  START_HOUR: 6,
  START_MINUTE: 0,
  END_HOUR: 20,
  END_MINUTE: 0,
};

export const BUFFER_MINUTES = 30;
export const LATEST_START_MINUTES = 18 * 60;
export const SLOT_INTERVAL = 30;

// Dynamic config interface matching useSchedulingSettings
export interface SchedulingConfig {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  bufferMinutes: number;
  defaultDuration: number;
  slotInterval: number;
  /** Latest allowed start time (minutes from midnight) */
  latestStartMinutes?: number;
  /** How many jobs can run at the same time (available workers) */
  capacity?: number;
}

/** Count bookings overlapping [start, end) (each booking padded with buffer). */
function countOverlaps(
  start: number,
  end: number,
  bookings: Array<{ scheduled_time: string; duration_minutes: number | null; id?: string }>,
  buffer: number,
  defaultDur: number,
  excludeId?: string
): number {
  let n = 0;
  for (const b of bookings) {
    if (excludeId && b.id === excludeId) continue;
    const bs = timeToMinutes(b.scheduled_time);
    const be = bs + (b.duration_minutes || defaultDur) + buffer;
    if (start < be && end > bs) n++;
  }
  return n;
}



// ============= SERVICE DURATION MAP =============
// Maps package slugs to their exact durations in minutes

export const PACKAGE_DURATIONS: Record<string, number> = {
  // Car Detailing Packages
  "exterior-only": 45,
  "basic": 105,        // 1 hour 45 minutes
  "silver": 140,       // 2 hours 20 minutes
  "gold": 180,         // 3 hours 00 minutes
  
  // Paint Correction
  "polish-1": 300,     // 5 hours (1-Step Polish)
  "polish-2": 420,     // 7 hours (2-Step Correction)
  "polish-3": 780,     // 13 hours (3-Step Restoration)
  
  // Ceramic Coating
  "ceramic-lite": 300, // 5 hours
  "ceramic-pro": 480,  // 8 hours (1 day estimate)
  "ceramic-elite": 720,// 12 hours (multi-day)
  
  // Boat Detailing
  "boat-basic": 150,   // 2.5 hours
  "boat-full": 300,    // 5 hours
  
  // RV Detailing
  "rv-basic": 210,     // 3.5 hours
  "rv-full": 420,      // 7 hours
  
  // Aircraft Detailing
  "aircraft-basic": 210, // 3.5 hours
  "aircraft-full": 390,  // 6.5 hours
};

// Default duration if package not found (2 hours 15 minutes)
export const DEFAULT_DURATION = 135;

// ============= UTILITY FUNCTIONS =============

/**
 * Gets the duration for a package including buffer time
 */
export function getPackageDuration(packageSlug: string): number {
  return PACKAGE_DURATIONS[packageSlug] || DEFAULT_DURATION;
}

/**
 * Gets the total blocked time (service duration + buffer)
 */
export function getTotalBlockedTime(packageSlug: string): number {
  return getPackageDuration(packageSlug) + BUFFER_MINUTES;
}

/**
 * Converts time string to minutes from midnight
 */
export function timeToMinutes(time: string): number {
  return parseTimeToMinutes(time) ?? 0;
}

/**
 * Converts minutes from midnight to time string
 */
export function minutesToTime(minutes: number, format12h = true): string {
  return format12h ? minutesTo12h(minutes) : minutesToDbTime(minutes);
}

/**
 * Gets the start of working hours in minutes from midnight
 */
export function getWorkingStartMinutes(config?: SchedulingConfig): number {
  const h = config?.startHour ?? WORKING_HOURS.START_HOUR;
  const m = config?.startMinute ?? WORKING_HOURS.START_MINUTE;
  return h * 60 + m;
}

/**
 * Gets the end of working hours in minutes from midnight
 */
export function getWorkingEndMinutes(config?: SchedulingConfig): number {
  const h = config?.endHour ?? WORKING_HOURS.END_HOUR;
  const m = config?.endMinute ?? WORKING_HOURS.END_MINUTE;
  return h * 60 + m;
}

/**
 * Checks if a time slot is valid for a given service duration
 */
export function isSlotValid(slotMinutes: number, serviceDuration: number, config?: SchedulingConfig): boolean {
  const workStart = getWorkingStartMinutes(config);
  const workEnd = getWorkingEndMinutes(config);
  
  const latest = config?.latestStartMinutes ?? LATEST_START_MINUTES;
  if (slotMinutes < workStart) return false;
  if (slotMinutes > latest) return false;
  if (slotMinutes + serviceDuration > workEnd) return false;
  
  return true;
}

/**
 * Generates all possible time slots for a given date and service
 */
export function generateTimeSlots(
  serviceDuration: number,
  existingBookings: Array<{
    scheduled_time: string;
    duration_minutes: number | null;
  }> = [],
  config?: SchedulingConfig,
  options?: { dateStr?: string; allowOutsideHours?: boolean }
): string[] {
  const slots: string[] = [];
  const workStart = options?.allowOutsideHours ? 0 : getWorkingStartMinutes(config);
  const workEnd = options?.allowOutsideHours ? 24 * 60 - 1 : getWorkingEndMinutes(config);
  const interval = config?.slotInterval ?? SLOT_INTERVAL;
  const buffer = config?.bufferMinutes ?? BUFFER_MINUTES;
  const defaultDur = config?.defaultDuration ?? DEFAULT_DURATION;
  
  // Owner scheduling (allowOutsideHours) is unrestricted: every start of the day,
  // including past times today and times that overlap other appointments.
  const unrestricted = options?.allowOutsideHours === true;

  // Hide past times when generating slots for the current business day
  const minMinutes =
    !unrestricted && options?.dateStr && isBusinessToday(options.dateStr) ? businessNowMinutes() : -1;

  for (let minutes = workStart; minutes <= workEnd; minutes += interval) {
    if (!options?.allowOutsideHours && !isSlotValid(minutes, serviceDuration, config)) continue;
    if (minutes < minMinutes) continue;
    
    const capacity = Math.max(1, config?.capacity ?? 1);
    const isAvailable = unrestricted ||
      countOverlaps(minutes, minutes + serviceDuration + buffer, existingBookings, buffer, defaultDur) < capacity;

    if (isAvailable) {
      // Canonical 24-hour value — UI formats it for display with formatTime12h()
      slots.push(minutesToDbTime(minutes));
    }
  }
  
  return slots;
}

/**
 * How many other appointments a start time overlaps (duration only, no buffer).
 * Used for the owner's non-blocking "Overlaps with N other appointments" notice.
 */
export function countOverlappingAppointments(
  time: string,
  serviceDuration: number,
  existingBookings: Array<{ scheduled_time: string; duration_minutes: number | null; id?: string }>,
  config?: SchedulingConfig,
  excludeBookingId?: string,
): number {
  const start = parseTimeToMinutes(time);
  if (start === null) return 0;
  const defaultDur = config?.defaultDuration ?? DEFAULT_DURATION;
  return countOverlaps(start, start + serviceDuration, existingBookings, 0, defaultDur, excludeBookingId);
}

/** Parse an owner-typed time such as "7:15 AM", "10:45 pm" or "22:45" into "HH:MM"; null when invalid. */
export function parseExactTime(input: string): string | null {
  const value = String(input || "").trim().replace(/^(\d{1,2})\s*([AaPp])\.?[Mm]\.?$/, "$1:00 $2m");
  const strict = /^(\d{1,2}):(\d{2})\s*([AaPp]\.?[Mm]\.?)?$/.exec(value);
  if (!strict) return null;
  const hour = Number(strict[1]);
  if (strict[3] ? hour < 1 || hour > 12 : hour > 23) return null;
  const minutes = parseTimeToMinutes(value);
  return minutes === null || minutes < 0 || minutes > 1439 ? null : minutesToDbTime(minutes);
}

/**
 * Public booking calendar: drop start times the server reports as full.
 * The server (get_full_start_times) owns the overlap/capacity check so the
 * browser never receives other customers' appointment rows.
 */
export function removeFullStartTimes(
  slots: string[],
  fullStartMinutes: Array<number | null | undefined>,
): string[] {
  const full = new Set(fullStartMinutes.filter((m): m is number => typeof m === "number"));
  return slots.filter((slot) => !full.has(timeToMinutes(slot)));
}

/**
 * Validates if a booking can be made at the specified time
 */
export function validateBookingTime(
  scheduledTime: string,
  serviceDuration: number,
  existingBookings: Array<{
    scheduled_time: string;
    duration_minutes: number | null;
    id?: string;
  }> = [],
  excludeBookingId?: string,
  config?: SchedulingConfig
): { valid: boolean; error?: string } {
  const slotMinutes = timeToMinutes(scheduledTime);
  const workStart = getWorkingStartMinutes(config);
  const workEnd = getWorkingEndMinutes(config);
  const buffer = config?.bufferMinutes ?? BUFFER_MINUTES;
  const defaultDur = config?.defaultDuration ?? DEFAULT_DURATION;
  
  if (slotMinutes < workStart) {
    return {
      valid: false,
      error: `Appointments cannot start before ${minutesToTime(workStart)}`,
    };
  }
  
  const latest = config?.latestStartMinutes ?? LATEST_START_MINUTES;
  if (slotMinutes > latest) {
    return { valid: false, error: `The latest start time is ${minutesToTime(latest)}.` };
  }

  if (slotMinutes + serviceDuration > workEnd) {
    return {
      valid: false,
      error: `This service would end after ${minutesToTime(workEnd)}. Please choose an earlier time.`,
    };
  }
  
  const capacity = Math.max(1, config?.capacity ?? 1);
  if (countOverlaps(slotMinutes, slotMinutes + serviceDuration + buffer, existingBookings, buffer, defaultDur, excludeBookingId) >= capacity) {
    return {
      valid: false,
      error: "All of our technicians are booked at this time. Please choose a different time.",
    };
  }

  return { valid: true };
}

/**
 * Formats duration for display
 */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  
  if (hours === 0) {
    return `${mins} min`;
  } else if (mins === 0) {
    return hours === 1 ? "1 hour" : `${hours} hours`;
  } else {
    return `${hours}h ${mins}m`;
  }
}

/**
 * Gets display-friendly working hours
 */
export function getWorkingHoursDisplay(config?: SchedulingConfig): string {
  const start = getWorkingStartMinutes(config);
  const end = getWorkingEndMinutes(config);
  return `${minutesToTime(start)} - ${minutesToTime(end)}`;
}
