import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { generateTimeSlots, removeFullStartTimes } from "@/lib/scheduling";

const config = {
  startHour: 6, startMinute: 0, endHour: 20, endMinute: 0,
  bufferMinutes: 30, defaultDuration: 135, slotInterval: 30,
  latestStartMinutes: 18 * 60, capacity: 1,
};

/** Mirrors the overlap rule in public.get_full_start_times. */
function serverFullStarts(
  duration: number,
  bookings: Array<{ scheduled_time: string; duration_minutes: number | null }>,
  capacity: number,
): number[] {
  const out: number[] = [];
  for (let m = 360; m <= 1200; m += 30) {
    const n = bookings.filter((b) => {
      const [h, mi] = b.scheduled_time.split(":").map(Number);
      const bs = h * 60 + mi;
      const be = bs + (b.duration_minutes || 135) + 30;
      return m < be && m + duration + 30 > bs;
    }).length;
    if (n >= capacity) out.push(m);
  }
  return out;
}

describe("public booking calendar availability", () => {
  it("removes exactly the start times the server reports as full", () => {
    const all = generateTimeSlots(105, [], config, { dateStr: "2099-01-05" });
    const open = removeFullStartTimes(all, [9 * 60, 9 * 60 + 30, null]);
    expect(open).not.toContain("09:00");
    expect(open).not.toContain("09:30");
    expect(open).toContain("10:00");
    expect(open.length).toBe(all.length - 2);
  });

  it("gives the same open times as the previous in-browser overlap check", () => {
    const bookings = [
      { scheduled_time: "09:00:00", duration_minutes: 140 },
      { scheduled_time: "13:15:00", duration_minutes: null },
      { scheduled_time: "13:30:00", duration_minutes: 45 },
    ];
    for (const capacity of [1, 2]) {
      for (const duration of [45, 105, 180, 300]) {
        const cfg = { ...config, capacity };
        const before = generateTimeSlots(duration, bookings, cfg, { dateStr: "2099-01-05" });
        const after = removeFullStartTimes(
          generateTimeSlots(duration, [], cfg, { dateStr: "2099-01-05" }),
          serverFullStarts(duration, bookings, capacity),
        );
        expect(after).toEqual(before);
      }
    }
  });

  it("the booking page no longer reads other customers' appointment rows", () => {
    const page = readFileSync("src/pages/BookingPage.tsx", "utf8");
    expect(page).not.toContain("get_day_bookings");
    expect(page).toContain("get_full_start_times");
  });
});
