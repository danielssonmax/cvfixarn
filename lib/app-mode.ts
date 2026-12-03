/**
 * App mode: the site running inside the iOS app, a web view that loads this site.
 *
 * The app appends APP_UA_TOKEN to its user agent (capacitor.config.ts), and that
 * token is the only signal. It is read in the browser, never while a page renders:
 * a page that read the user agent on the server could no longer be cached.
 *
 * In app mode the site loads no tracking (no Google tags, no Vercel Analytics, no
 * click ids, no cookie banner) and sells Premium through Apple, never Stripe.
 *
 * No 'use client' directive and no imports: the layout's inline scripts and
 * client components all share this file.
 *
 * To see app mode in a desktop browser, set the user agent in the developer tools
 * (Network conditions) to one that ends with "CVfixarenApp/1.0".
 */

export const APP_UA_TOKEN = "CVfixarenApp"

/** Set on <html> in app mode; CSS keys off it (the `app:` and `web:` Tailwind variants). */
export const APP_ATTRIBUTE = "data-app"

export function isAppUserAgent(userAgent: string | null | undefined): boolean {
  return typeof userAgent === "string" && userAgent.includes(`${APP_UA_TOKEN}/`)
}

/**
 * True in the app's web view. False on the server, so call it in effects and
 * event handlers; rendering on it would not match the server's HTML. To show
 * or hide something, use the `app:` and `web:` CSS variants.
 */
export function isApp(): boolean {
  return typeof navigator !== "undefined" && isAppUserAgent(navigator.userAgent)
}

/**
 * Marks the document as running in the app.
 *
 * The page's room for the status bar, Dynamic Island and home indicator comes
 * from env(safe-area-inset-*), which iOS reports only with viewport-fit=cover.
 * That is in the server's viewport tag (the `viewport` export in app/layout.tsx):
 * set later from a script, iOS ignores it and reports 0.
 *
 * Self-contained because it is serialized into a <head> script. Browser objects
 * MUST be parameters: Next folds `typeof window` to "undefined" in server bundles.
 */
export function applyAppMode(
  browser: Window & { __CVF_APP__?: boolean },
  doc: Document,
  userAgent: string,
  token: string,
  attribute: string,
): boolean {
  if (userAgent.indexOf(token + "/") < 0) return false
  browser.__CVF_APP__ = true
  doc.documentElement.setAttribute(attribute, "1")
  return true
}

/** The <head> script: app mode is in place before the first paint. */
export const APP_MODE_SNIPPET = `try{(${applyAppMode.toString()})(window,document,navigator.userAgent,${JSON.stringify(APP_UA_TOKEN)},${JSON.stringify(APP_ATTRIBUTE)})}catch(e){}`

/**
 * Wraps an inline script so it does nothing in the app. The test is repeated in
 * each script instead of reading a flag: on a 404 page Next.js renders <head> in
 * the browser, where its inline scripts never run.
 */
export function webOnlyScript(code: string): string {
  return `if(!(typeof navigator!=='undefined'&&/${APP_UA_TOKEN}\\//.test(navigator.userAgent))){${code}}`
}
