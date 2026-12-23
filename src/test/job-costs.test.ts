import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { jobProfit, parseCostInput, resolveBookingProductCost, type JobProfitInput } from '@/lib/job-costs';

const booking = { status: 'completed', payment_status: 'paid', total_price: 300, tip_amount: 50, assigned_worker_id: 'alex', worker_pay_rate: 20, actual_duration_minutes: 120, duration_minutes: 180 };
const allSet: JobProfitInput = {
  booking, workerProfile: { pay_rate: 18 }, productCost: 25,
  addOns: [{ name: 'Clay Bar Treatment', productCost: 5.5 }],
  travel: { travel_mode: 'flat', travel_flat_amount: 10, travel_rate_per_mile: null },
  costs: { travel_miles: null, extra_expense: 12.25 },
};

describe('jobProfit', () => {
  it('returns revenue, each cost and profit when every cost is set', () => {
    expect(jobProfit(allSet)).toEqual({
      counted: true, revenue: 300, laborCost: 40, laborEstimated: false, productCost: 30.5,
      travelCost: 10, extraExpense: 12.25, profit: 207.25, missing: [],
    });
  });

  it('excludes tips from revenue and profit', () => {
    const withTip = jobProfit(allSet);
    const noTip = jobProfit({ ...allSet, booking: { ...booking, tip_amount: 0 } as typeof booking });
    expect(withTip.revenue).toBe(300);
    expect(withTip).toEqual(noTip);
  });

  it('lists every missing cost and treats it as unknown, not as a $0 cost', () => {
    const result = jobProfit({
      booking: { ...booking, assigned_worker_id: null }, productCost: null,
      addOns: [{ name: 'Pet Hair Removal', productCost: null }, { name: 'Clay Bar Treatment', productCost: 0 }],
      travel: { travel_mode: 'flat', travel_flat_amount: null, travel_rate_per_mile: null }, costs: null,
    });
    expect(result.missing).toEqual(['Labor: no worker assigned', 'Product cost for the service', 'Product cost for add-on: Pet Hair Removal', 'Travel cost']);
    expect(result).toMatchObject({ revenue: 300, laborCost: 0, productCost: 0, travelCost: 0, extraExpense: 0, profit: 300 });
  });

  it('a cost saved as $0 is set, not missing', () => {
    const result = jobProfit({ ...allSet, productCost: 0, addOns: [], travel: { travel_mode: 'flat', travel_flat_amount: 0, travel_rate_per_mile: null } });
    expect(result.missing).toEqual([]);
    expect(result.productCost).toBe(0);
  });

  it('per-mile travel multiplies miles by the rate and reports missing miles or rate', () => {
    const perMile = { travel_mode: 'per_mile' as const, travel_flat_amount: 99, travel_rate_per_mile: 0.67 };
    expect(jobProfit({ ...allSet, travel: perMile, costs: { travel_miles: 30, extra_expense: null } }).travelCost).toBe(20.1);
    expect(jobProfit({ ...allSet, travel: perMile, costs: { travel_miles: null, extra_expense: null } }).missing).toEqual(['Miles for this job']);
    expect(jobProfit({ ...allSet, travel: { ...perMile, travel_rate_per_mile: null }, costs: { travel_miles: 30, extra_expense: null } }).missing).toEqual(['Travel rate per mile']);
  });

  it('labor uses the booking rate override, else the worker rate, and flags scheduled-time estimates', () => {
    expect(jobProfit({ ...allSet, booking: { ...booking, worker_pay_rate: null } }).laborCost).toBe(36);
    const estimated = jobProfit({ ...allSet, booking: { ...booking, actual_duration_minutes: null } });
    expect(estimated).toMatchObject({ laborCost: 60, laborEstimated: true });
    expect(jobProfit({ ...allSet, booking: { ...booking, actual_duration_minutes: null, duration_minutes: null } }).missing).toEqual(['Labor: no job time recorded']);
  });

  it('counts revenue and costs normally for a job still marked unpaid', () => {
    expect(jobProfit({ ...allSet, booking: { ...booking, payment_status: 'unpaid' } })).toEqual(jobProfit(allSet));
    expect(jobProfit({ ...allSet, booking: { ...booking, payment_status: 'unpaid' } }).revenue).toBe(300);
  });

  it.each(['cancelled', 'no_show'])('a %s job has no revenue, costs, profit or missing items', status => {
    expect(jobProfit({ ...allSet, productCost: null, booking: { ...booking, status } })).toEqual({
      counted: false, revenue: 0, laborCost: 0, laborEstimated: false, productCost: 0, travelCost: 0, extraExpense: 0, profit: 0, missing: [],
    });
  });
});

describe('cost inputs', () => {
  it('keeps empty (not set) different from zero and rejects invalid amounts', () => {
    expect(parseCostInput('')).toBeNull();
    expect(parseCostInput(' ')).toBeNull();
    expect(parseCostInput('0')).toBe(0);
    expect(parseCostInput('$12.50')).toBe(12.5);
    expect(parseCostInput('-5')).toBeUndefined();
    expect(parseCostInput('abc')).toBeUndefined();
  });
});

describe('resolveBookingProductCost', () => {
  const packages = [
    { id: 'basic-sedan', service_id: 'full', price: 145.18 }, { id: 'basic-suv', service_id: 'full', price: 145.18 },
    { id: 'gold-sedan', service_id: 'full', price: 362.8 },
  ];
  const cost = (item_type: 'service' | 'package', item_id: string, product_cost: number) => ({ item_type, item_id, product_cost });
  it('uses the package cost when the price identifies packages with one agreed cost', () => {
    const costs = [cost('service', 'full', 20), cost('package', 'basic-sedan', 8), cost('package', 'basic-suv', 8)];
    expect(resolveBookingProductCost({ service_id: 'full', subtotal: 145.18 }, packages, costs)).toBe(8);
  });
  it('falls back to the service cost when the package is unknown or ambiguous', () => {
    const costs = [cost('service', 'full', 20), cost('package', 'basic-sedan', 8), cost('package', 'basic-suv', 9)];
    expect(resolveBookingProductCost({ service_id: 'full', subtotal: 145.18 }, packages, costs)).toBe(20);
    expect(resolveBookingProductCost({ service_id: 'full', subtotal: 250 }, packages, costs)).toBe(20);
  });
  it('returns null (not set) when nothing is saved', () => {
    expect(resolveBookingProductCost({ service_id: 'full', subtotal: 362.8 }, packages, [])).toBeNull();
  });
});
