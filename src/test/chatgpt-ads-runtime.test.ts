import { describe, expect, it } from "vitest";
import { ChatGptAdsRuntime, type AdsPort } from "@/lib/chatgpt-ads-runtime";
import {
  AD_CONSENT_KEY, AD_CONSENT_NOTICE, CHATGPT_ADS_PIXEL_ID, adChoiceRecord, adMeasurementPage, adReferrerSafe,
  opaqueEventId, readAdChoice, verifiedPaidCents,
} from "@/lib/chatgpt-ads-policy";

const BOOKING = "0b6f2c1e-5d6a-4f0e-9a51-3d2b7c8e9f10";
const SESSION = "cs_test_abc123";
function setup(over: Partial<Record<"origin" | "path" | "referrer", string>> & { gpc?: boolean; matchingOff?: boolean | "fail" } = {}) {
  const state = { commands: [] as unknown[][], starts: 0, clears: 0, sent: [] as string[], checks: 0, gpc: over.gpc ?? false };
  const port: AdsPort = {
    origin: () => over.origin ?? "https://avdetailing.net",
    pathname: () => over.path ?? "/book",
    referrer: () => over.referrer ?? "",
    gpc: () => state.gpc,
    matchingOff: () => { state.checks++; return over.matchingOff === "fail" ? Promise.reject(new Error("offline")) : Promise.resolve(over.matchingOff ?? true); },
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
    expect(state).toMatchObject({ starts: 0, checks: 0, commands: [] });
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
    ["a referrer path that carries an ID", { referrer: `https://avdetailing.net/cancel/${BOOKING}` }, "accepted"],
    ["an external referrer with a path", { referrer: "https://mail.example.com/thread/abc" }, "accepted"],
  ] as const)("stays off for %s", async (_label, over, choice) => {
    const { port, state, measures } = setup(over);
    const runtime = new ChatGptAdsRuntime(port);
    runtime.setChoice(choice); runtime.navigate(port.pathname());
    await runtime.lead(BOOKING); await runtime.order(BOOKING, 15000); await settle();
    expect(state.starts).toBe(0);
    expect(measures()).toEqual([]);
    expect(runtime.canMeasure()).toBe(false);
  });

  it.each([[false], ["fail"]] as const)("stays off when automatic matching is not confirmed off (%s)", async matchingOff => {
    const { port, state, measures } = setup({ matchingOff });
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/book"); await runtime.lead(BOOKING); await settle();
    expect(state.starts).toBe(0);
    expect(state.commands).toEqual([]);
    expect(measures()).toEqual([]);
    expect(runtime.canMeasure()).toBe(false);
  });

  it("does not measure on private pages after loading on a public one", async () => {
    const { port, measures } = setup();
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/book"); await settle();
    runtime.navigate("/admin");
    await runtime.lead(BOOKING); await runtime.order(BOOKING, 15000);
    expect(measures()).toEqual([]);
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
    a.navigate("/booking/success"); await a.order(BOOKING, 15541); await settle();
    expect(first.measures()).toHaveLength(1);
    const again = setup({ path: "/booking/success" });
    again.state.sent.push(...first.state.sent); // same browser storage
    const b = new ChatGptAdsRuntime(again.port, "accepted");
    b.navigate("/booking/success"); await b.order(BOOKING, 15541); await settle();
    expect(again.measures()).toEqual([]);
  });

  it("sends order_created with the paid amount in USD cents and a different ID than the lead", async () => {
    const { port, measures } = setup({ path: "/booking/success", referrer: "https://checkout.stripe.com/" });
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/booking/success");
    await runtime.order(BOOKING, 15541); await settle();
    const id = await opaqueEventId("order", BOOKING);
    expect(measures()).toEqual([["measure", "order_created", { type: "contents", amount: 15541, currency: "USD" }, { event_id: id }]]);
    expect(id).not.toBe(await opaqueEventId("lead", BOOKING));
  });

  it.each([0, -5, 155.41, Number.NaN])("never sends an order for the invalid amount %s", async cents => {
    const { port, measures } = setup({ path: "/booking/success" });
    const runtime = new ChatGptAdsRuntime(port, "accepted");
    runtime.navigate("/booking/success"); await runtime.order(BOOKING, cents); await settle();
    expect(measures()).toEqual([]);
  });
});

describe("verified payment", () => {
  const booking = { id: BOOKING, payment_status: "paid", payment_method: "online", stripe_checkout_session_id: SESSION };
  const record = { booking_id: BOOKING, amount_cents: 15541, currency: "usd", status: "succeeded", payment_type: "booking", stripe_checkout_session_id: SESSION };
  it("returns the ledger amount for a paid online booking", () => {
    expect(verifiedPaidCents(SESSION, booking, [record])).toBe(15541);
  });
  it.each([
    ["pending payment", { ...booking, payment_status: "pending" }, [record]],
    ["failed payment", { ...booking, payment_status: "failed" }, [record]],
    ["expired checkout", { ...booking, payment_status: "expired" }, [record]],
    ["unpaid pay-later booking", { ...booking, payment_status: "unpaid", payment_method: "in_person" }, [record]],
    ["refunded payment", { ...booking, payment_status: "refunded" }, [record]],
    ["marked paid outside checkout", { ...booking, payment_method: "in_person" }, [record]],
    ["another checkout session", { ...booking, stripe_checkout_session_id: "cs_other" }, [record]],
    ["no booking found (a mere visit)", null, [record]],
    ["paid with no ledger entry", booking, []],
    ["a tip entry only", booking, [{ ...record, payment_type: "tip" }]],
    ["an unsuccessful ledger entry", booking, [{ ...record, status: "failed" }]],
    ["a non-USD entry", booking, [{ ...record, currency: "cad" }]],
    ["a zero amount", booking, [{ ...record, amount_cents: 0 }]],
    ["duplicate ledger entries", booking, [record, record]],
  ])("reports nothing for %s", (_label, b, records) => {
    expect(verifiedPaidCents(SESSION, b, records)).toBeNull();
  });
  it("reports nothing without a checkout session", () => {
    expect(verifiedPaidCents(null, booking, [record])).toBeNull();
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
    for (const bad of ["https://avdetailing.net/booking/manage?token=x", "https://avdetailing.net/account",
      "https://checkout.stripe.com/c/pay/cs_live_1", "https://user:pw@example.com/", "not a url"]) expect(adReferrerSafe(bad)).toBe(false);
  });
});
