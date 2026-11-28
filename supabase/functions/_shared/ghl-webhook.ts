// Flat payload for the GHL inbound webhook. Pure so it can be unit tested.
export type WebhookInput = {
  event: "new_client" | "new_booking";
  first_name?: string | null; last_name?: string | null; full_name?: string | null;
  email?: string | null; phone?: string | null; address?: string | null; city?: string | null;
  state?: string | null; postal_code?: string | null; source?: string | null;
  vehicle_year?: number | string | null; vehicle_make?: string | null; vehicle_model?: string | null;
  service_requested?: string | null; appointment_date?: string | null; appointment_time?: string | null;
};

export function e164(phone: string | null | undefined): string {
  const d = (phone ?? "").replace(/\D/g, "");
  const n = d.length === 10 ? `1${d}` : d;
  return n.length >= 11 ? `+${n}` : "";
}

export function buildWebhookPayload(i: WebhookInput) {
  let first = (i.first_name ?? "").trim(), last = (i.last_name ?? "").trim();
  if (!first && !last) {
    const t = (i.full_name ?? "").trim(); const k = t.indexOf(" ");
    first = k < 0 ? t : t.slice(0, k); last = k < 0 ? "" : t.slice(k + 1).trim();
  }
  const source = (i.source ?? "").trim() || "Website";
  return {
    first_name: first, last_name: last, email: (i.email ?? "").trim(), phone: e164(i.phone),
    address: i.address ?? "", city: i.city ?? "", state: i.state ?? "", postal_code: i.postal_code ?? "",
    country: "United States", source, tags: Array.from(new Set(["av detailing", source.toLowerCase()])),
    vehicle_year: i.vehicle_year == null ? "" : String(i.vehicle_year), vehicle_make: i.vehicle_make ?? "",
    vehicle_model: i.vehicle_model ?? "", service_requested: i.service_requested ?? "",
    appointment_date: i.appointment_date ?? "", appointment_time: (i.appointment_time ?? "").slice(0, 5),
    event: i.event,
  };
}
