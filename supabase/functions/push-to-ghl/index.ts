import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { buildWebhookPayload } from "../_shared/ghl-webhook.ts";

const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.object({ event: z.enum(["new_client", "new_booking"]), id: z.string().uuid() });

// Called only by database triggers (private scheduler credential). Never blocks the original write.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });
  const auth = req.headers.get("X-Reminder-Scheduler");
  if (!auth) return reply(401, { error: "Unauthorized." });
  const { data: cred } = await db.from("portal_scheduler_credentials").select("token").eq("id", true).maybeSingle();
  if (!cred || cred.token !== auth) return reply(401, { error: "Unauthorized." });
  const url = Deno.env.get("GHL_WEBHOOK_URL");
  if (!url) return reply(200, { skipped: "not_configured" });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply(400, { error: "Invalid request." });
  const { event, id } = parsed.data;
  try {
    let payload;
    if (event === "new_client") {
      const { data: c } = await db.from("clients").select("*").eq("id", id).maybeSingle();
      if (!c) return reply(200, { skipped: "not_found" });
      const { data: v } = await db.from("customer_vehicles").select("year,make,model").eq("client_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      payload = buildWebhookPayload({ event, ...c, full_name: c.full_name, address: [c.address_line1, c.address_line2].filter(Boolean).join(" "), postal_code: c.zip,
        vehicle_year: v?.year, vehicle_make: v?.make, vehicle_model: v?.model });
    } else {
      const { data: b } = await db.from("bookings").select("*, services(name), clients(first_name,last_name,full_name,email,phone,source)").eq("id", id).maybeSingle();
      if (!b) return reply(200, { skipped: "not_found" });
      const c = (b as any).clients ?? {};
      let profile: any = null;
      if (b.user_id && !b.guest_email) ({ data: profile } = await db.from("profiles").select("full_name,email,phone").eq("user_id", b.user_id).maybeSingle());
      payload = buildWebhookPayload({ event,
        first_name: b.guest_name ? null : c.first_name, last_name: b.guest_name ? null : c.last_name,
        full_name: b.guest_name ?? c.full_name ?? profile?.full_name,
        email: b.guest_email ?? c.email ?? profile?.email, phone: b.guest_phone ?? c.phone ?? profile?.phone,
        address: b.service_address, city: b.service_city, state: b.service_state, postal_code: b.service_zip,
        source: c.source ?? "Website", vehicle_year: b.vehicle_year, vehicle_make: b.vehicle_make, vehicle_model: b.vehicle_model,
        service_requested: (b as any).services?.name, appointment_date: b.scheduled_date, appointment_time: b.scheduled_time });
    }
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    if (!res.ok) console.error(`push-to-ghl ${event} failed: HTTP ${res.status}`);
    return reply(200, { delivered: res.ok });
  } catch (e) {
    console.error(`push-to-ghl ${event} error: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    return reply(200, { delivered: false });
  }
});
