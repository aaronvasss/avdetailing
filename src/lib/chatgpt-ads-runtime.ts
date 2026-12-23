import {
  CHATGPT_ADS_CONFIG_URL, CHATGPT_ADS_COOKIES, CHATGPT_ADS_ORIGIN, CHATGPT_ADS_PIXEL_ID, CHATGPT_ADS_SDK_URL,
  adMeasurementPage, adReferrerSafe, opaqueEventId, type AdChoice,
} from "./chatgpt-ads-policy";

export interface AdsPort {
  origin: () => string;
  pathname: () => string;
  referrer: () => string;
  /** Global Privacy Control. */
  gpc: () => boolean;
  /** True only when OpenAI confirms automatic advanced matching is off for this pixel. */
  matchingOff: () => Promise<boolean>;
  /** Installs the command queue and the pixel script; safe to call again. */
  start: () => void;
  command: (...args: unknown[]) => void;
  /** Removes the pixel's cookies. */
  clear: () => void;
  sent: () => string[];
  markSent: (id: string) => void;
}

/**
 * Sole owner of the ChatGPT Ads pixel. Ports keep every test network-free.
 * Nothing loads or sends without the advertising choice; no user data is ever passed.
 */
export class ChatGptAdsRuntime {
  private loaded = false;
  private active = false;
  private checking = false;
  private blocked = false;
  private generation = 0;
  private queue: Array<() => void> = [];
  private claimed = new Set<string>();

  constructor(private port: AdsPort, private choice: AdChoice = "unset", private path = port.pathname()) {}

  private allowed() {
    return this.port.origin() === CHATGPT_ADS_ORIGIN && this.choice === "accepted" && !this.port.gpc() &&
      adMeasurementPage(this.path) && adReferrerSafe(this.port.referrer());
  }
  /** Whether a conversion on the current page could be sent. */
  canMeasure() { return this.allowed() && !this.blocked; }

  setChoice(choice: AdChoice) {
    this.choice = choice;
    if (choice !== "accepted" || this.port.gpc()) {
      this.generation++;
      this.queue = [];
      this.claimed.clear();
      // The pixel's documented switch: stops pings and removes its cookies.
      if (this.loaded && this.active) this.port.command("consent", false);
      this.active = false;
      if (choice === "declined" || this.port.gpc()) this.port.clear();
    }
    this.sync();
  }

  navigate(pathname: string) { this.path = pathname; this.sync(); }

  private sync() {
    if (!this.canMeasure() || this.active || this.checking) return;
    if (this.loaded) { this.port.command("consent", true); this.active = true; return; }
    this.checking = true;
    const generation = this.generation;
    const done = (ok: boolean) => {
      if (generation !== this.generation) { this.checking = false; this.sync(); return; }
      this.checking = false;
      // Matching would read form fields, so the pixel stays off unless it is confirmed off.
      if (!ok) { this.blocked = true; this.queue = []; return; }
      if (!this.allowed()) { this.queue = []; return; }
      this.port.start();
      this.port.command("consent", true);
      this.port.command("init", { pixelId: CHATGPT_ADS_PIXEL_ID });
      this.loaded = this.active = true;
      this.queue.splice(0).forEach(send => send());
    };
    this.port.matchingOff().then(done, () => done(false));
  }

  private async send(kind: "lead" | "order", key: string, name: string, data: object) {
    if (!key || !this.canMeasure()) return; // dropped, never replayed
    const generation = this.generation;
    let id: string;
    try { id = await opaqueEventId(kind, key); } catch { return; }
    if (generation !== this.generation || !this.canMeasure() || this.claimed.has(id) || this.port.sent().includes(id)) return;
    const fire = () => {
      try { this.port.command("measure", name, data, { event_id: id }); this.port.markSent(id); }
      catch { /* Measurement must never break the customer's action. */ }
    };
    this.sync();
    if (this.active) { this.claimed.add(id); fire(); }
    else if (this.checking) { this.claimed.add(id); this.queue.push(fire); }
  }

  /** A booking or quote request the server accepted. */
  lead(key: string) { return this.send("lead", key, "lead_created", { type: "customer_action" }); }
  /** A verified payment, in USD cents. */
  order(key: string, cents: number) {
    if (!Number.isSafeInteger(cents) || cents <= 0) return Promise.resolve();
    return this.send("order", key, "order_created", { type: "contents", amount: cents, currency: "USD" });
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
    gpc: () => (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true,
    matchingOff: async () => {
      const response = await fetch(CHATGPT_ADS_CONFIG_URL, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
      if (response.status === 404) return true; // no per-pixel settings: the pixel treats matching as off
      if (!response.ok) return false;
      return (await response.json())?.automatic_advanced_matching_enabled === false;
    },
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
