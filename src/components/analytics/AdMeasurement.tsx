import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  AD_CONSENT_KEY, CHATGPT_ADS_ORIGIN, adChoiceRecord, adMeasurementPage, readAdChoice, verifiedPaidCents,
  type AdChoice, type PaidBookingRow, type PaymentRow,
} from "@/lib/chatgpt-ads-policy";
import { ChatGptAdsRuntime, browserAdsPort } from "@/lib/chatgpt-ads-runtime";

type AdConversions = Pick<ChatGptAdsRuntime, "lead" | "order" | "canMeasure">;
const OFF: AdConversions = { lead: async () => {}, order: async () => {}, canMeasure: () => false };
export const AdConversionsContext = createContext<AdConversions>(OFF);
/** Conversion senders for the ChatGPT Ads pixel; silent no-ops without the visitor's permission. */
export const useAdConversions = () => useContext(AdConversionsContext);

/** Owns the advertising choice (separate from analytics) and the pixel runtime. */
export function useAdMeasurement(pathname: string) {
  // Created with the saved choice so pages can ask canMeasure() in their first effect.
  const [runtime] = useState(() => new ChatGptAdsRuntime(browserAdsPort(), readAdChoice(window.localStorage), pathname));
  const [choice, setChoice] = useState<AdChoice>("unset");
  const [ready, setReady] = useState(false);
  const gpc = ready && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

  useEffect(() => {
    const apply = () => { const saved = readAdChoice(window.localStorage); runtime.setChoice(saved); setChoice(saved); };
    apply();
    setReady(true);
    const storageChanged = (event: StorageEvent) => { if (event.key === AD_CONSENT_KEY || event.key === null) apply(); };
    window.addEventListener("storage", storageChanged);
    return () => window.removeEventListener("storage", storageChanged);
  }, [runtime]);
  useEffect(() => { runtime.navigate(pathname); }, [runtime, pathname]);

  const choose = (next: "accepted" | "declined") => {
    runtime.setChoice(next); // stop before storage/UI on withdrawal
    try { window.localStorage.setItem(AD_CONSENT_KEY, adChoiceRecord(next)); }
    catch { /* Applies for this visit; a later visit asks again. */ }
    setChoice(next);
  };
  const conversions = useMemo<AdConversions>(() => ({
    lead: key => runtime.lead(key), order: (key, cents) => runtime.order(key, cents), canMeasure: () => runtime.canMeasure(),
  }), [runtime]);
  const promptVisible = ready && !gpc && choice === "unset" &&
    window.location.origin === CHATGPT_ADS_ORIGIN && adMeasurementPage(pathname);
  return { choice, gpc, choose, conversions, promptVisible };
}

const COPY = {
  en: { label: "Ad measurement choice", title: "Measure our ChatGPT ads?",
    body: "If you allow it, OpenAI's measurement tool records that a booking request or payment happened here, so we can tell whether our ChatGPT ads work. We never send your name, contact details or vehicle. Your choice does not affect booking.",
    policy: "Privacy Policy", decline: "Decline", allow: "Allow" },
  es: { label: "Elección de medición de anuncios", title: "¿Medir nuestros anuncios en ChatGPT?",
    body: "Si lo permite, la herramienta de medición de OpenAI registra que aquí se hizo una solicitud de reserva o un pago, para saber si nuestros anuncios en ChatGPT funcionan. Nunca enviamos su nombre, datos de contacto ni vehículo. Su elección no afecta la reserva.",
    policy: "Política de privacidad (en inglés)", decline: "Rechazar", allow: "Permitir" },
};

/** Non-blocking, equal-weight choice; never a modal and never preselected. */
export function AdMeasurementPrompt({ pathname, onChoose }: { pathname: string; onChoose: (choice: "accepted" | "declined") => void }) {
  const spanish = pathname === "/es" || pathname.startsWith("/es/");
  const t = spanish ? COPY.es : COPY.en;
  return <section role="region" aria-label={t.label} lang={spanish ? "es" : undefined}
    className="fixed inset-x-3 bottom-3 z-50 rounded-md border border-border bg-card p-4 text-card-foreground shadow-lg sm:left-4 sm:right-auto sm:max-w-sm">
    <h2 className="text-sm font-semibold">{t.title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t.body}{" "}
      <Link to="/privacy-policy" className="underline hover:text-primary">{t.policy}</Link>
    </p>
    <div className="mt-3 grid grid-cols-2 gap-3">
      <Button variant="outline" className="min-h-11" onClick={() => onChoose("declined")}>{t.decline}</Button>
      <Button variant="outline" className="min-h-11" onClick={() => onChoose("accepted")}>{t.allow}</Button>
    </div>
  </section>;
}

const RECHECKS = 5;
const RECHECK_MS = 3000;
/**
 * Reports order_created once for a checkout the payment processor confirmed, with
 * the amount from the payment ledger. Reads nothing unless measurement is permitted.
 */
export function usePaidOrderConversion(sessionId: string | null) {
  const ads = useAdConversions();
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async (left: number) => {
      if (cancelled || !ads.canMeasure()) return;
      try {
        const { data: booking } = await supabase.from("bookings")
          .select("id, payment_status, payment_method, stripe_checkout_session_id")
          .eq("stripe_checkout_session_id", sessionId).maybeSingle();
        const { data: records } = booking ? await supabase.from("payment_records")
          .select("booking_id, amount_cents, currency, status, payment_type, stripe_checkout_session_id")
          .eq("stripe_checkout_session_id", sessionId) : { data: null };
        const cents = verifiedPaidCents(sessionId, booking as PaidBookingRow | null, records as PaymentRow[] | null);
        if (cancelled) return;
        if (cents && booking) { void ads.order(booking.id, cents); return; }
      } catch { /* Unverified: nothing is reported. */ }
      // The processor's confirmation can arrive shortly after the customer returns.
      if (left > 0) timer = setTimeout(() => void attempt(left - 1), RECHECK_MS);
    };
    void attempt(RECHECKS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [sessionId, ads]);
}
