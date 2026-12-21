import { describe, it, expect } from 'vitest';
import { workerOverlappingJobs, workerOverlapWarning, type WorkerOverlapJob } from '@/lib/admin-worker-overlap';
import type { WorkerOption } from '@/lib/workerAssignments';
import { generateTimeSlots } from '@/lib/scheduling';
import { bookingScheduleProblem } from '../../supabase/functions/_shared/admin-booking-hours';

const config = { startHour: 6, startMinute: 0, endHour: 20, endMinute: 0, bufferMinutes: 30, defaultDuration: 135, slotInterval: 30, capacity: 1 };
const workers: WorkerOption[] = ['alex', 'aaron'].map(user_id => ({ user_id, display_name: user_id === 'alex' ? 'Alex Vasquez' : 'Aaron Vasquez', profile_id: `profile-${user_id}`, worker_profile_id: `worker-${user_id}`, email: null, is_owner: false }));
const job: WorkerOverlapJob = { id: 'existing', scheduled_date: '2026-12-22', scheduled_time: '10:00:00', duration_minutes: 60, assigned_worker_id: 'alex', customer_name: 'Bob Smith' };
const conflicts = (worker: string | null, time = '10:00', jobs = [job], date = job.scheduled_date, exclude?: string) => workerOverlappingJobs(worker, date, time, 60, jobs, config, workers, exclude);

describe('worker-specific advisory overlaps', () => {
  it('different workers at the same time give no warning (Free)', () => expect(conflicts('aaron')).toEqual([]));
  it('the same worker is Busy and shows the exact customer/start-time warning', () => {
    expect(conflicts('alex')).toEqual([job]);
    expect(workerOverlapWarning('Alex Vasquez', job)).toBe('Alex Vasquez already has a job at this time (Bob Smith, 10:00 AM). You can still book.');
  });
  it.each([null, 'unassigned'])('no selected worker (%s) gives no warning', worker => expect(conflicts(worker)).toEqual([]));
  it('includes the buffer on either side but permits the exact boundary', () => {
    expect(conflicts('alex', '11:15')).toEqual([job]);
    expect(conflicts('alex', '11:30')).toEqual([]);
    expect(conflicts('alex', '08:45')).toEqual([job]);
    expect(conflicts('alex', '08:30')).toEqual([]);
  });
  it('ignores the appointment being edited', () => expect(conflicts('alex', '10:00', [job], job.scheduled_date, job.id)).toEqual([]));
  it('uses canonical worker identities', () => expect(conflicts('worker-alex', '10:00', [{ ...job, assigned_worker_id: 'profile-alex' }])).toEqual([{ ...job, assigned_worker_id: 'profile-alex' }]));
  it('includes overnight jobs and their buffer from the adjacent day', () => {
    const overnight = { ...job, scheduled_date: '2026-12-21', scheduled_time: '23:30:00' };
    expect(conflicts('alex', '00:45', [overnight])).toEqual([overnight]);
    expect(conflicts('alex', '01:00', [overnight])).toEqual([]);
  });
  it.each(['alex', 'aaron'])('admin can still book with selected worker %s', worker => {
    const dayBookings = [job];
    expect(conflicts(worker).length).toBe(worker === 'alex' ? 1 : 0);
    expect(generateTimeSlots(60, dayBookings, config, { dateStr: job.scheduled_date, allowOutsideHours: true })).toContain('10:00');
    expect(bookingScheduleProblem({ canOverrideHours: true, isStaff: true, date: job.scheduled_date, time: '10:00', duration: 60,
      now: new Date('2026-12-21T12:00:00Z'), settings: { open: 360, close: 1200, latest: 1080, buffer: 30, defaultDuration: 135, capacity: 1 }, blocked: false, dayBookings })).toBeNull();
  });
});