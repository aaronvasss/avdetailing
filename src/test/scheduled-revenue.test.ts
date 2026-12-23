import { describe, expect, it } from 'vitest';
import { countsAsRevenue, revenueSplit, revenueStage } from '@/lib/scheduled-revenue';

// Noon Central on Tuesday Dec 22, 2026.
const now = new Date('2026-12-22T18:00:00Z');
const job = (over: Record<string, unknown> = {}) => ({
  scheduled_date: '2026-12-21', scheduled_time: '09:00:00', status: 'confirmed', payment_status: 'unpaid', total_price: 100, tip_amount: 0, ...over,
});

describe('scheduled revenue rule', () => {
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
    for (const status of ['pending', 'confirmed', 'in_progress', 'completed']) expect(countsAsRevenue(status)).toBe(true);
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
