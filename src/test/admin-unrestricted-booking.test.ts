import { describe, it, expect, vi, afterEach } from "vitest";
import { generateTimeSlots, parseExactTime, countOverlappingAppointments } from "@/lib/scheduling";
import { bookingScheduleProblem, canOverrideBookingHours, shouldSkipBookingNotifications } from "../../supabase/functions/_shared/admin-booking-hours";
import { rescheduleProblem } from "../../supabase/functions/_shared/reschedule-rules";
import { createRescheduleHandler } from "../../supabase/functions/reschedule-booking/handler";
import { createManageHandler } from "../../supabase/functions/manage-booking/handler";

const settings = { open: 360, close: 1200, latest: 1080, buffer: 30, defaultDuration: 135, capacity: 1 };
// "Now" is 2:00 PM Central on Dec 21, 2026 (CST = UTC-6).
const now = new Date("2026-12-21T20:00:00Z");
const today = "2026-12-21";
const tomorrow = "2026-12-22";
const full = [{ scheduled_time: "10:00:00", duration_minutes: 135 }];

const cases = [
  { name: "11:30 PM", date: tomorrow, time: "23:30:00", blocked: false, dayBookings: [], customerError: /outside our booking hours/ },
  { name: "5:00 AM", date: tomorrow, time: "05:00:00", blocked: false, dayBookings: [], customerError: /outside our booking hours/ },
  { name: "a blocked date", date: tomorrow, time: "10:00:00", blocked: true, dayBookings: [], customerError: /unavailable/ },
  { name: "a past time today", date: today, time: "09:00:00", blocked: false, dayBookings: [], customerError: /already passed/ },
  { name: "an overlap at full capacity", date: tomorrow, time: "10:00:00", blocked: false, dayBookings: full, customerError: /technicians are booked/ },
];

describe("owner booking is unrestricted; customers keep every rule", () => {
  const admin = { canOverrideHours: canOverrideBookingHours(["admin"], true), isStaff: true };
  const customer = { canOverrideHours: canOverrideBookingHours(["customer"], true), isStaff: false };

  it.each(cases)("admin can create at $name", (c) => {
    expect(bookingScheduleProblem({ ...admin, date: c.date, time: c.time, duration: 135, now, settings, blocked: c.blocked, dayBookings: c.dayBookings })).toBeNull();
  });
  it.each(cases)("customer is rejected at $name, even when sending the override flag", (c) => {
    expect(bookingScheduleProblem({ ...customer, date: c.date, time: c.time, duration: 135, now, settings, blocked: c.blocked, dayBookings: c.dayBookings })).toMatch(c.customerError);
  });
  it("signed-out visitors and non-admin staff cannot use the override", () => {
    expect(bookingScheduleProblem({ canOverrideHours: false, isStaff: false, date: tomorrow, time: "23:30:00", duration: 135, now, settings, blocked: false, dayBookings: [] })).toMatch(/outside/);
    expect(bookingScheduleProblem({ canOverrideHours: canOverrideBookingHours(["staff"], true), isStaff: true, date: tomorrow, time: "23:30:00", duration: 135, now, settings, blocked: false, dayBookings: [] })).toMatch(/outside/);
  });
  it("an admin without the explicit internal-form opt-in keeps business hours", () => {
    expect(bookingScheduleProblem({ canOverrideHours: canOverrideBookingHours(["admin"], undefined), isStaff: true, date: tomorrow, time: "23:30:00", duration: 135, now, settings, blocked: false, dayBookings: [] })).toMatch(/outside/);
  });
  it("a customer can still book an open slot inside hours", () => {
    expect(bookingScheduleProblem({ ...customer, date: tomorrow, time: "13:00:00", duration: 135, now, settings, blocked: false, dayBookings: [] })).toBeNull();
  });
});

describe("notifications for owner bookings", () => {
  it("sends for future starts, including later today and late night", () => {
    expect(shouldSkipBookingNotifications(true, today, "15:00:00", now)).toBe(false);
    expect(shouldSkipBookingNotifications(true, today, "23:30:00", now)).toBe(false);
    expect(shouldSkipBookingNotifications(true, tomorrow, "00:15:00", now)).toBe(false);
  });
  it("late-night Central starts are judged in Central Time, not by the UTC date", () => {
    // 11:30 PM Central on Dec 21 is already Dec 22 in UTC; at 11:00 PM Central it is still upcoming.
    expect(shouldSkipBookingNotifications(true, today, "23:30:00", new Date("2026-12-22T05:00:00Z"))).toBe(false);
    expect(shouldSkipBookingNotifications(true, today, "23:30:00", new Date("2026-12-22T05:31:00Z"))).toBe(true);
  });
  it("stays silent only for internal records whose start already passed", () => {
    expect(shouldSkipBookingNotifications(true, today, "09:00:00", now)).toBe(true);
    expect(shouldSkipBookingNotifications(true, "2026-12-01", "10:00:00", now)).toBe(true);
    expect(shouldSkipBookingNotifications(false, "2026-12-01", "10:00:00", now)).toBe(false);
  });
});

describe("owner time picker", () => {
  afterEach(() => vi.useRealTimers());
  const cfg = { startHour: 6, startMinute: 0, endHour: 20, endMinute: 0, bufferMinutes: 30, defaultDuration: 135, slotInterval: 30, latestStartMinutes: 1080, capacity: 1 };
  it("shows every start of the day, including past times today and overlapping ones", () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const owner = generateTimeSlots(135, full, cfg, { dateStr: today, allowOutsideHours: true });
    expect(owner[0]).toBe("00:00");
    expect(owner).toEqual(expect.arrayContaining(["05:00", "09:00", "10:00", "23:30"]));
    const customer = generateTimeSlots(135, full, cfg, { dateStr: today });
    for (const t of ["05:00", "09:00", "10:00", "23:30"]) expect(customer).not.toContain(t);
  });
  it("accepts typed exact times and rejects nonsense", () => {
    expect(parseExactTime("7:15 AM")).toBe("07:15");
    expect(parseExactTime("10:45 pm")).toBe("22:45");
    expect(parseExactTime("12:00 AM")).toBe("00:00");
    expect(parseExactTime("11:59 PM")).toBe("23:59");
    expect(parseExactTime("22:45")).toBe("22:45");
    expect(parseExactTime("7 pm")).toBe("19:00");
    for (const bad of ["", "25:00", "13:00 PM", "7:75 AM", "soon"]) expect(parseExactTime(bad)).toBeNull();
  });
  it("counts overlapping appointments for the non-blocking notice", () => {
    const day = [{ scheduled_time: "10:00:00", duration_minutes: 120 }, { scheduled_time: "11:00:00", duration_minutes: null }, { scheduled_time: "15:00:00", duration_minutes: 60 }];
    expect(countOverlappingAppointments("11:15", 60, day, cfg)).toBe(2);
    expect(countOverlappingAppointments("13:30", 60, day, cfg)).toBe(0);
  });
});

describe("rescheduling", () => {
  const base = { status: "confirmed", newDate: today, newTime: "23:30", duration: 135, todayChicago: today, blocked: true, settings, dayBookings: full };
  it("verified admin may move to any date/time, blocked and overlapping; customers may not", () => {
    expect(rescheduleProblem({ ...base, adminOverride: true })).toBeNull();
    expect(rescheduleProblem({ ...base, adminOverride: true, newTime: "10:00", newDate: "2026-01-05", status: "completed" })).toBeNull();
    expect(rescheduleProblem(base)).not.toBeNull();
    expect(rescheduleProblem({ ...base, adminOverride: true, newTime: "nope" })).toMatch(/valid/);
  });

  function fakeDb(blocked = true) {
    const state = { id: "00000000-0000-4000-8000-000000000201", user_id: "customer", scheduled_date: tomorrow, scheduled_time: "09:00:00", status: "confirmed", updated_at: "r0", duration_minutes: 135, guest_name: "Mock", services: { name: "Car Detailing" }, manage_token: "a".repeat(64) };
    const rpc = vi.fn(async (name: string) => name === "get_booking_capacity" ? { data: 1, error: null } : { data: { changed: false }, error: null });
    const db = { rpc, from(table: string) {
      let update: any = null; const filters: Record<string, string> = {};
      const chain: any = { select: () => chain, neq: () => chain, in: () => chain, limit: () => chain,
        update: (values: any) => { update = values; return chain; },
        eq: (k: string, v: string) => { filters[k] = v; return chain; },
        maybeSingle: async () => ({ data: { ...state }, error: null }),
        then: (resolve: any) => {
          if (update) {
            const match = filters.scheduled_date === state.scheduled_date && filters.scheduled_time === state.scheduled_time;
            if (match) Object.assign(state, update);
            return Promise.resolve({ data: match ? [{ id: state.id }] : [], error: null }).then(resolve);
          }
          const data = table === "blocked_dates" ? (blocked ? [{ id: "b" }] : []) : table === "bookings" ? full : [];
          return Promise.resolve({ data, error: null }).then(resolve);
        } };
      return chain;
    } };
    return { state, db, rpc };
  }
  const body = { bookingId: "00000000-0000-4000-8000-000000000201", expectedDate: tomorrow, expectedTime: "09:00:00", newDate: today, newTime: "23:30:00" };
  const call = (s: ReturnType<typeof fakeDb>, userId: string, isAdmin: boolean) => createRescheduleHandler({
    db: s.db, cors: {}, now: () => now, parse: (b) => b as any, authenticate: async () => userId, isAdmin: async () => isAdmin,
  })(new Request("http://localhost/r", { method: "POST", headers: { Authorization: "Bearer mock" }, body: JSON.stringify({ ...body, adminOverride: true }) }));

  it("server-verified admin moves another customer's appointment to tonight on a blocked, full day", async () => {
    const s = fakeDb();
    expect((await call(s, "owner", true)).status).toBe(200);
    expect(s.state).toMatchObject({ scheduled_date: today, scheduled_time: "23:30:00" });
  });
  it("the customer is refused the same move and a stranger cannot see the appointment", async () => {
    const s = fakeDb();
    expect((await call(s, "customer", false)).status).toBe(409);
    expect((await call(s, "stranger", false)).status).toBe(404);
    expect(s.state).toMatchObject({ scheduled_date: tomorrow, scheduled_time: "09:00:00" });
  });
  it("availability list: admin gets the whole day, the customer only bookable times", async () => {
    const slotsFor = async (uid: string, isAdmin: boolean) => {
      const s = fakeDb(false);
      const res = await createManageHandler({ db: s.db, cors: {}, now: () => now, authenticate: async () => uid, isAdmin: async () => isAdmin })(
        new Request("http://localhost/m", { method: "POST", headers: { Authorization: "Bearer mock" }, body: JSON.stringify({ bookingId: body.bookingId, action: "slots", date: "2026-12-23" }) }));
      return (await res.json()).slots as string[];
    };
    const owner = await slotsFor("owner", true);
    expect(owner).toHaveLength(48);
    expect(owner).toEqual(expect.arrayContaining(["00:00", "10:00", "23:30"]));
    const customer = await slotsFor("customer", false);
    expect(customer).not.toContain("23:30");
    expect(customer).not.toContain("10:00");
    expect(customer).toContain("14:00");
  });
});
