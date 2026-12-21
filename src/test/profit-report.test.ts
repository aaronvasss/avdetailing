import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import {
  buildProfitJobs, goalProgress, groupProfit, inPeriod, monthKey, monthsLeftInYear, profitCsv, profitDataHealth,
  profitPeriod, profitTotals, vehicleGroup, type ProfitBookingRow, type ProfitContext,
} from '@/lib/profit-report';

const row = (over: Partial<ProfitBookingRow>): ProfitBookingRow => ({
  id: 'a', scheduled_date: '2027-03-10', status: 'completed', payment_status: 'paid', total_price: 300, subtotal: 300, service_id: 'full',
  vehicle_type: 'sedan', assigned_worker_id: 'alex', worker_pay_rate: null, actual_duration_minutes: 120, duration_minutes: 180,
  guest_name: 'Bob Smith', services: { name: 'Full Detail', category: 'car' }, booking_add_ons: [], ...over,
});
const ctx: ProfitContext = {
  packages: [], productCosts: [{ item_type: 'service', item_id: 'full', product_cost: 25 }],
  travel: { travel_mode: 'flat', travel_flat_amount: 10, travel_rate_per_mile: null },
  bookingCosts: { a: { travel_miles: null, extra_expense: 5 } },
  workerProfiles: { alex: { pay_rate: 20 } }, workerNames: { alex: 'Alex Vasquez' },
};
// a: paid, all costs known: 300 − (40 labor + 25 product + 10 travel + 5 extra) = 220
// b: paid, no job time logged: labor estimated from 90 scheduled minutes = 30 → 200 − 65 = 135
// c: paid RV, service has no product cost: 500 − (40 + 10) = 450, flagged "Cost missing"
// d: completed but still marked unpaid; e: cancelled; f: confirmed and unpaid (not done yet)
const rows = [
  row({ id: 'a' }),
  row({ id: 'b', scheduled_date: '2027-03-20', total_price: 200, vehicle_type: 'Truck', actual_duration_minutes: null, duration_minutes: 90 }),
  row({ id: 'c', scheduled_date: '2027-04-02', total_price: 500, service_id: 'rv', vehicle_type: null, services: { name: 'RV Detailing', category: 'rv' } }),
  row({ id: 'd', scheduled_date: '2027-03-25', total_price: 1000, payment_status: 'unpaid' }),
  row({ id: 'e', status: 'cancelled' }),
  row({ id: 'f', status: 'confirmed', payment_status: 'unpaid' }),
];
const jobs = buildProfitJobs(rows, ctx);

describe('profit totals', () => {
  it('adds paid revenue, costs, profit and margin for a small set of jobs', () => {
    expect(profitTotals(jobs)).toEqual({ jobs: 3, revenue: 1000, costs: 195, profit: 805, margin: 80.5, estimated: 1, costMissing: 1 });
  });

  it('leaves unpaid, cancelled and not-yet-done jobs out of revenue, costs and profit', () => {
    expect(jobs.map(j => j.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(profitTotals(jobs.filter(j => j.id === 'd'))).toEqual({ jobs: 0, revenue: 0, costs: 0, profit: 0, margin: null, estimated: 0, costMissing: 0 });
  });

  it('counts the unpaid completed job in data health', () => {
    const health = profitDataHealth(jobs, ctx.travel);
    expect(health.completedUnpaid.map(j => j.id)).toEqual(['d']);
    expect(health.estimatedLabor.map(j => j.id)).toEqual(['b']);
    expect(health.missingProduct.map(j => j.id)).toEqual(['c']);
    expect(health.travelSet).toBe(true);
    expect(profitDataHealth(jobs, { travel_mode: 'flat', travel_flat_amount: null, travel_rate_per_mile: null }).travelSet).toBe(false);
    expect(profitDataHealth(jobs, { travel_mode: 'flat', travel_flat_amount: 0, travel_rate_per_mile: null }).travelSet).toBe(true);
  });

  it('flags a missing cost instead of treating it as $0', () => {
    const rv = jobs.find(j => j.id === 'c')!;
    expect(rv.result.missing).toEqual(['Product cost for the service']);
    const group = groupProfit(jobs, j => j.service).find(g => g.key === 'RV Detailing')!;
    expect(group).toMatchObject({ jobs: 1, revenue: 500, costs: 50, profit: 450, costMissing: 1 });
    const unset = buildProfitJobs([row({ id: 'a' })], { ...ctx, productCosts: [], travel: { travel_mode: 'flat', travel_flat_amount: null, travel_rate_per_mile: null } });
    expect(profitTotals(unset)).toMatchObject({ costs: 45, costMissing: 1 });
    expect(unset[0].result.missing).toEqual(['Product cost for the service', 'Travel cost']);
    const zero = buildProfitJobs([row({ id: 'a' })], { ...ctx, productCosts: [{ item_type: 'service', item_id: 'full', product_cost: 0 }] });
    expect(profitTotals(zero)).toMatchObject({ costs: 55, costMissing: 0 });
  });

  it('marks labor from scheduled time as estimated', () => {
    expect(jobs.find(j => j.id === 'b')!.result).toMatchObject({ laborCost: 30, laborEstimated: true });
    expect(jobs.find(j => j.id === 'a')!.result.laborEstimated).toBe(false);
  });

  it('breaks down by month, vehicle type and worker', () => {
    expect(groupProfit(jobs, monthKey, 'key').map(g => [g.key, g.jobs, g.revenue, g.profit])).toEqual([['2027-03', 2, 500, 355], ['2027-04', 1, 500, 450]]);
    expect(groupProfit(jobs, j => j.vehicle).map(g => g.key).sort()).toEqual(['Car', 'RV', 'Truck']);
    expect(groupProfit(jobs, j => j.worker)).toEqual([expect.objectContaining({ key: 'Alex Vasquez', jobs: 3, revenue: 1000 })]);
    expect(inPeriod(jobs, '2027-03-01', '2027-03-31').map(j => j.id)).toEqual(['a', 'b', 'd']);
  });

  it('groups vehicle types without guessing', () => {
    const v = (vehicle_type: string | null, category = 'car') => vehicleGroup({ vehicle_type, services: { name: '', category } });
    expect([v('suv-5'), v('SUV (8 seats / 3-row)'), v('Truck'), v('Car (Sedan / Coupe)'), v('sedan'), v(null, 'boat'), v(null, 'aircraft'), v('rv', 'rv'), v(null), v('ceramic', 'coating')])
      .toEqual(['SUV', 'SUV', 'Truck', 'Car', 'Car', 'Boat', 'Aircraft', 'RV', 'Not recorded', 'Not recorded']);
  });
});

describe('2027 goal pace', () => {
  it('counts the months left through Dec 31', () => {
    expect(monthsLeftInYear('2027-01-01')).toBe(12);
    expect(monthsLeftInYear('2027-07-01')).toBe(6);
    expect(monthsLeftInYear('2027-12-31')).toBeCloseTo(1 / 31, 10);
    expect(monthsLeftInYear('2027-04-16')).toBe(8.5);
  });

  it('works out progress and the monthly pace still needed for each target', () => {
    expect(goalProgress(2027, { revenue: 50000, profit: 20000 }, '2027-07-01')).toEqual({
      revenue: { actual: 50000, target: 350000, percent: 14.3, remaining: 300000, monthlyPace: 50000 },
      profit: { actual: 20000, target: 200000, percent: 10, remaining: 180000, monthlyPace: 30000 },
    });
    expect(goalProgress(2027, { revenue: 0, profit: 0 }, '2027-01-01')!.revenue.monthlyPace).toBe(29166.67);
  });

  it('needs no pace once a target is reached and never shows more than 100%', () => {
    expect(goalProgress(2027, { revenue: 360000, profit: -500 }, '2027-11-15')).toMatchObject({
      revenue: { percent: 100, remaining: 0, monthlyPace: 0 }, profit: { percent: 0, remaining: 200500 },
    });
  });

  it('has no targets for other years', () => {
    expect(goalProgress(2026, { revenue: 1000, profit: 500 }, '2026-12-21')).toBeNull();
    expect(goalProgress(2028, { revenue: 1000, profit: 500 }, '2028-02-01')).toBeNull();
  });
});

describe('periods use Central Time', () => {
  // 04:30 UTC on Jan 1 2027 is still Dec 31 2026 in Chicago.
  const now = new Date('2027-01-01T04:30:00Z');
  it('this month, last month and year to date', () => {
    expect(profitPeriod('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(profitPeriod('last-month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(profitPeriod('ytd', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(profitPeriod('last-month', new Date('2027-01-15T18:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('uses a valid custom range and falls back to this month otherwise', () => {
    expect(profitPeriod('custom', now, { from: '2026-02-01', to: '2026-02-28' })).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(profitPeriod('custom', now, { from: '2026-03-01', to: '2026-02-01' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(profitPeriod('custom', now, { from: 'nope', to: '' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('CSV export', () => {
  const csv = profitCsv({ from: '2027-03-01', to: '2027-04-30' }, [...jobs.slice(0, 3), ...buildProfitJobs([row({ id: 'z', guest_name: '=HYPERLINK("x")', payment_status: 'unpaid' })], ctx)]);
  it('exports the totals, each breakdown and every job with its flags', () => {
    expect(csv).toContain('"All paid jobs","3","1000.00","195.00","805.00","80.5","1","1"');
    for (const title of ['By month', 'By service', 'By vehicle type', 'By worker']) expect(csv).toContain(`"${title}"`);
    expect(csv).toContain('"March 2027","2","500.00","145.00","355.00","71.0","1","0"');
    expect(csv).toContain('"Product cost for the service"');
  });
  it('leaves profit empty for an unpaid job and neutralizes spreadsheet formulas', () => {
    const line = csv.split('\n').find(l => l.includes('HYPERLINK'))!;
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
    expect(line).toContain('"No","0.00","40.00","No","25.00","10.00","0.00",""');
  });
});
