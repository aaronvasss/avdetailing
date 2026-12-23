import { ANALYTICS_ORIGIN, ANALYTICS_PUBLIC_PAGES } from "./analytics-policy";
import { CARE_GUIDES, GUIDES_INDEX } from "./guides";
import { SPANISH_PAGES } from "./language-pages";

/** ChatGPT Ads Measurement Pixel (https://developers.openai.com/ads/measurement-pixel). */
export const CHATGPT_ADS_PIXEL_ID = "3KD2tY9ncZ8kwiFcWsrB6a";
export const CHATGPT_ADS_ORIGIN = ANALYTICS_ORIGIN;
export const CHATGPT_ADS_SDK_URL = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
export const CHATGPT_ADS_CONFIG_URL = `https://bzrcdn.openai.com/pixel-config/v1/${CHATGPT_ADS_PIXEL_ID}.json`;
export const CHATGPT_ADS_COOKIES = ["__oppref", "__obref", "__oppcref"] as const;

/** Exact public marketing/booking paths only; never portals, auth or paths that carry an ID. */
const AD_PAGES: ReadonlySet<string> = new Set([
  ...Object.keys(ANALYTICS_PUBLIC_PAGES),
  GUIDES_INDEX.path, ...CARE_GUIDES.map(g => g.path), ...SPANISH_PAGES.map(p => p.path),
  "/booking/success",
]);
export const adMeasurementPage = (pathname: string) => AD_PAGES.has(pathname);

/**
 * The pixel reports the referrer's origin + path. Allow it only when that cannot
 * carry an identifier: none, a bare external origin, or one of our public pages.
 */
export function adReferrerSafe(referrer: string): boolean {
  if (!referrer) return true;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return true; // not reported by the pixel
    if (url.username || url.password) return false;
    return url.origin === CHATGPT_ADS_ORIGIN ? adMeasurementPage(url.pathname) : url.pathname === "/";
  } catch { return false; }
}

export type AdChoice = "accepted" | "declined" | "unset";
export const AD_CONSENT_KEY = "av-ad-measurement-v1";
/** Version of the notice shown with the choice; acceptance of another notice does not carry over. */
export const AD_CONSENT_NOTICE = "2026-12-23";
export function readAdChoice(storage: Pick<Storage, "getItem">): AdChoice {
  try {
    const saved = JSON.parse(storage.getItem(AD_CONSENT_KEY) || "null");
    if (saved?.choice === "declined") return "declined";
    return saved?.choice === "accepted" && saved.notice === AD_CONSENT_NOTICE ? "accepted" : "unset";
  } catch { return "unset"; }
}
export const adChoiceRecord = (choice: "accepted" | "declined", now = new Date()) =>
  JSON.stringify({ choice, at: now.toISOString(), notice: AD_CONSENT_NOTICE });

/** Stable per conversion, and not reversible to the booking it came from. */
export async function opaqueEventId(kind: "lead" | "order", key: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`av-detailing:${kind}:${key}`));
  return `av_${kind}_${[...new Uint8Array(hash)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("")}`;
}

export interface PaidBookingRow { id: string; payment_status: string | null; payment_method: string | null; stripe_checkout_session_id: string | null }
export interface PaymentRow { booking_id: string | null; amount_cents: number | null; currency: string | null; status: string | null; payment_type: string | null; stripe_checkout_session_id: string | null }

/**
 * Cents actually collected for this checkout, or null. Requires the booking the
 * payment processor marked paid AND its single matching ledger entry; a booking
 * price, a pending/failed/refunded status or a page visit is never a payment.
 */
export function verifiedPaidCents(sessionId: string | null, booking: PaidBookingRow | null | undefined, records: PaymentRow[] | null | undefined): number | null {
  if (!sessionId || !booking?.id || booking.payment_status !== "paid" || booking.payment_method !== "online" ||
    booking.stripe_checkout_session_id !== sessionId) return null;
  const paid = (records || []).filter(r => r.booking_id === booking.id && r.stripe_checkout_session_id === sessionId &&
    r.payment_type === "booking" && r.status === "succeeded" && String(r.currency).toLowerCase() === "usd");
  if (paid.length !== 1) return null;
  const cents = paid[0].amount_cents;
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}
