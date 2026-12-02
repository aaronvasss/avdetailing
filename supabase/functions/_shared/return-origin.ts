// Allowlisted return origins for Stripe checkout/portal redirects.
const ALLOWED = new Set([
  "https://avdetailing.net",
  "https://www.avdetailing.net",
  "https://avdetailing.lovable.app",
  "https://id-preview--5268592b-be3a-4302-8986-c547b2ca2e04.lovable.app",
]);
export const DEFAULT_RETURN_ORIGIN = "https://avdetailing.net";

export function isAllowedOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  if (ALLOWED.has(origin)) return true;
  return /^http:\/\/localhost(:\d+)?$/.test(origin);
}

export function safeReturnOrigin(req: Request): string {
  const o = req.headers.get("origin");
  return isAllowedOrigin(o) ? o! : DEFAULT_RETURN_ORIGIN;
}

/** Returns url if it is absolute and on an allowlisted origin, else undefined. */
export function safeReturnUrl(url: unknown): string | undefined {
  if (typeof url !== "string" || url.length > 2000) return undefined;
  try {
    const u = new URL(url.replace("{CHECKOUT_SESSION_ID}", "SESSIONID"));
    return isAllowedOrigin(u.origin) ? url : undefined;
  } catch { return undefined; }
}
