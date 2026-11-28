// GHL-ready contact CSV built from the clients table.
export const GHL_CSV_HEADER = "First Name,Last Name,Email,Phone,Address,City,State,Postal Code,Country,Source,Tags,Vehicle Year,Vehicle Make,Vehicle Model,Service Requested,Created Date";

export type ExportClient = {
  id: string; first_name: string | null; last_name: string | null; full_name: string | null;
  email: string | null; phone: string | null; address_line1: string | null; address_line2: string | null;
  city: string | null; state: string | null; zip: string | null; source: string | null; created_at: string;
};
export type ExportVehicle = { year: number | string | null; make: string | null; model: string | null };

export const escapeCsvValue = (value: string | number | null | undefined) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return digits ? `+${digits}` : "";
}

export function e164OrBlank(phone: string | null | undefined): string {
  const n = normalizePhone(phone ?? "");
  return n.replace(/\D/g, "").length < 11 ? "" : n;
}

export function splitName(first: string | null, last: string | null, full: string | null) {
  const f = (first ?? "").trim(), l = (last ?? "").trim();
  if (f || l) return { first: f, last: l };
  const t = (full ?? "").trim();
  const i = t.indexOf(" ");
  return i < 0 ? { first: t, last: "" } : { first: t.slice(0, i), last: t.slice(i + 1).trim() };
}

export function clientToGhlRow(c: ExportClient, vehicle?: ExportVehicle | null, service?: string | null): string | null {
  const { first, last } = splitName(c.first_name, c.last_name, c.full_name);
  const email = (c.email ?? "").trim();
  const phone = e164OrBlank(c.phone);
  if (!first && !email && !phone) return null;
  const source = (c.source ?? "").trim() || "Website";
  const tags = Array.from(new Set(["av detailing", source.toLowerCase()])).join(",");
  const address = [c.address_line1, c.address_line2].map((v) => (v ?? "").trim()).filter(Boolean).join(" ");
  return [first, last, email, phone, address, c.city, c.state, c.zip, "United States", source, tags,
    vehicle?.year ?? "", vehicle?.make ?? "", vehicle?.model ?? "", service ?? "", (c.created_at ?? "").slice(0, 10),
  ].map(escapeCsvValue).join(",");
}

export const ghlExportFilename = (d = new Date()) => `av-detailing-ghl-contacts-${d.toISOString().slice(0, 10)}.csv`;
