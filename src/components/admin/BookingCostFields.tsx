import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { useBookingCosts } from "@/hooks/useBookingCosts";

/** Admin-only job costs; saved with the booking's Save Changes button. */
export function BookingCostFields({ costs }: { costs: ReturnType<typeof useBookingCosts> }) {
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div>
        <p className="text-sm font-medium">Job costs</p>
        <p className="text-xs text-muted-foreground">Only admins see this. Never shown to customers or workers.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="extra-expense">Extra job expense ($)</Label>
          <Input id="extra-expense" inputMode="decimal" placeholder="Optional" value={costs.expense} onChange={e => costs.setExpense(e.target.value)} />
        </div>
        {costs.travelMode === "per_mile" && (
          <div className="space-y-2">
            <Label htmlFor="travel-miles">Miles</Label>
            <Input id="travel-miles" inputMode="decimal" placeholder="Optional" value={costs.miles} onChange={e => costs.setMiles(e.target.value)} />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="expense-note">Expense note</Label>
        <Textarea id="expense-note" rows={2} maxLength={500} placeholder="For example extra chemicals, parking, airport fees" value={costs.note} onChange={e => costs.setNote(e.target.value)} />
      </div>
    </div>
  );
}
