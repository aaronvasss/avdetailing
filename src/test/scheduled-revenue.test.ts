import { describe, expect, it } from 'vitest';
import { countsAsRevenue, revenueSplit, revenueStage } from '@/lib/scheduled-revenue';

// Noon Central on Tuesday Dec 22, 2026.
const now = new Date('2026-12-22T18:00:00Z');
const job = (over: Record<string, unknown> = {}) => ({
  scheduled_date: '2026-12-21', scheduled_time: '09:00:00', status: 'confirmed', payment_status: 'unpaid', total_price: 100, tip_amount: 0, ...over,
});

describe('scheduled revenue rule', () => {
  it.each(['expired', 'failed'])('excludes %s payments regardless of booking status or payment method', payment_status => {
    for (const status of ['confirmed', 'completed']) {
      for (const payment_method of ['online', 'in_person', null]) {
        expect(revenueSplit([job({ status, payment_status, payment_method })], undefined, undefined, now))
          .toEqual({ total: 0, completed: 0, upcoming: 0, jobs: 0 });
      }
    }
  });

  it('excludes online pending checkouts more than two hours after creation, not appointment time', () => {
    const booking = job({ payment_status: 'pending', payment_method: 'online', created_at: '2026-12-22T15:59:59Z' });
    const original = { ...booking };
    expect(revenueSplit([booking], undefined, undefined, now).total).toBe(0);
    expect(revenueSplit([{ ...booking, scheduled_date: '2026-12-28' }], undefined, undefined, now).total).toBe(0);
    expect(booking).toEqual(original);
  });

  it.each(['2026-12-22T16:00:00Z', '2026-12-22T16:00:01Z'])('keeps online pending checkout created at %s (at most two hours old)', created_at => {
    expect(revenueSplit([job({ payment_status: 'pending', payment_method: 'online', created_at })], undefined, undefined, now).total).toBe(100);
  });

  it('keeps old non-online pending and online unpaid bookings', () => {
    const created_at = '2025-01-01T00:00:00Z';
    for (const payment_method of ['in_person', null]) {
      expect(countsAsRevenue(job({ payment_status: 'pending', payment_method, created_at }), now)).toBe(true);
    }
    expect(countsAsRevenue(job({ payment_status: 'unpaid', payment_method: 'online', created_at }), now)).toBe(true);
  });

  it('does not infer stale checkout age from missing or invalid creation time', () => {
    for (const created_at of [null, 'invalid']) {
      expect(countsAsRevenue(job({ payment_status: 'pending', payment_method: 'online', created_at }), now)).toBe(true);
    }
  });

  it('keeps completed plus upcoming equal to total after checkout exclusions', () => {
    const split = revenueSplit([
      job({ total_price: 150, tip_amount: 50 }),
      job({ scheduled_date: '2026-12-28', total_price: 75 }),
      job({ payment_status: 'expired', total_price: 900 }),
      job({ payment_status: 'failed', total_price: 800 }),
      job({ payment_status: 'pending', payment_method: 'online', created_at: '2026-12-22T15:00:00Z', total_price: 700 }),
    ], undefined, undefined, now);
    expect(split).toEqual({ completed: 150, upcoming: 75, total: 225, jobs: 2 });
  });

  it('removes a cancelled job', () => {
    expect(revenueSplit([job(), job({ status: 'cancelled', total_price: 900 })], undefined, undefined, now).total).toBe(100);
  });

  it('removes a no-show job', () => {
    expect(revenueSplit([job(), job({ status: 'no_show', total_price: 900 })], undefined, undefined, now).total).toBe(100);
  });

  it('brings a job back when it is restored', () => {
    const booking = job({ total_price: 250 });
    const total = () => revenueSplit([booking], undefined, undefined, now).total;
    expect(total()).toBe(250);
    booking.status = 'cancelled';
    expect(total()).toBe(0);
    booking.status = 'confirmed';
    expect(total()).toBe(250);
    booking.status = 'no_show';
    expect(total()).toBe(0);
    booking.status = 'completed';
    expect(total()).toBe(250);
  });

  it('counts an unpaid scheduled job the same as a paid one', () => {
    for (const payment_status of ['unpaid', 'paid', 'in_person', null]) {
      expect(revenueSplit([job({ payment_status, total_price: 180.5 })], undefined, undefined, now).total).toBe(180.5);
    }
    for (const status of ['pending', 'confirmed', 'in_progress', 'completed']) expect(countsAsRevenue({ status }, now)).toBe(true);
  });

  it('never adds tips to revenue', () => {
    expect(revenueSplit([job({ total_price: 300, tip_amount: 60 })], undefined, undefined, now)).toMatchObject({ total: 300, completed: 300 });
  });

  it('splits into completed and upcoming, and the two add up to the total', () => {
    const split = revenueSplit([
      job({ total_price: 100.1 }),                                                      // yesterday: already happened
      job({ scheduled_date: '2026-12-22', scheduled_time: '08:00:00', total_price: 50.2 }),  // earlier today
      job({ scheduled_date: '2026-12-22', scheduled_time: '15:00:00', total_price: 70.3 }),  // later today
      job({ scheduled_date: '2026-12-28', total_price: 400 }),                           // next week
      job({ scheduled_date: '2026-12-28', status: 'completed', total_price: 25 }),       // marked completed early
      job({ scheduled_date: '2026-12-29', status: 'cancelled', total_price: 999 }),
    ], undefined, undefined, now);
    expect(split).toEqual({ completed: 175.3, upcoming: 470.3, total: 645.6, jobs: 5 });
    expect(Math.round((split.completed + split.upcoming) * 100)).toBe(Math.round(split.total * 100));
  });

  it('uses the Central appointment date and time, not the viewer zone', () => {
    // 11:30 PM Central on Dec 22 is already Dec 23 in UTC.
    const late = new Date('2026-12-23T05:30:00Z');
    expect(revenueStage(job({ scheduled_date: '2026-12-22', scheduled_time: '23:45:00' }), late)).toBe('upcoming');
    expect(revenueStage(job({ scheduled_date: '2026-12-22', scheduled_time: '23:15:00' }), late)).toBe('completed');
    expect(revenueSplit([job({ scheduled_date: '2026-12-22' }), job({ scheduled_date: '2026-12-23' })], '2026-12-22', '2026-12-22', late).total).toBe(100);
  });
});
