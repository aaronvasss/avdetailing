import { describe, expect, it } from "vitest";
import { ChatGptAdsRuntime, type AdsPort } from "@/lib/chatgpt-ads-runtime";
import {
  AD_CONSENT_KEY, AD_CONSENT_NOTICE, CHATGPT_ADS_PIXEL_ID, adChoiceRecord, adMeasurementPage, adReferrerSafe,
  opaqueEventId, readAdChoice,
} from "@/lib/chatgpt-ads-policy";
import { orderEventId, paidCheckoutCents } from "../../supabase/functions/verify-checkout-conversion/verify";

const BOOKING = "0b6f2c1e-5d6a-4f0e-9a51-3d2b7c8e9f10";
const SESSION = "cs_live_a1B2c3D4e5F6g7H8i9J0k1L2m3N4";
const ORDER_ID = "av_order_8b20bd3f7e9ec57b328013a9fe3a8e9e"; // sha256 of the booking, as the server returns it
function setup(over: Partial<Record<"origin" | "path" | "referrer", string>> & { gpc?: boolean; cannotHide?: boolean } = {}) {
  const state = { commands: [] as unknown[][], starts: 0, clears: 0, sent: [] as string[], hidden: 0, referrer: over.referrer ?? "", gpc: over.gpc ?? false };
  const port: AdsPort = {
    origin: () => over.origin ?? "https://avdetailing.net",
    pathname: () => over.path ?? "/book",
    referrer: () => state.referrer,
    hideReferrer: () => { state.hidden++; if (!over.cannotHide) state.referrer = ""; },
    gpc: () => state.gpc,
    start: () => { state.starts++; },
    command: (...args) => { state.commands.push(args); },
    clear: () => { state.clears++; },
    sent: () => state.sent,
    markSent: id => { state.sent.push(id); },
  };
  return { port, state, measures: () => state.commands.filter(c => c[0] === "measure") };
}
const settle = () => new Promise(r => setTimeout(r, 0));

describe("ChatGPT Ads pixel gate", () => {
  it("loads nothing until the advertising choice is accepted, then starts once with only the pixel ID", async () => {
    const { port, state } = setup();
    const runtime = new ChatGptAdsRuntime(port);
    runtime.navigate("/book"); runtime.navigate("/"); await settle();
    expect(state).toMatchObject({ starts: 0, commands: [] });
    runtime.setChoice("accepted"); runtime.navigate("/book"); runtime.navigate("/services"); await settle();
    expect(state.starts).toBe(1);
    expect(state.commands).toEqual([["consent", true], ["init", { pixelId: CHATGPT_ADS_PIXEL_ID }]]);
  });

  it.each([
    ["a declined choice", { }, "declined"],
    ["Global Privacy Control over a saved acceptance", { gpc: true }, "accepted"],
    ["a preview or other origin", { origin: "https://id-preview--x.lovable.app" }, "accepted"],
    ["the www host", { origin: "https://www.avdetailing.net" }, "accepted"],
    ["the admin area", { path: "/admin" }, "accepted"],
    ["the customer account", { path: "/account" }, "accepted"],
    ["a manage link", { path: "/booking/manage" }, "accepted"],
    ["a cancel link carrying a booking ID", { path: `/cancel/${BOOKING}` }, "accepted"],
    ["sign-in", { path: "/auth" }, "accepted"],
    ["a referrer carrying an ID that cannot be hidden", { referrer: `https://avdetailing.net/cancel/${BOOKING}`, cannotHide: true }, "accepted"],
  ] as const)("stays off for %s", async (_label, over, choice) => {
    const { port, state, measures } = setup(over);
    const runtime = new ChatGptAdsRuntime(port);
    runtime.setChoice(choice); runtime.navigate(port.pathname());
    await runtime.lead(BOOKING); runtime.order(ORDER_ID, 15000); await settle();
    expect(state.starts).toBe(0);
    expect(measures()).toEqual([]);
    expect(runtime.canMeasure()).toBe(false);
  });

  it.each([`https://avdetailing.net/booking/manage?token=x`, "https://checkout.stripe.com/c/pay/cs_live_secret"])(
    "hides the unsafe referrer %s before the pixel can read it", async referrer => {
      const { port, state } = setup({ path: "/booking/success", referrer });
      const runtime = new ChatGptAdsRuntime(port, "accepted");
      expect(state.starts).toBe(0);
      runtime.navigate("/booking/success");
      expect(state.referrer).toBe("");
      expect(state.starts).toBe(1);
    });

  it("switches the pixel off on private pages, sends nothing there, and back on for public pages", async () => {
    const { port, state, measures } = setup();
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/book");
    for (const path of ["/admin", "/account", "/auth", `/cancel/${BOOKING}`]) {
      runtime.navigate(path);
      expect(state.commands.at(-1)).toEqual(["consent", false]); // also stops form matching
      await runtime.lead(BOOKING); runtime.order(ORDER_ID, 15000);
      expect(measures()).toEqual([]);
      runtime.navigate("/book");
      expect(state.commands.at(-1)).toEqual(["consent", true]);
    }
    expect(state.starts).toBe(1);
    expect(state.clears).toBe(0);
  });

  it("revoking stops the pixel, clears its cookies and drops later events; re-allowing does not replay them", async () => {
    const { port, state, measures } = setup();
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/book"); await settle();
    runtime.setChoice("declined");
    expect(state.commands.at(-1)).toEqual(["consent", false]);
    expect(state.clears).toBe(1);
    await runtime.lead(BOOKING);
    runtime.setChoice("accepted"); await settle();
    expect(state.starts).toBe(1); // script is never injected twice
    expect(state.commands.at(-1)).toEqual(["consent", true]);
    expect(measures()).toEqual([]);
  });
});

describe("ChatGPT Ads conversions", () => {
  it("sends lead_created once per booking with an opaque stable ID and no personal data", async () => {
    const { port, state, measures } = setup();
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/book");
    await Promise.all([runtime.lead(BOOKING), runtime.lead(BOOKING)]); await settle();
    await runtime.lead(BOOKING);
    const id = await opaqueEventId("lead", BOOKING);
    expect(measures()).toEqual([["measure", "lead_created", { type: "customer_action" }, { event_id: id }]]);
    expect(id).toMatch(/^av_lead_[0-9a-f]{32}$/);
    expect(JSON.stringify(state.commands)).not.toContain(BOOKING);
    expect(JSON.stringify(state.commands)).not.toMatch(/user|email|phone|sha256/);
  });

  it("does not resend after a refresh or revisit in the same browser", async () => {
    const first = setup();
    const a = new ChatGptAdsRuntime(first.port, "accepted");
    a.navigate("/booking/success"); a.order(ORDER_ID, 15541);
    expect(first.measures()).toHaveLength(1);
    const again = setup({ path: "/booking/success" });
    again.state.sent.push(...first.state.sent); // same browser storage
    const b = new ChatGptAdsRuntime(again.port, "accepted");
    b.navigate("/booking/success"); b.order(ORDER_ID, 15541);
    expect(again.measures()).toEqual([]);
  });

  it("sends order_created with the verified amount in USD cents and the server's opaque ID", async () => {
    const { port, measures } = setup({ path: "/booking/success", referrer: "https://checkout.stripe.com/" });
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/booking/success");
    runtime.order(ORDER_ID, 15541);
    expect(measures()).toEqual([["measure", "order_created", { type: "contents", amount: 15541, currency: "USD" }, { event_id: ORDER_ID }]]);
    expect(ORDER_ID).toBe(await orderEventId(BOOKING));
    expect(ORDER_ID).toBe(await opaqueEventId("order", BOOKING));
    expect(ORDER_ID).not.toBe(await opaqueEventId("lead", BOOKING));
    expect(ORDER_ID).not.toContain(BOOKING);
  });

  it.each([[ORDER_ID, 0], [ORDER_ID, -5], [ORDER_ID, 155.41], [ORDER_ID, Number.NaN], [BOOKING, 15541], [SESSION, 15541], ["", 15541]])(
    "never sends an order for %s / %s", async (id, cents) => {
      const { port, measures } = setup({ path: "/booking/success" });
      const runtime = new ChatGptAdsRuntime(port, "accepted");
      runtime.navigate("/booking/success"); runtime.order(id, cents);
      expect(measures()).toEqual([]);
    });
});

describe("server-side paid checkout verification", () => {
  const NOW = 1_798_000_000;
  const session = { id: SESSION, object: "checkout.session", livemode: true, mode: "payment", status: "complete", payment_status: "paid",
    amount_total: 15541, currency: "usd", created: NOW - 120, metadata: { booking_id: BOOKING } };
  // Guest and signed-in bookings verify the same way: no account is involved.
  const booking = { id: BOOKING, status: "confirmed", payment_status: "paid", stripe_checkout_session_id: SESSION };
  it("returns the cents Stripe collected for a guest's paid checkout", () => {
    expect(paidCheckoutCents(SESSION, session, booking, NOW)).toBe(15541);
  });
  it("does not wait for our own records to catch up once Stripe confirms payment", () => {
    expect(paidCheckoutCents(SESSION, session, { ...booking, status: "pending_payment", payment_status: "pending" }, NOW)).toBe(15541);
  });
  it.each([
    ["an unpaid session", { ...session, payment_status: "unpaid" }, booking],
    ["an open (abandoned) session", { ...session, status: "open", payment_status: "unpaid" }, booking],
    ["an expired session", { ...session, status: "expired", payment_status: "unpaid" }, booking],
    ["a test-mode session", { ...session, livemode: false }, booking],
    ["a subscription session", { ...session, mode: "subscription" }, booking],
    ["a tip payment", { ...session, metadata: { booking_id: BOOKING, payment_type: "tip" } }, booking],
    ["a deposit payment", { ...session, metadata: { quote_id: "q1", booking_id: BOOKING } }, booking],
    ["a non-USD payment", { ...session, currency: "cad" }, booking],
    ["a zero amount", { ...session, amount_total: 0 }, booking],
    ["a session Stripe returned for another ID", { ...session, id: "cs_live_zzzzzzzzzzzzzzzzzzzzzzzz" }, booking],
    ["a session older than a day", { ...session, created: NOW - 90_000 }, booking],
    ["a session for a different booking", { ...session, metadata: { booking_id: "other" } }, booking],
    ["a booking tied to another checkout", session, { ...booking, stripe_checkout_session_id: "cs_live_otherotherotherother" }],
    ["a cancelled booking", session, { ...booking, status: "cancelled" }],
    ["a refunded booking", session, { ...booking, payment_status: "refunded" }],
    ["no booking for the session", session, null],
    ["no Stripe session", null, booking],
  ])("verifies nothing for %s", (_label, s, b) => {
    expect(paidCheckoutCents(SESSION, s, b, NOW)).toBeNull();
  });
  it.each([BOOKING, "cs_live_short", "cs_live_abc/../x", ""])("rejects the malformed session ID %s", id => {
    expect(paidCheckoutCents(id, { ...session, id }, { ...booking, stripe_checkout_session_id: id }, NOW)).toBeNull();
  });
});

describe("advertising choice and page rules", () => {
  const store = (value: string | null) => ({ getItem: () => value });
  it("reads only an explicit, current choice", () => {
    expect(readAdChoice(store(null))).toBe("unset");
    expect(readAdChoice(store("accepted"))).toBe("unset");
    expect(readAdChoice(store(adChoiceRecord("accepted")))).toBe("accepted");
    expect(readAdChoice(store(adChoiceRecord("declined")))).toBe("declined");
    expect(readAdChoice(store(JSON.stringify({ choice: "accepted", notice: "older" })))).toBe("unset");
    expect(JSON.parse(adChoiceRecord("accepted", new Date("2026-12-23T12:00:00Z"))))
      .toEqual({ choice: "accepted", at: "2026-12-23T12:00:00.000Z", notice: AD_CONSENT_NOTICE });
    expect(AD_CONSENT_KEY).not.toBe("av-optional-analytics-v1"); // never the analytics answer
  });
  it("covers marketing and booking pages only", () => {
    for (const path of ["/", "/book", "/booking/success", "/services", "/es", "/guides", "/car-detailing-baton-rouge"])
      expect(adMeasurementPage(path)).toBe(true);
    for (const path of ["/admin", "/account", "/worker", "/auth", "/reset-password", "/booking/manage", "/booking/cancel",
      "/booking/canceled", `/cancel/${BOOKING}`, `/rate/${BOOKING}`, "/unknown"]) expect(adMeasurementPage(path)).toBe(false);
  });
  it("accepts only referrers that cannot carry an identifier", () => {
    for (const ok of ["", "https://chatgpt.com/", "https://checkout.stripe.com/", "android-app://com.openai.chatgpt/", "https://avdetailing.net/book"])
      expect(adReferrerSafe(ok)).toBe(true);
    for (const bad of ["https://avdetailing.net/booking/manage?token=x", "https://avdetailing.net/account", "https://mail.example.com/thread/abc",
      "https://checkout.stripe.com/c/pay/cs_live_1", "https://user:pw@example.com/", "not a url"]) expect(adReferrerSafe(bad)).toBe(false);
  });
});
