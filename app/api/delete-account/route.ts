import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import type Stripe from "stripe"
import { getStripeInstance } from "@/lib/stripe"
import { getRequestUserId } from "@/lib/request-user"

export const runtime = "nodejs"
export const maxDuration = 60

/**
 * POST /api/delete-account  { confirm: true }
 *
 * Deletes the signed-in account and what is stored for it. Apple requires an
 * app that creates accounts to let people delete them from inside the app;
 * the website's account page offers the same button.
 *
 * The account is the caller's own, from their access token or session cookie,
 * never from the request body. The order is chosen so a failure can be retried:
 *   1. Stripe: every live subscription is cancelled. If that fails nothing is
 *      deleted: an account that is gone must not keep being charged. The
 *      Stripe customer and its invoices are kept (bookkeeping, 7 years, as the
 *      privacy policy says).
 *   2. Rows: CVs, email reminders, job alerts and the premium row.
 *   3. RevenueCat's record of App Store purchases (best effort). An App Store
 *      subscription is billed by Apple and cannot be cancelled from here; the
 *      account page tells the member to cancel it in their Apple settings first.
 *   4. The account itself, last: until then the caller can try again.
 */

/** Subscriptions that are over already. */
const ENDED = new Set(["canceled", "incomplete_expired"])

/** "Relation does not exist": a table from a migration that has not run in this database. */
const missingTable = (error: { code?: string } | null) => Boolean(error && (error.code === "42P01" || error.code === "PGRST205"))

/** Every subscription of this account at Stripe: by the userId stamped on it, and by the account's email. */
async function findSubscriptions(stripe: Stripe, userId: string, emails: string[]): Promise<Stripe.Subscription[]> {
  const found = new Map<string, Stripe.Subscription>()
  const search = await stripe.subscriptions.search({ query: `metadata['userId']:'${userId}'`, limit: 100 })
  search.data.forEach((subscription) => found.set(subscription.id, subscription))
  for (const email of emails) {
    const customers = await stripe.customers.list({ email, limit: 100 })
    for (const customer of customers.data) {
      const subscriptions = await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 100 })
      subscriptions.data.forEach((subscription) => found.set(subscription.id, subscription))
    }
  }
  return Array.from(found.values())
}

async function deleteRevenueCatCustomer(userId: string): Promise<void> {
  const key = process.env.REVENUECAT_SECRET_KEY
  if (!key) return
  try {
    const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok && response.status !== 404) console.error(`[delete-account] RevenueCat customer ${userId} was not deleted: ${response.status}`)
  } catch (error) {
    console.error(`[delete-account] RevenueCat customer ${userId} was not deleted:`, error instanceof Error ? error.message : error)
  }
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request)
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // A stray call must not delete an account: the page sends this after its own confirmation.
  const body = await request.json().catch(() => null)
  if (body?.confirm !== true) return NextResponse.json({ error: "Confirmation missing" }, { status: 400 })

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

  try {
    const { data: found } = await admin.auth.admin.getUserById(userId)
    const { data: row } = await admin.from("premium").select("email").eq("uid", userId).maybeSingle()
    const emails = Array.from(
      new Set(
        [found?.user?.email, row?.email as string | undefined]
          .filter((email): email is string => typeof email === "string" && email.includes("@"))
          .flatMap((email) => [email, email.toLowerCase()]),
      ),
    )

    // 1. Billing first: on a failure here the account is untouched.
    let cancelled = 0
    try {
      const stripe = getStripeInstance()
      for (const subscription of await findSubscriptions(stripe, userId, emails)) {
        if (ENDED.has(subscription.status)) continue
        await stripe.subscriptions.cancel(subscription.id)
        cancelled++
      }
    } catch (error) {
      console.error(`[delete-account] ${userId}: subscriptions could not be cancelled:`, error instanceof Error ? error.message : error)
      return NextResponse.json({ error: "subscription_not_cancelled" }, { status: 502 })
    }

    // 2. Rows. cvs, email_reminders and job_alerts would also go with the
    //    account by cascade; deleting them here names the table on an error.
    //    premium has no foreign key and would be left behind otherwise.
    for (const [table, column] of [
      ["cvs", "user_id"],
      ["email_reminders", "uid"],
      ["job_alerts", "uid"],
      ["premium", "uid"],
    ] as const) {
      const { error } = await admin.from(table).delete().eq(column, userId)
      if (error && !missingTable(error)) throw new Error(`deleting from ${table} failed: ${error.message}`)
    }

    // 3. App Store purchases' record.
    await deleteRevenueCatCustomer(userId)

    // 4. The account.
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
    if (deleteError) throw new Error(`deleting the account failed: ${deleteError.message}`)

    console.log(`[delete-account] deleted ${userId}: ${cancelled} Stripe subscription(s) cancelled`)
    return NextResponse.json({ deleted: true })
  } catch (error) {
    // Nothing is rolled back: every step is safe to run again, and the account
    // still exists, so the caller can.
    console.error(`[delete-account] ${userId} was not fully deleted:`, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "delete_failed" }, { status: 500 })
  }
}
