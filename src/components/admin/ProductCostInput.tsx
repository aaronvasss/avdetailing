import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { parseCostInput, type ProductCostType } from "@/lib/job-costs";
import { saveProductCost } from "@/lib/job-costs-store";

interface Props {
  itemType: ProductCostType;
  itemId: string;
  name: string;
  value: number | null;
  onSaved: (value: number | null) => void;
}

/** Saves when the field loses focus. Empty = not set (different from $0). */
export function ProductCostInput({ itemType, itemId, name, value, onSaved }: Props) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => { setText(value == null ? "" : String(value)); }, [value]);

  const commit = async () => {
    const parsed = parseCostInput(text);
    if (parsed === undefined) { toast.error("Enter a dollar amount, or leave it empty"); setText(value == null ? "" : String(value)); return; }
    if (parsed === value) return;
    try {
      await saveProductCost(itemType, itemId, parsed);
      onSaved(parsed);
      toast.success(parsed == null ? `Product cost cleared for ${name}` : `Product cost saved for ${name}`);
    } catch (err) {
      console.error("Product cost save failed:", err);
      toast.error("Could not save the product cost");
      setText(value == null ? "" : String(value));
    }
  };

  return (
    <Input
      inputMode="decimal"
      aria-label={`Product cost per job ($) for ${name}`}
      placeholder="Not set"
      className="ml-auto h-9 w-24 text-right font-mono"
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
    />
  );
}
