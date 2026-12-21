import { supabase } from '@/integrations/supabase/client';
import { parseTimeToMinutes, formatTime12h } from '@/lib/time-format';
import { resolveAssignedWorkerUserId, type WorkerOption } from '@/lib/workerAssignments';
import type { SchedulingConfig } from '@/lib/scheduling';

export interface WorkerOverlapJob {
  id: string;
  scheduled_date: string;
  scheduled_time: string;
  duration_minutes: number | null;
  assigned_worker_id: string | null;
  customer_name: string;
}

const dayMinutes = (date: string) => Date.parse(`${date}T00:00:00Z`) / 60000;
const adjacentDate = (date: string, days: number) => new Date((dayMinutes(date) + days * 1440) * 60000).toISOString().slice(0, 10);

/** Advisory only: compare this worker's jobs using the existing buffer rule. */
export function workerOverlappingJobs(workerId: string | null, date: string, time: string,
  duration: number, jobs: WorkerOverlapJob[], config: SchedulingConfig, workers: WorkerOption[], excludeId?: string) {
  const worker = resolveAssignedWorkerUserId(workerId, workers);
  const minutes = parseTimeToMinutes(time);
  if (!worker || !date || minutes === null) return [];
  const start = dayMinutes(date) + minutes;
  const end = start + duration + config.bufferMinutes;
  return jobs.filter(job => {
    if (job.id === excludeId || resolveAssignedWorkerUserId(job.assigned_worker_id, workers) !== worker) return false;
    const jobTime = parseTimeToMinutes(job.scheduled_time);
    if (jobTime === null) return false;
    const jobStart = dayMinutes(job.scheduled_date) + jobTime;
    const jobEnd = jobStart + (job.duration_minutes || config.defaultDuration) + config.bufferMinutes;
    return start < jobEnd && end > jobStart;
  });
}

export function workerOverlapWarning(workerName: string, job: WorkerOverlapJob): string {
  return `${workerName} already has a job at this time (${job.customer_name}, ${formatTime12h(job.scheduled_time)}). You can still book.`;
}

/** Include adjacent days so late-night work and its buffer remain visible. */
export async function fetchWorkerOverlapJobs(date: string): Promise<WorkerOverlapJob[]> {
  const rows: Array<WorkerOverlapJob & { guest_name: string | null; user_id: string | null }> = [];
  for (;;) {
    const { data, error } = await supabase.from('bookings')
      .select('id, scheduled_date, scheduled_time, duration_minutes, assigned_worker_id, guest_name, user_id')
      .gte('scheduled_date', adjacentDate(date, -1)).lte('scheduled_date', adjacentDate(date, 1))
      .neq('status', 'cancelled').neq('status', 'no_show')
      .order('id').range(rows.length, rows.length + 999);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data.map(job => ({ ...job, customer_name: job.guest_name || 'Customer' })));
  }
  const ids = [...new Set(rows.filter(job => !job.guest_name && job.user_id).map(job => job.user_id!))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from('profiles').select('user_id, full_name').in('user_id', ids.slice(i, i + 100));
    if (error) throw error;
    data?.forEach(profile => names.set(profile.user_id, profile.full_name || 'Customer'));
  }
  return rows.map(job => ({ ...job, customer_name: job.guest_name || names.get(job.user_id || '') || 'Customer' }));
}