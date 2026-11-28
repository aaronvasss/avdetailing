import { describe, it, expect } from "vitest";
import { GHL_CSV_HEADER, clientToGhlRow, e164OrBlank, ghlExportFilename } from "@/lib/ghl-contacts-export";
import { buildWebhookPayload } from "../../supabase/functions/_shared/ghl-webhook";

const base = { id: "1", first_name: null, last_name: null, full_name: "Jane Mary Doe", email: "j@x.com", phone: "(225) 555-1234",
  address_line1: "1 Main", address_line2: "Apt 2", city: "Baton Rouge", state: "LA", zip: "70801", source: null, created_at: "2026-03-04T10:00:00Z" };

describe("GHL contact export", () => {
  it("uses the exact header", () => expect(GHL_CSV_HEADER).toBe("First Name,Last Name,Email,Phone,Address,City,State,Postal Code,Country,Source,Tags,Vehicle Year,Vehicle Make,Vehicle Model,Service Requested,Created Date"));
  it("builds a row", () => {
    expect(clientToGhlRow(base, { year: 2020, make: "Ford", model: "F-150" }, "Gold Detail")).toBe(
      '"Jane","Mary Doe","j@x.com","+12255551234","1 Main Apt 2","Baton Rouge","LA","70801","United States","Website","av detailing,website","2020","Ford","F-150","Gold Detail","2026-03-04"');
  });
  it("blanks short phones", () => expect(e164OrBlank("555-1234")).toBe(""));
  it("skips rows without name, email and phone", () => expect(clientToGhlRow({ ...base, full_name: null, email: null, phone: null })).toBeNull());
  it("doubles inner quotes", () => expect(clientToGhlRow({ ...base, first_name: 'Al "Bo"' })).toContain('"Al ""Bo"""'));
  it("names the file by date", () => expect(ghlExportFilename(new Date("2026-11-28T12:00:00Z"))).toBe("av-detailing-ghl-contacts-2026-11-28.csv"));
});

describe("GHL webhook payload", () => {
  it("is flat with E.164, country and tags", () => {
    const p = buildWebhookPayload({ event: "new_booking", full_name: "Bob Lee", phone: "2255551234", source: "Referral", appointment_date: "2026-12-01", appointment_time: "09:30:00" });
    expect(p).toMatchObject({ first_name: "Bob", last_name: "Lee", phone: "+12255551234", country: "United States", tags: ["av detailing", "referral"], appointment_time: "09:30", event: "new_booking" });
  });
});
