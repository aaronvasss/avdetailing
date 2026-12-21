import { useEffect, useRef, useState } from "react";
import { parseCostInput, type TravelMode } from "@/lib/job-costs";
import { fetchBookingCosts, fetchTravelSettings, saveBookingCosts } from "@/lib/job-costs-store";

const text = (v: number | null) => (v == null ? "" : String(v));

/** Admin-only cost fields for one booking; saved together with the booking edit. */
export function useBookingCosts(bookingId: string | undefined, enabled: boolean) {
  const [miles, setMiles] = useState("");
  const [expense, setExpense] = useState("");
  const [note, setNote] = useState("");
  const [travelMode, setTravelMode] = useState<TravelMode>("flat");
  const loaded = useRef<string | null>(null);

  useEffect(() => {
    loaded.current = null; setMiles(""); setExpense(""); setNote("");
    if (!bookingId || !enabled) return;
    let current = true;
    Promise.all([fetchBookingCosts(bookingId), fetchTravelSettings()]).then(([costs, travel]) => {
      if (!current) return;
      setMiles(text(costs.travel_miles)); setExpense(text(costs.extra_expense)); setNote(costs.expense_note || "");
      setTravelMode(travel.travel_mode);
      loaded.current = JSON.stringify([text(costs.travel_miles), text(costs.extra_expense), costs.expense_note || ""]);
    }).catch(err => console.error("Could not load job costs:", err));
    return () => { current = false; };
  }, [bookingId, enabled]);

  const dirty = () => loaded.current != null && loaded.current !== JSON.stringify([miles, expense, note]);

  /** A message when a typed value is not a valid amount, else null. */
  const validate = (): string | null => {
    if (!enabled || !dirty()) return null;
    if (parseCostInput(expense) === undefined) return "Extra job expense must be a dollar amount, or left empty";
    if (parseCostInput(miles) === undefined) return "Miles must be a number, or left empty";
    if (note.length > 500) return "Expense note is too long (500 characters max)";
    return null;
  };

  const save = async () => {
    if (!bookingId || !enabled || !dirty()) return;
    await saveBookingCosts(bookingId, {
      travel_miles: parseCostInput(miles) ?? null, extra_expense: parseCostInput(expense) ?? null, expense_note: note.trim() || null,
    });
    loaded.current = JSON.stringify([miles, expense, note]);
  };

  return { miles, setMiles, expense, setExpense, note, setNote, travelMode, validate, save };
}
