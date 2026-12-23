// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://avdetailing.net/book" }
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AnalyticsConsentProvider, AnalyticsSettingsControl } from "@/components/analytics/AnalyticsConsent";
import { useAdConversions, usePaidOrderConversion } from "@/components/analytics/AdMeasurement";
import { AD_CONSENT_KEY, CHATGPT_ADS_PIXEL_ID, adChoiceRecord, opaqueEventId, readAdChoice } from "@/lib/chatgpt-ads-policy";
import { ANALYTICS_PREFERENCE_KEY } from "@/lib/analytics-policy";

const api = vi.hoisted(() => ({ answer: { verified: false } as unknown, calls: [] as unknown[][] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: async (...args: unknown[]) => {
  api.calls.push(args); return { data: api.answer, error: null };
} } } }));

const BOOKING = "0b6f2c1e-5d6a-4f0e-9a51-3d2b7c8e9f10";
const SESSION = "cs_live_a1B2c3D4e5F6g7H8i9J0k1L2m3N4";
const ORDER_ID = "av_order_8b20bd3f7e9ec57b328013a9fe3a8e9e";
type W = Window & { oaiq?: { q: ArrayLike<unknown>[] } };
const calls = () => ((window as W).oaiq?.q || []).map(args => Array.from(args));
const pixelScripts = () => document.querySelectorAll("script[src*='openai.com']").length;
let fetched: string[];
const setGpc = (on: boolean) => Object.defineProperty(navigator, "globalPrivacyControl", { value: on, configurable: true });

beforeEach(() => {
  fetched = [];
  api.answer = { verified: false }; api.calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => { fetched.push(String(url)); return new Response("{}", { status: 200 }); }));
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
    expect(fetched).toEqual([]); // the app itself calls nothing; only the pixel script is added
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

  it("tells visitors about automatic matching in English and Spanish before they choose", async () => {
    view();
    const en = await screen.findByRole("region", { name: "Ad measurement choice" });
    expect(en).toHaveTextContent(/reads contact details you type into our forms \(email, phone, name, city, state, ZIP\)/);
    expect(en).toHaveTextContent(/one-way code/);
    cleanup();
    view("/es");
    const es = await screen.findByRole("region", { name: "Elección de medición de anuncios" });
    expect(es).toHaveTextContent(/lee los datos de contacto que escriba en nuestros formularios/);
    expect(es).toHaveTextContent(/código irreversible/);
  });

  it("never hands the pixel customer details itself", async () => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    view();
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls()[1]).toEqual(["init", { pixelId: CHATGPT_ADS_PIXEL_ID }]);
    expect(JSON.stringify(calls())).not.toMatch(/user|sha256|email|phone/);
  });
});

describe("order_created on the confirmation page", () => {
  const orders = () => calls().filter(c => c[0] === "measure");
  const paid = { verified: true, amount_cents: 15541, currency: "USD", event_id: ORDER_ID };

  it("sends the server-verified amount once (guest or signed in), and not again on a revisit", async () => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    api.answer = paid;
    view("/booking/success", <Success />);
    await waitFor(() => expect(orders()).toHaveLength(1));
    expect(orders()[0]).toEqual(["measure", "order_created", { type: "contents", amount: 15541, currency: "USD" }, { event_id: ORDER_ID }]);
    expect(api.calls).toEqual([["verify-checkout-conversion", { body: { session_id: SESSION } }]]);
    expect(JSON.stringify(calls())).not.toContain(SESSION); // the session ID only ever goes to our backend
    expect(JSON.stringify(calls())).not.toContain(BOOKING);
    cleanup();
    view("/booking/success", <Success />);
    await new Promise(r => setTimeout(r, 50));
    expect(orders()).toHaveLength(1);
  });

  it.each([
    ["an unverified checkout (pending, failed, expired or unknown)", { verified: false }],
    ["a verified answer with an invalid amount", { ...paid, amount_cents: 0 }],
    ["a verified answer without a valid event ID", { ...paid, event_id: BOOKING }],
    ["an empty answer", null],
  ])("sends nothing for %s", async (_label, answer) => {
    localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord("accepted"));
    api.answer = answer;
    view("/booking/success", <Success />);
    await waitFor(() => expect(api.calls).toHaveLength(1));
    await new Promise(r => setTimeout(r, 50));
    expect(orders()).toEqual([]);
  });

  it.each([["without a choice", null, false], ["after Decline", adChoiceRecord("declined"), false], ["with Global Privacy Control", adChoiceRecord("accepted"), true]])(
    "asks the backend nothing %s", async (_label, saved, gpc) => {
      if (saved) localStorage.setItem(AD_CONSENT_KEY, saved);
      setGpc(gpc); api.answer = paid;
      view("/booking/success", <Success />);
      await new Promise(r => setTimeout(r, 50));
      expect(api.calls).toEqual([]); expect(orders()).toEqual([]);
    });
});
