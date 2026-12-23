import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save, Wrench } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseCostInput } from "@/lib/job-costs";
import { fetchLaborSettings, saveLaborSettings } from "@/lib/job-costs-store";

/** Admin-only labor inputs for the Profit page. Payroll does not read them. */
export function LaborCostSettings() {
  const [rate, setRate] = useState("");
  const [drive, setDrive] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchLaborSettings().then(s => { setRate(String(s.technician_hourly_rate)); setDrive(String(s.drive_minutes_per_job)); })
      .catch(() => toast.error("Could not load the labor cost settings")).finally(() => setLoading(false));
  }, []);

  const save = async () => {
    const hourly = parseCostInput(rate);
    if (hourly == null) { toast.error("Enter the hourly rate as a dollar amount"); return; }
    if (!/^\d{1,3}$/.test(drive.trim())) { toast.error("Enter drive time as whole minutes"); return; }
    setSaving(true);
    try {
      await saveLaborSettings({ technician_hourly_rate: hourly, drive_minutes_per_job: Number(drive.trim()) });
      toast.success("Labor cost settings saved");
    } catch (err) {
      console.error("Labor cost save failed:", err);
      toast.error("Could not save the labor cost settings");
    } finally { setSaving(false); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Wrench className="h-5 w-5" />Labor cost</CardTitle>
        <CardDescription>Used to work out profit per job: hourly rate × (job time + drive time). Only admins can see this. It does not change payroll or what workers are paid.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : (
          <>
            <div className="grid max-w-md gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="labor-hourly-rate">Technician hourly rate ($)</Label>
                <Input id="labor-hourly-rate" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="labor-drive-minutes">Drive time per job (minutes)</Label>
                <Input id="labor-drive-minutes" inputMode="numeric" value={drive} onChange={e => setDrive(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Jobs assigned to the owner show as "Owner job" with $0 labor. A pay rate set on a single booking replaces the hourly rate for that job.</p>
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save labor cost
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
