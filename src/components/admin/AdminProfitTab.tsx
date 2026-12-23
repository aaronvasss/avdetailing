import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { centralCalendarDate } from "../../../supabase/functions/_shared/appointment-calendar";
import { BookingEditDialog } from "./BookingEditDialog";
import { fetchProfitData } from "@/lib/profit-report-store";
import {
  GOAL_YEAR, PROFIT_PERIODS, buildProfitJobs, costNote, goalProgress, groupProfit, inPeriod, isFlagged, laborSummary, marginText, money,
  monthKey, monthLabel, profitCsv, profitDataHealth, profitPeriod, profitTotals,
  type GoalLine, type ProfitGroup, type ProfitJob, type ProfitPeriodKind,
} from "@/lib/profit-report";

const formatDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Flags({ estimated, costMissing }: { estimated: number; costMissing: number }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {costMissing > 0 && <Badge variant="destructive">Cost missing</Badge>}
      {estimated > 0 && <Badge variant="secondary">Estimated</Badge>}
    </span>
  );
}

function Breakdown({ title, first, groups, label = (k: string) => k }: { title: string; first: string; groups: ProfitGroup[]; label?: (key: string) => string }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {groups.length === 0 ? <p className="text-sm text-muted-foreground">No scheduled jobs in this period.</p> : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{first}</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">Costs</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map(g => (
                  <TableRow key={g.key}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">{label(g.key)}<Flags estimated={g.estimated} costMissing={g.costMissing} /></div>
                    </TableCell>
                    <TableCell className="text-right">{g.jobs}</TableCell>
                    <TableCell className="text-right font-mono">{money(g.revenue)}</TableCell>
                    <TableCell className="text-right font-mono">{money(g.costs)}</TableCell>
                    <TableCell className="text-right font-mono">{money(g.profit)}</TableCell>
                    <TableCell className="text-right font-mono">{marginText(g.margin)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GoalRow({ name, line }: { name: string; line: GoalLine }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{name}</p>
        <p className="text-sm text-muted-foreground">{money(line.actual)} of {money(line.target)} ({line.percent.toFixed(1)}%)</p>
      </div>
      <Progress value={line.percent} aria-label={`${name} progress toward the ${GOAL_YEAR} target`} />
      <p className="text-sm text-muted-foreground">
        {line.remaining === 0 ? "Target reached." : `${money(line.remaining)} to go: about ${money(line.monthlyPace)} per month needed through Dec 31, ${GOAL_YEAR}.`}
      </p>
    </div>
  );
}

interface Props { onNavigateTab: (tab: string) => void }

export function AdminProfitTab({ onNavigateTab }: Props) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get("period") as ProfitPeriodKind | null;
  const kind: ProfitPeriodKind = PROFIT_PERIODS.some(p => p.id === requested) ? requested! : "month";
  const customFrom = params.get("from") || ""; const customTo = params.get("to") || "";
  const today = centralCalendarDate();
  const year = Number(today.slice(0, 4));
  const period = profitPeriod(kind, new Date(), { from: customFrom, to: customTo });
  const customInvalid = kind === "custom" && !(period.from === customFrom && period.to === customTo);
  const setParam = (changes: Record<string, string>) => setParams(prev => {
    const next = new URLSearchParams(prev);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    return next;
  }, { replace: true });

  // One read covers the chosen period and this year's totals.
  const yearStart = `${year}-01-01`; const yearEnd = `${year}-12-31`;
  const from = period.from < yearStart ? period.from : yearStart;
  const to = period.to > yearEnd ? period.to : yearEnd;
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-profit", from, to], queryFn: () => fetchProfitData(from, to) });

  const allJobs = useMemo(() => (data ? buildProfitJobs(data.rows, data.ctx) : []), [data]);
  const jobs = useMemo(() => inPeriod(allJobs, period.from, period.to), [allJobs, period.from, period.to]);
  const totals = profitTotals(jobs);
  const health = profitDataHealth(jobs, data?.ctx.travel ?? null);
  const flagged = jobs.filter(isFlagged);
  const laborLines = laborSummary(jobs);
  const laborSettings = data?.ctx.labor;
  const yearTotals = profitTotals(inPeriod(allJobs, yearStart, today));
  const goal = goalProgress(year, yearTotals, today);

  const [list, setList] = useState<{ title: string; note: string; jobs: ProfitJob[] } | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const openBooking = async (id: string) => {
    const { data: booking, error: loadError } = await supabase.from("bookings").select("*, services(name, slug)").eq("id", id).maybeSingle();
    if (loadError || !booking) { toast.error("Could not open this booking"); return; }
    setList(null); setEditing(booking);
  };

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([`\uFEFF${profitCsv(period, jobs)}`], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url; link.download = `av-detailing-profit-${period.from}-to-${period.to}.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
  };

  const healthItems: { ok: boolean; text: string; action: string; run: () => void }[] = data ? [
    {
      ok: health.estimatedLabor.length === 0,
      text: `${health.estimatedLabor.length} finished ${health.estimatedLabor.length === 1 ? "job has" : "jobs have"} estimated labor (scheduled time used, no job time logged)`,
      action: "See jobs", run: () => setList({ title: "Jobs with estimated labor", note: "Labor uses the scheduled duration because the worker did not start and finish the job in the app.", jobs: health.estimatedLabor }),
    },
    {
      ok: true,
      text: `Labor uses ${money(laborSettings?.technician_hourly_rate ?? 0)} per hour plus ${laborSettings?.drive_minutes_per_job ?? 0} minutes of drive time per job; owner jobs are $0`,
      action: "Open Business Settings", run: () => onNavigateTab("settings"),
    },
    ...(health.missingLabor.length ? [{
      ok: false, text: `${health.missingLabor.length} ${health.missingLabor.length === 1 ? "job has" : "jobs have"} no labor cost (no worker assigned or no time)`,
      action: "See jobs", run: () => setList({ title: "Jobs with no labor cost", note: "Open a job and assign the worker who did it.", jobs: health.missingLabor }),
    }] : []),
    {
      ok: health.missingProduct.length === 0,
      text: `${health.missingProduct.length} ${health.missingProduct.length === 1 ? "job is" : "jobs are"} missing a product cost`,
      action: "Open Services", run: () => onNavigateTab("services"),
    },
    {
      ok: health.travelSet,
      text: health.travelSet ? `Travel cost is set (${health.travelMode === "per_mile" ? "miles × rate per mile" : "flat amount per job"})` : "Travel cost is not set",
      action: "Open Business Settings", run: () => onNavigateTab("settings"),
    },
    ...(health.missingMiles.length ? [{
      ok: false, text: `${health.missingMiles.length} ${health.missingMiles.length === 1 ? "job has" : "jobs have"} no miles entered`,
      action: "See jobs", run: () => setList({ title: "Jobs with no miles entered", note: "Open a job and enter Miles on the Payment tab.", jobs: health.missingMiles }),
    }] : []),
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
          {PROFIT_PERIODS.map(p => (
            <Button key={p.id} size="sm" variant={kind === p.id ? "default" : "outline"} aria-pressed={kind === p.id} className="min-h-11 sm:min-h-9" onClick={() => setParam({ period: p.id })}>
              {p.label}
            </Button>
          ))}
        </div>
        {kind === "custom" && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1"><Label htmlFor="profit-from">From</Label><Input id="profit-from" type="date" value={customFrom} onChange={e => setParam({ from: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="profit-to">To</Label><Input id="profit-to" type="date" value={customTo} onChange={e => setParam({ to: e.target.value })} /></div>
          </div>
        )}
        <Button variant="outline" size="sm" className="ml-auto min-h-11 sm:min-h-9" onClick={exportCsv} disabled={!data}>
          <Download className="mr-2 h-4 w-4" />Export CSV
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {customInvalid ? "Pick a From and To date. Showing this month until then: " : ""}{formatDay(period.from)} to {formatDay(period.to)}, Central Time, by appointment date.
      </p>

      {error ? (
        <div role="alert" className="rounded-md border border-destructive p-4 text-sm">The profit numbers could not be loaded. Nothing is shown rather than a partial total. Reload the page to try again.</div>
      ) : isLoading || !data ? (
        <div className="space-y-4" aria-busy="true"><Skeleton className="h-40 w-full" /><Skeleton className="h-28 w-full" /><Skeleton className="h-64 w-full" /></div>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Data health</CardTitle>
              <CardDescription>What to fix so the numbers below can be trusted. Scheduled jobs count except cancelled/no-show jobs, expired/failed payments, and online pending checkouts more than 2 hours old.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {healthItems.map(item => (
                  <li key={item.text} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    {item.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" aria-hidden /> : <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />}
                    <span className="min-w-0 flex-1">{item.text}</span>
                    <Button variant="link" size="sm" className="h-auto min-h-11 p-0 sm:min-h-0" onClick={item.run}>{item.action}</Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Revenue (no tips)</p><p className="text-xl font-bold">{money(totals.revenue)}</p><p className="text-xs text-muted-foreground">Completed {money(totals.revenueCompleted)}</p><p className="text-xs text-muted-foreground">Upcoming {money(totals.revenueUpcoming)}</p><p className="text-xs text-muted-foreground">{totals.jobs} {totals.jobs === 1 ? "job" : "jobs"}</p></CardContent></Card>
            <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Total costs</p><p className="text-xl font-bold">{money(totals.costs)}</p><Flags estimated={totals.estimated} costMissing={totals.costMissing} /></CardContent></Card>
            <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Profit</p><p className="text-xl font-bold">{money(totals.profit)}</p><Flags estimated={totals.estimated} costMissing={totals.costMissing} /></CardContent></Card>
            <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">Profit margin</p><p className="text-xl font-bold">{marginText(totals.margin)}</p></CardContent></Card>
            <Card className="col-span-2 lg:col-span-1">
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">Jobs with missing or estimated costs</p>
                <button type="button" className="min-h-11 text-left text-xl font-bold underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setList({ title: "Jobs with missing or estimated costs", note: "A missing cost is not counted as $0, so the real profit on these jobs is lower than shown. Upcoming jobs always use estimated labor until the work is logged.", jobs: flagged })}>
                  {flagged.length} <span className="text-sm font-normal">of {totals.jobs} · see list</span>
                </button>
              </CardContent>
            </Card>
          </div>
          {totals.costMissing > 0 && (
            <p className="text-sm text-amber-500">Costs are incomplete on {totals.costMissing} {totals.costMissing === 1 ? "job" : "jobs"}. Missing costs are left out, not counted as $0, so real costs are higher and real profit is lower than shown.</p>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Labor</CardTitle>
              <CardDescription>Hourly rate × (job time + drive time). Labor from scheduled time is estimated but counted. A booking's own pay rate replaces the hourly rate.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Who did the work</TableHead>
                      <TableHead className="text-right">Jobs</TableHead>
                      <TableHead className="text-right">Hours</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Labor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-medium"><div className="flex flex-wrap items-center gap-2">Technician jobs<Flags estimated={jobs.filter(j => !j.result.ownerJob && j.result.laborEstimated).length} costMissing={0} /></div></TableCell>
                      <TableCell className="text-right">{laborLines.technician.jobs}</TableCell>
                      <TableCell className="text-right font-mono">{laborLines.technician.hours.toFixed(1)}</TableCell>
                      <TableCell className="text-right font-mono">{money(laborLines.technician.revenue)}</TableCell>
                      <TableCell className="text-right font-mono">{money(laborLines.technician.labor)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium">Owner job</TableCell>
                      <TableCell className="text-right">{laborLines.owner.jobs}</TableCell>
                      <TableCell className="text-right font-mono">{laborLines.owner.hours.toFixed(1)}</TableCell>
                      <TableCell className="text-right font-mono">{money(laborLines.owner.revenue)}</TableCell>
                      <TableCell className="text-right font-mono">{money(laborLines.owner.labor)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Technician hours include drive time. Owner hours are time on the job only.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{goal ? `${GOAL_YEAR} goal` : `${year} so far`}</CardTitle>
              <CardDescription>Jan 1 to {formatDay(today)}, scheduled jobs with the same cancellation and checkout exclusions. Not affected by the period above.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {goal ? (
                <><GoalRow name="Revenue" line={goal.revenue} /><GoalRow name="Profit" line={goal.profit} /></>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Revenue</p><p className="text-xl font-bold">{money(yearTotals.revenue)}</p><p className="text-xs text-muted-foreground">Completed {money(yearTotals.revenueCompleted)} · Upcoming {money(yearTotals.revenueUpcoming)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Profit</p><p className="text-xl font-bold">{money(yearTotals.profit)}</p></div>
                </div>
              )}
              <Flags estimated={yearTotals.estimated} costMissing={yearTotals.costMissing} />
            </CardContent>
          </Card>

          <Breakdown title="By month" first="Month" groups={groupProfit(jobs, monthKey, "key")} label={monthLabel} />
          <Breakdown title="By service" first="Service" groups={groupProfit(jobs, j => j.service)} />
          <Breakdown title="By vehicle type" first="Vehicle type" groups={groupProfit(jobs, j => j.vehicle)} />
          <Breakdown title="By worker" first="Worker" groups={groupProfit(jobs, j => j.worker)} />
        </>
      )}

      <Dialog open={!!list} onOpenChange={open => !open && setList(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{list?.title}</DialogTitle>
            <DialogDescription>{list?.note}</DialogDescription>
          </DialogHeader>
          {list && list.jobs.length === 0 && <p className="text-sm text-muted-foreground">No jobs in this period.</p>}
          <ul className="space-y-2">
            {list?.jobs.map(job => (
              <li key={job.id} className="space-y-1 rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{job.customer} · {formatDay(job.date)}</p>
                  <Button variant="outline" size="sm" className="min-h-11 sm:min-h-9" onClick={() => openBooking(job.id)}>Open booking</Button>
                </div>
                <p className="text-muted-foreground">{job.service} · {job.vehicle} · {job.worker} · {job.stage === "completed" ? "Completed" : "Upcoming"}</p>
                <Flags estimated={job.result.laborEstimated ? 1 : 0} costMissing={job.result.missing.length} />
                {job.result.missing.length > 0 && <p className="text-muted-foreground">Missing: {job.result.missing.join("; ")}</p>}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <BookingEditDialog booking={editing} open={!!editing} isAdmin
        onOpenChange={open => { if (!open) { setEditing(null); queryClient.invalidateQueries({ queryKey: ["admin-profit"] }); } }}
        onSave={() => queryClient.invalidateQueries({ queryKey: ["admin-profit"] })} />
    </div>
  );
}
