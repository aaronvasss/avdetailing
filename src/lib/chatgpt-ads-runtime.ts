import {
  CHATGPT_ADS_COOKIES, CHATGPT_ADS_ORIGIN, CHATGPT_ADS_PIXEL_ID, CHATGPT_ADS_SDK_URL,
  adMeasurementPage, adReferrerSafe, opaqueEventId, type AdChoice,
} from "./chatgpt-ads-policy";

export interface AdsPort {
  origin: () => string;
  pathname: () => string;
  referrer: () => string;
  /** Hides a referrer the pixel must not report; referrer() must then return "". */
  hideReferrer: () => void;
  /** Global Privacy Control. */
  gpc: () => boolean;
  /** Installs the command queue and the pixel script; safe to call again. */
  start: () => void;
  command: (...args: unknown[]) => void;
  /** Removes the pixel's cookies. */
  clear: () => void;
  sent: () => string[];
  markSent: (id: string) => void;
}

const ORDER_EVENT_ID = /^av_order_[0-9a-f]{32}$/;

/**
 * Sole owner of the ChatGPT Ads pixel. Ports keep every test network-free.
 * Nothing loads or sends without the advertising choice, and this code never hands
 * the pixel customer data: only OpenAI's own automatic matching (owner-approved,
 * disclosed in the consent notice) reads form fields, and only on public pages.
 */
export class ChatGptAdsRuntime {
  private loaded = false;
  private active = false;
  private generation = 0;
  private claimed = new Set<string>();

  constructor(private port: AdsPort, private choice: AdChoice = "unset", private path = port.pathname()) {}

  private permitted() {
    return this.port.origin() === CHATGPT_ADS_ORIGIN && this.choice === "accepted" && !this.port.gpc();
  }
  private referrerOk() {
    if (adReferrerSafe(this.port.referrer())) return true;
    this.port.hideReferrer(); // e.g. a return address that carries a session; stay off if it cannot be hidden
    return adReferrerSafe(this.port.referrer());
  }
  /** Whether a conversion on the current page could be sent. */
  canMeasure() { return this.permitted() && adMeasurementPage(this.path) && this.referrerOk(); }

  /** The pixel's documented switch: stops pings and form matching, and removes its cookies. */
  private pause() {
    if (!this.active) return;
    this.port.command("consent", false);
    this.active = false;
  }

  setChoice(choice: AdChoice) {
    this.choice = choice;
    if (!this.permitted()) {
      this.generation++;
      this.claimed.clear();
      this.pause();
      if (choice === "declined" || this.port.gpc()) this.port.clear();
    }
    this.sync();
  }

  navigate(pathname: string) {
    this.path = pathname;
    // Private pages (admin, account, sign-in, links carrying IDs): the pixel must not observe them.
    if (!adMeasurementPage(pathname)) this.pause();
    this.sync();
  }

  private sync() {
    if (this.active || !this.canMeasure()) return;
    if (!this.loaded) {
      this.port.start();
      this.port.command("consent", true);
      this.port.command("init", { pixelId: CHATGPT_ADS_PIXEL_ID }); // never a `user` object
      this.loaded = true;
    } else this.port.command("consent", true);
    this.active = true;
  }

  private fire(id: string, name: string, data: object) {
    if (!this.canMeasure() || this.claimed.has(id) || this.port.sent().includes(id)) return; // dropped, never replayed
    this.sync();
    if (!this.active) return;
    this.claimed.add(id);
    try { this.port.command("measure", name, data, { event_id: id }); this.port.markSent(id); }
    catch { /* Measurement must never break the customer's action. */ }
  }

  /** A booking or quote request the server accepted. */
  async lead(key: string) {
    if (!key || !this.canMeasure()) return;
    const generation = this.generation;
    let id: string;
    try { id = await opaqueEventId("lead", key); } catch { return; }
    if (generation === this.generation) this.fire(id, "lead_created", { type: "customer_action" });
  }
  /** A payment the server verified with the payment processor: its opaque ID and USD cents. */
  order(eventId: string, cents: number) {
    if (!ORDER_EVENT_ID.test(String(eventId)) || !Number.isSafeInteger(cents) || cents <= 0) return;
    this.fire(eventId, "order_created", { type: "contents", amount: cents, currency: "USD" });
  }
}

const SENT_KEY = "av-ad-measurement-sent-v1";
type PixelWindow = Window & { oaiq?: ((...args: unknown[]) => void) & { q?: unknown[] } };

export function browserAdsPort(): AdsPort {
  const w = window as PixelWindow;
  const sent = (): string[] => {
    try { const ids = JSON.parse(window.localStorage.getItem(SENT_KEY) || "[]"); return Array.isArray(ids) ? ids : []; }
    catch { return []; }
  };
  return {
    origin: () => window.location.origin,
    pathname: () => window.location.pathname,
    referrer: () => document.referrer,
    hideReferrer: () => {
      try { Object.defineProperty(document, "referrer", { configurable: true, get: () => "" }); }
      catch { /* Left as is: the pixel then stays off for this page. */ }
    },
    gpc: () => (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true,
    start: () => {
      if (!w.oaiq) {
        const queue = function () { queue.q.push(arguments); } as unknown as NonNullable<PixelWindow["oaiq"]> & { q: unknown[] };
        queue.q = [];
        w.oaiq = queue;
      }
      if (document.getElementById("av-chatgpt-ads-pixel")) return;
      const script = document.createElement("script");
      script.id = "av-chatgpt-ads-pixel";
      script.async = true;
      script.referrerPolicy = "no-referrer";
      script.src = CHATGPT_ADS_SDK_URL;
      document.head.appendChild(script);
    },
    command: (...args) => { w.oaiq?.(...args); },
    clear: () => {
      const host = window.location.hostname;
      for (const name of CHATGPT_ADS_COOKIES) for (const domain of ["", `; domain=${host}`, `; domain=.${host}`])
        document.cookie = `${name}=; path=/; max-age=0${domain}`;
    },
    sent,
    markSent: id => {
      try { window.localStorage.setItem(SENT_KEY, JSON.stringify([...sent().filter(x => x !== id), id].slice(-100))); }
      catch { /* Without storage, OpenAI still ignores a repeated event ID. */ }
    },
  };
}
