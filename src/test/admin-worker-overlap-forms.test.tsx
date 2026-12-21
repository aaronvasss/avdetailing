import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AdminBookingModal } from '@/components/account/AdminBookingModal';
import { BookingEditDialog } from '@/components/admin/BookingEditDialog';

const mocks = vi.hoisted(() => ({
  workers: ['alex', 'aaron'].map(user_id => ({ user_id, display_name: user_id === 'alex' ? 'Alex Vasquez' : 'Aaron Vasquez', profile_id: null, worker_profile_id: null, email: null, is_owner: false })),
  invoke: vi.fn(), update: vi.fn(), from: vi.fn(),
  config: { startHour: 6, startMinute: 0, endHour: 20, endMinute: 0, bufferMinutes: 30, defaultDuration: 135, slotInterval: 30, capacity: 1 },
}));
vi.mock('@/hooks/useWorkersList', () => ({ useWorkersList: () => ({ workers: mocks.workers, loading: false }) }));
vi.mock('@/hooks/useAdminCheck', () => ({ useAdminCheck: () => ({ isAdmin: true }) }));
vi.mock('@/hooks/useSchedulingSettings', () => ({ useSchedulingSettings: () => ({ config: mocks.config, isDateBlocked: () => false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, functions: { invoke: mocks.invoke } } }));

const existing = { id: 'other', scheduled_date: '2026-12-22', scheduled_time: '10:00:00', duration_minutes: 60, assigned_worker_id: 'alex', guest_name: 'Bob Smith', user_id: null };
const editedBooking = (worker: string) => ({ id: 'editing', scheduled_date: '2026-12-22', scheduled_time: '10:00:00', status: 'confirmed', payment_status: 'unpaid', payment_method: 'in_person', total_price: 100, subtotal: 100, add_ons_total: 0, deposit_amount: 0, duration_minutes: 60, assigned_worker_id: worker, guest_name: 'Test Customer', guest_phone: null, guest_email: null, customer_notes: null, user_id: null, service_id: 'service', services: { name: 'Car Detail', slug: 'basic' }, vehicle_type: null, vehicle_make: null, vehicle_model: null, vehicle_year: null, vehicle_size: null, service_address: null, service_city: null, service_state: null, service_zip: null, stripe_payment_intent_id: null, stripe_checkout_session_id: null });

beforeEach(() => {
  localStorage.clear(); mocks.update.mockReset(); mocks.invoke.mockReset();
  mocks.invoke.mockResolvedValue({ data: { booking_id: 'created' }, error: null });
  mocks.from.mockImplementation((table: string) => {
    let offset = 0; let mutation = false;
    const query: any = {};
    for (const method of ['select', 'eq', 'neq', 'gte', 'lte', 'in', 'order', 'limit', 'delete', 'insert']) query[method] = () => query;
    query.range = (from: number) => { offset = from; return query; };
    query.update = (values: unknown) => { mutation = true; mocks.update(table, values); return query; };
    query.maybeSingle = () => Promise.resolve({ data: null, error: null });
    query.then = (resolve: any, reject: any) => Promise.resolve({ data: mutation ? null : (table === 'bookings' && offset === 0 ? [existing] : []), error: null }).then(resolve, reject);
    return query;
  });
});
afterEach(cleanup);

const warning = 'Alex Vasquez already has a job at this time (Bob Smith, 10:00 AM). You can still book.';

describe('admin forms keep saving regardless of worker availability', () => {
  it.each(['alex', 'aaron'])('edit saves with worker %s and only warns for the same worker', async worker => {
    const saved = vi.fn();
    render(<MemoryRouter><BookingEditDialog booking={editedBooking(worker)} open onOpenChange={() => {}} onSave={saved} isAdmin /></MemoryRouter>);
    if (worker === 'alex') await screen.findByText(warning);
    else await screen.findByText('Aaron Vasquez — Free');
    expect(screen.queryByText(warning)).toBe(worker === 'alex' ? screen.getByText(warning) : null);
    const save = screen.getByRole('button', { name: 'Save Changes' });
    expect(save).toBeEnabled(); fireEvent.click(save);
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith('bookings', expect.objectContaining({ assigned_worker_id: worker, scheduled_time: '10:00' }));
  });
  it.each(['alex', 'aaron'])('create saves with worker %s and only warns for the same worker', async worker => {
    localStorage.setItem('admin-booking-draft', JSON.stringify({ form: { firstName: 'Test', lastName: 'Customer', serviceType: 'custom', scheduledDate: '2026-12-22T12:00:00', scheduledTime: '10:00', paymentMethod: 'in_person', phone: '', customServiceDescription: 'Test service' }, pricingMode: 'custom', selectedPackageId: '', selectedAddOns: [], customPrice: '100', assignedWorkerId: worker, selectedClientId: null, selectedClientName: null }));
    const saved = vi.fn();
    render(<MemoryRouter><AdminBookingModal open onOpenChange={() => {}} onSuccess={saved} /></MemoryRouter>);
    if (worker === 'alex') await screen.findByText(warning);
    else await screen.findByText('Aaron Vasquez — Free');
    expect(screen.queryByText(warning)).toBe(worker === 'alex' ? screen.getByText(warning) : null);
    const create = screen.getByRole('button', { name: /Create Booking/ });
    expect(create).toBeEnabled(); fireEvent.click(create);
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(mocks.invoke).toHaveBeenCalledWith('create-booking', expect.objectContaining({ body: expect.objectContaining({ assigned_worker_id: worker, scheduled_time: '10:00', admin_hours_override: true }) }));
  });
});
