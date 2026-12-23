// Pure rules for reporting a paid checkout to ad measurement. No I/O, no Deno APIs.

/** Stripe Checkout Session IDs are long random strings: the proof of a legitimate return. */
export const CHECKOUT_SESSION_ID = /^cs_(?:live|test)_[A-Za-z0-9]{16,255}$/;
const MAX_AGE_SECONDS = 24 * 60 * 60;

export interface CheckoutSession {
  id?: unknown; object?: unknown; livemode?: unknown; mode?: unknown; status?: unknown; payment_status?: unknown;
  amount_total?: unknown; currency?: unknown; created?: unknown; metadata?: Record<string, unknown> | null;
}
export interface CheckoutBooking { id: string; status: string | null; payment_status: string | null; stripe_checkout_session_id: string | null }

/**
 * Cents Stripe actually collected for this booking checkout, or null. The session
 * must be a live, completed, paid, recent one-time booking payment, and the booking
 * Stripe names must be the one our own records tie to this exact session.
 */
export function paidCheckoutCents(sessionId: string, session: CheckoutSession | null | undefined,
  booking: CheckoutBooking | null | undefined, nowSeconds: number): number | null {
  if (!CHECKOUT_SESSION_ID.test(sessionId) || !session || !booking?.id) return null;
  if (session.id !== sessionId || session.object !== "checkout.session" || session.livemode !== true) return null;
  if (session.mode !== "payment" || session.status !== "complete" || session.payment_status !== "paid") return null;
  if (typeof session.currency !== "string" || session.currency.toLowerCase() !== "usd") return null;
  const meta = session.metadata || {};
  if (meta.booking_id !== booking.id || meta.payment_type === "tip" || "quote_id" in meta) return null;
  if (booking.stripe_checkout_session_id !== sessionId) return null;
  if (["cancelled", "canceled"].includes(String(booking.status)) || booking.payment_status === "refunded") return null;
  const age = nowSeconds - Number(session.created);
  if (!Number.isFinite(age) || age < -300 || age > MAX_AGE_SECONDS) return null;
  const cents = session.amount_total;
  return typeof cents === "number" && Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Same opaque ID on every return for one booking; cannot be turned back into the booking. */
export async function orderEventId(bookingId: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`av-detailing:order:${bookingId}`));
  return `av_order_${[...new Uint8Array(hash)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("")}`;
}
