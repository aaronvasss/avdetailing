import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Car, Loader2, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { parseCostInput, type TravelMode } from "@/lib/job-costs";
import { fetchTravelSettings, saveTravelSettings } from "@/lib/job-costs-store";

export function TravelCostSettings() {
  const [mode, setMode] = useState<TravelMode>("flat");
  const [flat, setFlat] = useState("");
  const [rate, setRate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchTravelSettings().then(s => {
      setMode(s.travel_mode);
      setFlat(s.travel_flat_amount == null ? "" : String(s.travel_flat_amount));
      setRate(s.travel_rate_per_mile == null ? "" : String(s.travel_rate_per_mile));
    }).catch(() => toast.error("Could not load the travel cost setting")).finally(() => setLoading(false));
  }, []);

  const save = async () => {
    const flatAmount = parseCostInput(flat); const ratePerMile = parseCostInput(rate);
    if (flatAmount === undefined || ratePerMile === undefined) { toast.error("Enter a dollar amount, or leave it empty"); return; }
    setSaving(true);
    try {
      await saveTravelSettings({ travel_mode: mode, travel_flat_amount: flatAmount, travel_rate_per_mile: ratePerMile });
      toast.success("Travel cost saved");
    } catch (err) {
      console.error("Travel cost save failed:", err);
      toast.error("Could not save the travel cost");
    } finally { setSaving(false); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Car className="h-5 w-5" />Travel cost</CardTitle>
        <CardDescription>Used to work out profit per job. Only admins can see this. Leave an amount empty if you have not decided it yet.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : (
          <>
            <RadioGroup value={mode} onValueChange={v => setMode(v as TravelMode)} aria-label="Travel cost mode" className="space-y-2">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="flat" id="travel-flat" />
                <Label htmlFor="travel-flat">Flat amount per job</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="per_mile" id="travel-per-mile" />
                <Label htmlFor="travel-per-mile">Miles × rate per mile</Label>
              </div>
            </RadioGroup>
            {mode === "flat" ? (
              <div className="max-w-xs space-y-2">
                <Label htmlFor="travel-flat-amount">Flat amount per job ($)</Label>
                <Input id="travel-flat-amount" inputMode="decimal" placeholder="Not set" value={flat} onChange={e => setFlat(e.target.value)} />
              </div>
            ) : (
              <div className="max-w-xs space-y-2">
                <Label htmlFor="travel-rate">Rate per mile ($)</Label>
                <Input id="travel-rate" inputMode="decimal" placeholder="Not set" value={rate} onChange={e => setRate(e.target.value)} />
                <p className="text-xs text-muted-foreground">Enter the miles for each job in its edit window, on the Payment tab.</p>
              </div>
            )}
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save travel cost
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
