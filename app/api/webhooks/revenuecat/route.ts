import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { timingSafeEqual } from "node:crypto"
import { setPremiumSource } from "@/lib/subscription"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * POST /api/webhooks/revenuecat
 *
 * Premium bought in the iOS app is an App Store subscription, handled for us
 * by RevenueCat. RevenueCat calls this for every change (purchase, renewal,
 * cancellation, expiry, billing problem, a purchase moved to another account),
 * and this records it as the 'apple' source of the account's Premium
 * (supabase/migrations/20261202000000_premium_sources.sql). A Stripe
 * membership on the same account is never touched.
 *
 * The app logs every account in to RevenueCat with its Supabase user id
 * (lib/app-purchases.ts), so the ids in an event are user ids. The event
 * itself is not trusted for the outcome: this asks RevenueCat for the
 * subscriber as it is now, so late, repeated or out-of-order events all end
 * the same. Every account an event names is updated, which covers TRANSFER.
 *
 * Environment:
 *   REVENUECAT_WEBHOOK_AUTH  the Authorization header value set on the webhook
 *                            in RevenueCat; requests without it are refused
 *   REVENUECAT_SECRET_KEY    a RevenueCat secret API key (v1, "sk_..."), to read subscribers
 *   REVENUECAT_ENTITLEMENT   optional, the entitlement's identifier (default "premium")
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** More than any real event names. */
const MAX_ACCOUNTS = 10

/** Compares without leaking how much of the secret matched. */
function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  if (a.length !== b.length) {
    timingSafeEqual(b, b)
    return false
  }
  return timingSafeEqual(a, b)
}

/** The accounts an event is about: our user ids, never RevenueCat's anonymous ones. */
function accountsIn(event: any): string[] {
  const ids = [
    event?.app_user_id,
    event?.original_app_user_id,
    ...(Array.isArray(event?.aliases) ? event.aliases : []),
    ...(Array.isArray(event?.transferred_from) ? event.transferred_from : []),
    ...(Array.isArray(event?.transferred_to) ? event.transferred_to : []),
  ]
  return Array.from(
    new Set(ids.filter((id): id is string => typeof id === "string" && UUID.test(id)).map((id) => id.toLowerCase())),
  )
}

/**
 * Whether RevenueCat says the account has Premium now. An entitlement that has
 * not expired counts, and so does one in Apple's billing grace period (Apple
 * is still retrying a failed renewal), as past_due does for Stripe.
 */
async function isEntitled(appUserId: string, secretKey: string, entitlementId: string): Promise<boolean> {
  const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`, {
    headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  })
  if (!response.ok) throw new Error(`RevenueCat answered ${response.status} for a subscriber`)
  const body = await response.json()
  const entitlement = body?.subscriber?.entitlements?.[entitlementId]
  if (!entitlement) return false
  const now = Date.now()
  const until = (value: unknown) => (typeof value === "string" ? Date.parse(value) : NaN)
  if (entitlement.expires_date === null) return true // a purchase that never expires
  return until(entitlement.expires_date) > now || until(entitlement.grace_period_expires_date) > now
}

export async function POST(request: Request) {
  const webhookAuth = process.env.REVENUECAT_WEBHOOK_AUTH || ""
  const secretKey = process.env.REVENUECAT_SECRET_KEY || ""
  const entitlementId = process.env.REVENUECAT_ENTITLEMENT || "premium"
  if (!webhookAuth || !secretKey) {
    console.error("[revenuecat] REVENUECAT_WEBHOOK_AUTH or REVENUECAT_SECRET_KEY is not set")
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 })
  }
  if (!sameSecret(request.headers.get("authorization") || "", webhookAuth)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const event = body?.event
  if (!event || typeof event.type !== "string") {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 })
  }
  // The "send test event" button in RevenueCat.
  if (event.type === "TEST") return NextResponse.json({ received: true, test: true })

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

  const accounts = accountsIn(event).slice(0, MAX_ACCOUNTS)
  let updated = 0
  try {
    for (const account of accounts) {
      // An account deleted since: nothing to record.
      const { data: found, error: userError } = await admin.auth.admin.getUserById(account)
      if (userError || !found?.user) continue
      const entitled = await isEntitled(account, secretKey, entitlementId)
      // The email lets a purchase create the premium row if signup never made one.
      const error = await setPremiumSource(account, "apple", entitled, found.user.email ?? null)
      if (error) throw new Error(`premium update failed: ${error.message}`)
      updated++
      console.log(
        `[revenuecat] ${event.type} (${event.environment || "?"}): ${account} ${entitled ? "has" : "does not have"} Premium through the App Store`,
      )
    }
  } catch (error) {
    // RevenueCat retries a failed delivery; every step is safe to repeat.
    console.error(`[revenuecat] event ${event.id || "?"} (${event.type}) failed:`, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Could not record the event" }, { status: 500 })
  }
  if (accounts.length === 0) console.log(`[revenuecat] ${event.type}: no account of ours in the event`)
  return NextResponse.json({ received: true, updated })
}
