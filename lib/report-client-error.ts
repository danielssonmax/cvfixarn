import { isApp } from "@/lib/app-mode"

/**
 * Sends an error from the visitor's browser to /api/client-error, which logs it
 * ("[client-error]" in Vercel's logs). At most five reports per page load, each
 * error once; the page's query string is never sent.
 */

const MAX_REPORTS_PER_PAGE = 5
const reported = new Set<string>()

export function reportClientError(error: unknown, source: string): void {
  try {
    const message = error instanceof Error ? error.message : String(error)
    const key = `${source}|${message}`
    if (reported.has(key) || reported.size >= MAX_REPORTS_PER_PAGE) return
    reported.add(key)
    const body = JSON.stringify({ source, message: message.slice(0, 500), path: window.location.pathname, app: isApp() })
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/client-error", new Blob([body], { type: "application/json" }))
    if (!sent) {
      void fetch("/api/client-error", {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
      }).catch(() => undefined)
    }
  } catch {
    // Reporting must never be the error.
  }
}
