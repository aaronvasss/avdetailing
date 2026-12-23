// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://avdetailing.net/book" }
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AnalyticsConsentProvider, AnalyticsSettingsControl } from "@/components/analytics/AnalyticsConsent";
import { useAdConversions, usePaidOrderConversion } from "@/components/analytics/AdMeasurement";
import { AD_CONSENT_KEY, CHATGPT_ADS_CONFIG_URL, CHATGPT_ADS_PIXEL_ID, adChoiceRecord, opaqueEventId, readAdChoice } from "@/lib/chatgpt-ads-policy";
import { ANALYTICS_PREFERENCE_KEY } from "@/lib/analytics-policy";

const db = vi.hoisted(() => ({ booking: null as unknown, records: [] as unknown[], reads: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  db.reads.push(table);
  const result = table === "bookings" ? { data: db.booking, error: null } : { data: db.records, error: null };
  const query: Record<string, unknown> = { select: () => query, eq: () => query, maybeSingle: async () => result,
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve) };
  return query;
} } }));

const BOOKING = "0b6f2c1e-5d6a-4f0e-9a51-3d2b7c8e9f10";
const SESSION = "cs_test_abc123";
type W = Window & { oaiq?: { q: ArrayLike<unknown>[] } };
const calls = () => ((window as W).oaiq?.q || []).map(args => Array.from(args));
const pixelScripts = () => document.querySelectorAll("script[src*='openai.com']").length;
let matching: unknown;
let fetched: string[];
const setGpc = (on: boolean) => Object.defineProperty(navigator, "globalPrivacyControl", { value: on, configurable: true });

beforeEach(() => {
  matching = { automatic_advanced_matching_enabled: false };
  fetched = [];
  db.booking = null; db.records = []; db.reads = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => { fetched.push(String(url)); return new Response(JSON.stringify(matching), { status: 200 }); }));
});
afterEach(() => {
  cleanup(); localStorage.clear(); vi.unstubAllGlobals(); setGpc(false);
  delete (window as W).oaiq; document.getElementById("av-chatgpt-ads-pixel")?.remove();
});

function Lead() { const ads = useAdConversions(); return <button onClick={() => void ads.lead(BOOKING)}>Submit booking</button>; }
function Success() { usePaidOrderConversion(SESSION); return <p>Thanks</p>; }
const view = (path = "/book", child = <Lead />) => render(<MemoryRouter initialEntries={[path]}><AnalyticsConsentProvider>
  <AnalyticsSettingsControl />{child}
</AnalyticsConsentProvider></MemoryRouter>);
const prompt = () => screen.queryByRole("region", { name: "Ad measurement choice" });

describe("ChatGPT ad measurement consent", () => {
  it("asks on a public booking page and contacts OpenAI only after Allow", async () => {
    view();
    expect(await screen.findByRole("region", { name: "Ad measurement choice" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await new Promise(r => setTimeout(r, 20));
    expect(fetched).toEqual([]); expect(pixelScripts()).toBe(0); expect((window as W).oaiq).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(pixelScripts()).toBe(1));
    expect(prompt()).toBeNull();
    expect(readAdChoice(localStorage)).toBe("accepted");
    expect(localStorage.getItem(ANALYTICS_PREFERENCE_KEY)).toBeNull(); // separate from analytics
    expect(fetched).toEqual([CHATGPT_ADS_CONFIG_URL]);
    expect(calls()).toEqual([["consent", true], ["init", { pixelId: CHATGPT_ADS_PIXEL_ID }]]);

    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await waitFor(() => expect(calls()).toHaveLength(3));
    await new Promise(r => setTimeout(r, 20));
    expect(calls().slice(2)).toEqual([["measure", "lead_created", { type: "customer_action" }, { event_id: await opaqueEventId("lead", BOOKING) }]]);
    expect(pixelScripts()).toBe(1);
  });

  it("Decline is saved, loads nothing and can be reversed and revoked in Privacy settings", async () => {
    view();
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    expect(readAdChoice(localStorage)).toBe("declined");
    expect(prompt()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await new Promise(r => setTimeout(r, 20));
    expect(fetched).toEqual([]); expect(pixelScripts()).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: "Privacy settings" }));
    expect(await screen.findByText("Current ad measurement choice: Declined")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Allow ad measurement" }));
    await waitFor(() => expect(pixelScripts()).toBe(1));

    fireEvent.click(screen.getByRole("button", { name: "Privacy settings" }));
    expect(await screen.findByText("Current ad measurement choice: Allowed")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Decline ad measurement" }));
    expect(readAdChoice(localStorage)).toBe("declined");
    expect(calls().at(-1)).toEqual(["consent", false]);
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await new Promise(r => setTimeout(r, 20));
    expect(calls().filter(c => c[0] === "measure")).toEqual([]);
  });

  it("accepting analytics does not allow ad measurement", async () => {
    localStorage.setItem(ANALYTICS_PREFERENCE_KEY, "accepted");
    view();
    expect(await screen.findByRole("region", { name: "Ad measurement choice" })).toBeVisible();
    await new Promise(r => setTimeout(r, 20));
    expect(fetched).toEqual([]); expect(pixelScripts()).toBe(0);
  });

  it("Global Privacy Control keeps it off without asking, even over a saved Allow", async () => {
    setGpc(true); localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await new Promise(r => setTimeout(r, 20));
    expect(prompt()).toBeNull(); expect(fetched).toEqual([]); expect(pixelScripts()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Privacy settings" }));
    expect(await screen.findByText(/Global Privacy Control/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Allow ad measurement" })).toBeDisabled();
  });

  it.each(["/admin", "/account", "/booking/manage?token=private", "/auth"])("neither asks nor loads on %s, even when allowed", async path => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    view(path);
    await new Promise(r => setTimeout(r, 20));
    expect(prompt()).toBeNull(); expect(fetched).toEqual([]); expect(pixelScripts()).toBe(0);
  });

  it("stays off while automatic advanced matching is on for the pixel", async () => {
    matching = { automatic_advanced_matching_enabled: true };
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Submit booking" }));
    await waitFor(() => expect(fetched).toEqual([CHATGPT_ADS_CONFIG_URL]));
    await new Promise(r => setTimeout(r, 20));
    expect(pixelScripts()).toBe(0); expect((window as W).oaiq).toBeUndefined();
  });
});

describe("order_created on the confirmation page", () => {
  const booking = { id: BOOKING, payment_status: "paid", payment_method: "online", stripe_checkout_session_id: SESSION };
  const record = { booking_id: BOOKING, amount_cents: 15541, currency: "usd", status: "succeeded", payment_type: "booking", stripe_checkout_session_id: SESSION };
  const orders = () => calls().filter(c => c[0] === "measure");

  it("sends the ledger amount once for a verified paid booking, and not again on a revisit", async () => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    db.booking = booking; db.records = [record];
    view("/booking/success", <Success />);
    await waitFor(() => expect(orders()).toHaveLength(1));
    expect(orders()[0]).toEqual(["measure", "order_created", { type: "contents", amount: 15541, currency: "USD" }, { event_id: await opaqueEventId("order", BOOKING) }]);
    expect(JSON.stringify(calls())).not.toContain(BOOKING);
    expect(JSON.stringify(calls())).not.toContain(SESSION);
    cleanup();
    view("/booking/success", <Success />);
    await new Promise(r => setTimeout(r, 50));
    expect(orders()).toHaveLength(1);
  });

  it.each([
    ["a pending payment", { ...booking, payment_status: "pending" }, [record]],
    ["a failed payment", { ...booking, payment_status: "failed" }, [record]],
    ["a visit with no booking", null, [record]],
    ["a paid booking with no ledger entry", booking, []],
  ])("sends nothing for %s", async (_label, b, records) => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    db.booking = b; db.records = records;
    view("/booking/success", <Success />);
    await waitFor(() => expect(db.reads).toContain("bookings"));
    await new Promise(r => setTimeout(r, 50));
    expect(orders()).toEqual([]);
  });

  it("reads no payment data without permission", async () => {
    db.booking = booking; db.records = [record];
    view("/booking/success", <Success />);
    await new Promise(r => setTimeout(r, 50));
    expect(db.reads).toEqual([]); expect(orders()).toEqual([]);
  });
});
