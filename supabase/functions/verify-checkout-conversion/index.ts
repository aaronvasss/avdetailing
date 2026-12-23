// Confirms with Stripe that a checkout return is a real paid booking, for ad
// measurement only. Public by design (guests pay too): the caller must present the
// unguessable checkout session ID, and gets back only an amount and an opaque ID.
// Reads only; never changes a booking, payment or Stripe object.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { CHECKOUT_SESSION_ID, orderEventId, paidCheckoutCents } from "./verify.ts";

const Body = z.object({ session_id: z.string().regex(CHECKOUT_SESSION_ID) }).strict();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const UNVERIFIED = { verified: false }; // one answer for every failure: no hints

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let input: unknown;
  try { input = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  const parsed = Body.safeParse(input);
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const sessionId = parsed.data.session_id;
  try {
    const stripe = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY")}` },
    });
    if (!stripe.ok) { await stripe.body?.cancel(); return json(UNVERIFIED); }
    const session = await stripe.json();
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: booking, error } = await supabase.from("bookings")
      .select("id, status, payment_status, stripe_checkout_session_id")
      .eq("stripe_checkout_session_id", sessionId).maybeSingle();
    if (error) throw error;
    const cents = paidCheckoutCents(sessionId, session, booking, Math.floor(Date.now() / 1000));
    if (cents === null || !booking) return json(UNVERIFIED);
    return json({ verified: true, amount_cents: cents, currency: "USD", event_id: await orderEventId(booking.id) });
  } catch {
    console.error("[verify-checkout-conversion] verification unavailable"); // no identifiers logged
    return json(UNVERIFIED);
  }
});
