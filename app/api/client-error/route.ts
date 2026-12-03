import { NextResponse } from "next/server"
import { apiRateLimit, checkRateLimit, getClientIP } from "@/lib/rate-limit"

export const runtime = "nodejs"

/**
 * POST /api/client-error
 *
 * Logs an error from the browser, so that a failure inside the iOS app (where
 * there is no Safari inspector) can be read in Vercel's logs: search for
 * "[client-error]". Used by the App Store paywall (components/app/app-paywall.tsx)
 * through lib/report-client-error.ts. Nothing is stored; the page's query
 * string is never sent.
 */
export async function POST(request: Request) {
  const limited = await checkRateLimit(apiRateLimit, `client-error:${getClientIP(request)}`, request)
  if (!limited.success) return new NextResponse(null, { status: 204 })

  const body = await request.json().catch(() => null)
  const clip = (value: unknown, max: number) => String(value ?? "").replace(/[\r\n]+/g, " ").slice(0, max)
  console.error(
    "[client-error]",
    JSON.stringify({
      source: clip(body?.source, 40),
      message: clip(body?.message, 500),
      path: clip(body?.path, 200),
      app: body?.app === true,
    }),
  )
  return new NextResponse(null, { status: 204 })
}
