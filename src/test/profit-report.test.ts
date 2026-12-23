import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import {
  buildProfitJobs, goalProgress, groupProfit, inPeriod, monthKey, monthsLeftInYear, profitCsv, profitDataHealth,
  profitPeriod, profitTotals, vehicleGroup, laborSummary, type ProfitBookingRow, type ProfitContext,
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
  labor: { technician_hourly_rate: 20, drive_minutes_per_job: 0 }, ownerIds: ['aaron'], workerNames: { alex: 'Alex Vasquez', aaron: 'Aaron Vasquez' },
};
// a: paid, all costs known: 300 − (40 labor + 25 product + 10 travel + 5 extra) = 220
// b: paid, no job time logged: labor estimated from 90 scheduled minutes = 30 → 200 − 65 = 135
// c: paid RV, service has no product cost: 500 − (40 + 10) = 450, flagged "Cost missing"
// d: completed but still marked unpaid: 1000 − 75 = 925, counted like any other job
// e: cancelled; g: no-show; f: confirmed, unpaid and still upcoming on May 5: 300 − 75 = 225
const rows = [
  row({ id: 'a' }),
  row({ id: 'b', scheduled_date: '2027-03-20', total_price: 200, vehicle_type: 'Truck', actual_duration_minutes: null, duration_minutes: 90 }),
  row({ id: 'c', scheduled_date: '2027-04-02', total_price: 500, service_id: 'rv', vehicle_type: null, services: { name: 'RV Detailing', category: 'rv' } }),
  row({ id: 'd', scheduled_date: '2027-03-25', total_price: 1000, payment_status: 'unpaid' }),
  row({ id: 'e', status: 'cancelled' }),
  row({ id: 'f', scheduled_date: '2027-05-05', scheduled_time: '09:00:00', status: 'confirmed', payment_status: 'unpaid' }),
  row({ id: 'g', status: 'no_show' }),
];
// Noon Central on Apr 15, 2027.
const now = new Date('2027-04-15T17:00:00Z');
const jobs = buildProfitJobs(rows, ctx, now);

describe('profit totals', () => {
  it.each(['expired', 'failed', 'pending'])('excludes %s abandoned checkout from revenue, costs, breakdowns, health and CSV', payment_status => {
    const excluded = row({ id: 'abandoned', payment_status, payment_method: 'online', created_at: '2027-04-15T14:59:59Z' });
    const original = { ...excluded };
    const report = buildProfitJobs([row({ id: 'a' }), excluded], ctx, now);
    expect(report.map(j => j.id)).toEqual(['a']);
    expect(profitTotals(report)).toMatchObject({ jobs: 1, revenue: 300, costs: 80, profit: 220 });
    expect(groupProfit(report, j => j.service)).toEqual([expect.objectContaining({ jobs: 1, revenue: 300, costs: 80 })]);
    expect(profitDataHealth(report, ctx.travel).missingProduct).toEqual([]);
    expect(profitCsv({ from: '2027-03-01', to: '2027-04-30' }, report)).toContain('"All scheduled jobs","1","300.00"');
    expect(excluded).toEqual(original);
  });

  it('uses the supplied report clock and keeps exactly-two-hour and non-online pending jobs', () => {
    const fresh = row({ id: 'a', payment_status: 'pending', payment_method: 'online', created_at: '2027-04-15T15:00:00Z' });
    expect(buildProfitJobs([fresh], ctx, now)).toHaveLength(1);
    expect(buildProfitJobs([fresh], ctx, new Date('2027-04-15T17:00:01Z'))).toHaveLength(0);
    expect(buildProfitJobs([{ ...fresh, payment_method: 'in_person', created_at: '2020-01-01T00:00:00Z' }], ctx, now)).toHaveLength(1);
  });

  it('adds revenue, costs, profit and margin for every scheduled job', () => {
    expect(profitTotals(jobs)).toEqual({
      jobs: 5, revenue: 2300, revenueCompleted: 2000, revenueUpcoming: 300, costs: 345, profit: 1955, margin: 85, estimated: 1, costMissing: 1,
    });
  });

  it('counts unpaid and upcoming jobs normally and leaves cancelled and no-show jobs out', () => {
    expect(jobs.map(j => [j.id, j.stage])).toEqual([['a', 'completed'], ['b', 'completed'], ['c', 'completed'], ['d', 'completed'], ['f', 'upcoming']]);
    expect(profitTotals(jobs.filter(j => j.id === 'd'))).toMatchObject({ jobs: 1, revenue: 1000, costs: 75, profit: 925 });
    expect(profitTotals(jobs.filter(j => j.id === 'f'))).toMatchObject({ jobs: 1, revenue: 300, revenueCompleted: 0, revenueUpcoming: 300, costs: 75, profit: 225 });
  });

  it('a cancelled job drops out and comes back when restored', () => {
    const total = (status: string) => profitTotals(buildProfitJobs([row({ id: 'a', status })], ctx, now)).revenue;
    expect([total('confirmed'), total('cancelled'), total('no_show'), total('confirmed')]).toEqual([300, 0, 0, 300]);
  });

  it('no longer reports unpaid jobs in data health', () => {
    const health = profitDataHealth(jobs, ctx.travel);
    expect(health).not.toHaveProperty('completedUnpaid');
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
    expect(groupProfit(jobs, monthKey, 'key').map(g => [g.key, g.jobs, g.revenue, g.profit])).toEqual([['2027-03', 3, 1500, 1280], ['2027-04', 1, 500, 450], ['2027-05', 1, 300, 225]]);
    expect(groupProfit(jobs, j => j.vehicle).map(g => g.key).sort()).toEqual(['Car', 'RV', 'Truck']);
    expect(groupProfit(jobs, j => j.worker)).toEqual([expect.objectContaining({ key: 'Alex Vasquez', jobs: 5, revenue: 2300 })]);
    expect(inPeriod(jobs, '2027-03-01', '2027-03-31').map(j => j.id)).toEqual(['a', 'b', 'd']);
  });

  it('groups vehicle types without guessing', () => {
    const v = (vehicle_type: string | null, category = 'car') => vehicleGroup({ vehicle_type, services: { name: '', category } });
    expect([v('suv-5'), v('SUV (8 seats / 3-row)'), v('Truck'), v('Car (Sedan / Coupe)'), v('sedan'), v(null, 'boat'), v(null, 'aircraft'), v('rv', 'rv'), v(null), v('ceramic', 'coating')])
      .toEqual(['SUV', 'SUV', 'Truck', 'Car', 'Car', 'Boat', 'Aircraft', 'RV', 'Not recorded', 'Not recorded']);
  });
});

describe('labor settings and owner jobs', () => {
  const withDrive = { ...ctx, labor: { technician_hourly_rate: 20, drive_minutes_per_job: 30 } };
  it('adds drive time to each technician job and follows the hourly rate setting', () => {
    const one = (c: ProfitContext) => buildProfitJobs([row({ id: 'a' })], c, now)[0].result.laborCost;
    expect(one(withDrive)).toBe(50);
    expect(one({ ...withDrive, labor: { technician_hourly_rate: 30, drive_minutes_per_job: 30 } })).toBe(75);
    expect(buildProfitJobs([row({ id: 'a', worker_pay_rate: 18 })], withDrive, now)[0].result.laborCost).toBe(45);
  });

  it('lists jobs assigned to the owner as their own "Owner job" line with $0 labor', () => {
    const report = buildProfitJobs([row({ id: 'a' }), row({ id: 'o', assigned_worker_id: 'aaron', actual_duration_minutes: null, total_price: 400 })], withDrive, now);
    expect(groupProfit(report, j => j.worker).map(g => [g.key, g.jobs, g.revenue, g.costs, g.estimated])).toEqual([['Owner job', 1, 400, 35, 0], ['Alex Vasquez', 1, 300, 90, 0]]);
    expect(laborSummary(report)).toEqual({
      technician: { jobs: 1, hours: 2.5, labor: 50, revenue: 300 },
      owner: { jobs: 1, hours: 3, labor: 0, revenue: 400 },
    });
    expect(profitDataHealth(report, ctx.travel)).toMatchObject({ estimatedLabor: [], missingLabor: [] });
  });

  it('uses the service duration when the booking has none, labelled estimated and still counted', () => {
    const [job] = buildProfitJobs([row({ id: 'a', actual_duration_minutes: null, duration_minutes: null, services: { name: 'Full Detail', category: 'car', duration_minutes: 180 } })], withDrive, now);
    expect(job.result).toMatchObject({ laborCost: 70, laborEstimated: true, missing: [] });
    expect(profitTotals([job])).toMatchObject({ costs: 110, profit: 190, estimated: 1, costMissing: 0 });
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
    // This month runs to its last day so upcoming jobs are included; year to date stops today.
    expect(profitPeriod('month', new Date('2027-02-10T18:00:00Z'))).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(profitPeriod('ytd', new Date('2027-02-10T18:00:00Z'))).toEqual({ from: '2027-01-01', to: '2027-02-10' });
    expect(profitPeriod('last-month', new Date('2027-01-15T18:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('uses a valid custom range and falls back to this month otherwise', () => {
    expect(profitPeriod('custom', now, { from: '2026-02-01', to: '2026-02-28' })).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(profitPeriod('custom', now, { from: '2026-03-01', to: '2026-02-01' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(profitPeriod('custom', now, { from: 'nope', to: '' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('CSV export', () => {
  const csv = profitCsv({ from: '2027-03-01', to: '2027-04-30' }, [...jobs.slice(0, 3), ...buildProfitJobs([row({ id: 'z', guest_name: '=HYPERLINK("x")', payment_status: 'unpaid' })], ctx, now)]);
  it('exports the totals, each breakdown and every job with its flags', () => {
    expect(csv).toContain('"All scheduled jobs","4","1300.00","1300.00","0.00","270.00","1030.00","79.2","1","1"');
    for (const title of ['By month', 'By service', 'By vehicle type', 'By worker']) expect(csv).toContain(`"${title}"`);
    expect(csv).toContain('"March 2027","3","800.00","800.00","0.00","220.00","580.00","72.5","1","0"');
    expect(csv).toContain('"Product cost for the service"');
  });
  it('counts an unpaid job normally and neutralizes spreadsheet formulas', () => {
    const line = csv.split('\n').find(l => l.includes('HYPERLINK'))!;
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
    expect(line).toContain('"Completed","300.00","40.00","No","25.00","10.00","0.00","225.00"');
  });
});
