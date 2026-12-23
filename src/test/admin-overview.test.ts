import { describe, it, expect } from 'vitest';
import { revenueSplit } from '@/lib/scheduled-revenue';
import { overviewPeriods, overviewMonthTips, overviewCustomerCount, readOverviewRows } from '@/lib/admin-overview';

describe('admin Overview numbers', () => {
  const booking = (scheduled_date: string, total_price: number, payment_status = 'paid', status = 'completed') =>
    ({ scheduled_date, total_price, payment_status, status, tip_amount: 50 });

  it('uses the Central day and Monday week when UTC is already Monday next month', () => {
    expect(overviewPeriods(new Date('2026-06-01T04:00:00Z'))).toEqual({
      today: '2026-05-31', weekStart: '2026-05-25', weekEnd: '2026-05-31', monthStart: '2026-05-01', monthEnd: '2026-05-31',
      monthStartInstant: '2026-05-01T05:00:00.000Z', tomorrowInstant: '2026-06-01T05:00:00.000Z',
    });
  });
  it('uses winter Central offsets and handles the year boundary', () => {
    expect(overviewPeriods(new Date('2027-01-01T05:00:00Z'))).toMatchObject({
      today: '2026-12-31', monthStart: '2026-12-01', monthEnd: '2026-12-31', weekStart: '2026-12-28', weekEnd: '2027-01-03',
      monthStartInstant: '2026-12-01T06:00:00.000Z', tomorrowInstant: '2027-01-01T06:00:00.000Z',
    });
  });
  it('month revenue counts every scheduled job this month whatever its payment status, never tips, cancelled jobs or other months', () => {
    const now = new Date('2026-12-20T18:00:00Z');
    expect(revenueSplit([
      booking('2026-11-30', 999), booking('2026-12-01', 140.25), booking('2026-12-20', 200, 'completed'),
      booking('2026-12-20', 800, 'unpaid'), booking('2026-12-20', 900, 'paid', 'cancelled'), booking('2026-12-20', 700, 'unpaid', 'no_show'),
      booking('2026-12-28', 1000, 'unpaid', 'confirmed'), booking('2027-01-01', 5000),
    ], '2026-12-01', overviewPeriods(now).monthEnd, now)).toEqual({ completed: 1140.25, upcoming: 1000, total: 2140.25, jobs: 4 });
  });
  it('Today and This Week revenue classify date-only bookings without UTC shifts', () => {
    const bookings = [booking('2026-12-20', 10), booking('2026-12-21', 20), booking('2026-12-27', 30), booking('2026-12-28', 40)];
    expect(revenueSplit(bookings, '2026-12-21', '2026-12-21').total).toBe(20);
    expect(revenueSplit(bookings, '2026-12-21', '2026-12-27').total).toBe(50);
  });
  it('counts a tip stored in both sources only once and keeps manual-only tips', () => {
    expect(overviewMonthTips([{ booking_id: 'both', amount_cents: 2500, created_at: '2026-12-10T18:00:00Z' }], [
      { id: 'both', scheduled_date: '2026-12-10', tip_amount: 25 },
      { id: 'manual', scheduled_date: '2026-12-11', tip_amount: 10 },
      { id: 'old', scheduled_date: '2026-11-30', tip_amount: 500 },
    ], new Set(), '2026-12-01', '2026-12-20')).toBe(35);
  });
  it('prefers the paid ledger even if a manual amount differs and does not recount earlier paid tips', () => {
    expect(overviewMonthTips([{ booking_id: 'both', amount_cents: 2000, created_at: '2026-12-10T18:00:00Z' }], [
      { id: 'both', scheduled_date: '2026-12-10', tip_amount: 50 },
      { id: 'earlier-paid', scheduled_date: '2026-12-10', tip_amount: 50 },
    ], new Set(['earlier-paid']), '2026-12-01', '2026-12-20')).toBe(20);
  });
  it('filters paid tip timestamps by Central date at both MTD boundaries', () => {
    const payments = ['2026-12-01T05:59:59Z', '2026-12-01T06:00:00Z', '2026-12-21T05:59:59Z', '2026-12-21T06:00:00Z']
      .map(created_at => ({ booking_id: null, created_at, amount_cents: 1000 }));
    expect(overviewMonthTips(payments, [], new Set(), '2026-12-01', '2026-12-20')).toBe(20);
  });
  it('excludes every employee role even if that user also has a customer role', () => {
    const profiles = ['owner', 'staff', 'manager', 'worker', 'customer', 'no-role'].map(user_id => ({ user_id }));
    const roles = ['admin', 'staff', 'manager', 'worker'].map((role, i) => ({ user_id: profiles[i].user_id, role }));
    roles.push({ user_id: 'staff', role: 'customer' }, { user_id: 'customer', role: 'customer' });
    expect(overviewCustomerCount(profiles, roles)).toBe(2);
  });
  it('reads all matching rows even with a lower server response cap', async () => {
    const source = [1, 2, 3, 4, 5];
    expect(await readOverviewRows(async from => ({ data: source.slice(from, from + 2), error: null }))).toEqual(source);
  });
  it('does not silently turn a failed read into a partial total', async () => {
    await expect(readOverviewRows(async () => ({ data: null, error: { message: 'denied' } }))).rejects.toThrow('denied');
  });
});