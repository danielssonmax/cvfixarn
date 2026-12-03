import type { PurchasesPackage } from "@revenuecat/purchases-capacitor"
import { isApp } from "@/lib/app-mode"

/**
 * Premium bought in the iOS app: an App Store subscription, through RevenueCat.
 * Apple requires its own payment for it in the app; Stripe is never offered there.
 *
 * Each account is logged in to RevenueCat with its Supabase user id, so the
 * purchase belongs to the account, not to the phone or the Apple ID, and
 * /api/webhooks/revenuecat can record it on the right premium row. This file
 * only makes the purchase: Premium itself is what the server records (the
 * premium table, source 'apple'), as for Stripe.
 *
 * NEXT_PUBLIC_REVENUECAT_IOS_KEY is RevenueCat's public key for the app (it
 * starts with "appl_"); without it nothing can be bought in the app.
 *
 * Never return or await the Purchases plugin object from an async function: the
 * Capacitor plugin proxy answers every property, `then` included, so the
 * promise never settles (the paywall would spin for ever). Return the module.
 */

/** The entitlement's identifier in RevenueCat; the webhook reads the same one. */
export const PREMIUM_ENTITLEMENT = "premium"
/** Opens the subscriptions page of the App Store app, where an Apple subscription is cancelled. */
export const MANAGE_SUBSCRIPTIONS_URL = "itms-apps://apps.apple.com/account/subscriptions"
/** Apple's standard licence agreement, which the paywall links to. */
export const APPLE_EULA_URL = "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"

const API_KEY = process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY || ""

export function purchasesAvailable(): boolean {
  return isApp() && API_KEY.startsWith("appl_")
}

/** Why nothing can be sold, when purchasesAvailable() is false: the paywall shows and reports it. */
export function unavailableReason(): string {
  if (!isApp()) return "not-app"
  return API_KEY ? "bad-key" : "no-key"
}

/**
 * A RevenueCat error in short, for the logs and the code the paywall shows:
 * its number and name, then what StoreKit said ("23 CONFIGURATION_ERROR: …").
 * Error 23 means the App Store returned no products: check that the Paid Apps
 * Agreement is Active, the product id and the countries.
 */
export function describePurchaseError(error: unknown): string {
  const e = (error ?? {}) as Record<string, any>
  const info = (e.userInfo ?? {}) as Record<string, any>
  const code = e.code ?? info.code ?? ""
  const name = e.readableErrorCode ?? info.readableErrorCode ?? ""
  const detail = e.underlyingErrorMessage ?? info.underlyingErrorMessage ?? ""
  const message = e.message ?? String(error)
  return [`${code} ${name}`.trim(), message, detail].filter(Boolean).join(": ").slice(0, 400)
}

/**
 * A step of the native SDK that has not answered in `ms`: rejected with the
 * step's name, so the paywall never spins for ever and the logs say where it
 * stopped (and whether the app has the native plugin at all).
 */
async function step<T>(name: string, ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(async () => {
      let native = "?"
      try {
        const { Capacitor } = await import("@capacitor/core")
        native = String(Capacitor.isPluginAvailable("Purchases"))
      } catch {
        /* Unknown. */
      }
      reject(new Error(`timeout: ${name} after ${ms / 1000}s (native plugin: ${native})`))
    }, ms)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * RevenueCat, set up for the account. A full page load keeps the native SDK set
 * up, so it is asked first. Returns the module, never the plugin itself.
 */
async function purchasesFor(userId: string) {
  const sdk = await import("@revenuecat/purchases-capacitor")
  const { Purchases } = sdk
  const { isConfigured } = await step("isConfigured", 10_000, Purchases.isConfigured())
  if (!isConfigured) await step("configure", 10_000, Purchases.configure({ apiKey: API_KEY, appUserID: userId }))
  else await step("logIn", 15_000, Purchases.logIn({ appUserID: userId }))
  return sdk
}

/** "per vecka", "per månad", "per år", from the product's ISO 8601 period ("P1W", "P1M", "P3M"). */
export function periodText(period: string | null | undefined): string {
  const match = /^P(\d+)([DWMY])$/.exec(period || "")
  if (!match) return ""
  const count = Number(match[1])
  const unit = match[2]
  if (count === 1) return { D: "per dag", W: "per vecka", M: "per månad", Y: "per år" }[unit] || ""
  const plural = { D: "dagar", W: "veckor", M: "månader", Y: "år" }[unit] || ""
  return `per ${count} ${plural}`
}

/** The free first period's length in words ("7 dagar", "1 vecka"), from the intro offer. */
function freePeriodText(unit: string | null | undefined, count: number | null | undefined): string {
  const n = Number(count) || 0
  if (n <= 0) return ""
  switch (unit) {
    case "DAY":
      return `${n} ${n === 1 ? "dag" : "dagar"}`
    case "WEEK":
      return n === 1 ? "7 dagar" : `${n} veckor`
    case "MONTH":
      return `${n} ${n === 1 ? "månad" : "månader"}`
    case "YEAR":
      return `${n} år`
    default:
      return ""
  }
}

export interface PremiumOffer {
  pkg: PurchasesPackage
  /** The price in the buyer's currency, as Apple writes it ("69,00 kr"). */
  price: string
  /** "per vecka" and so on, from the product itself, so the paywall follows App Store Connect. */
  period: string
  /** The free first period ("7 dagar") when it applies to this Apple ID, otherwise "". */
  freeTrial: string
}

/** Premium as Apple sells it to this buyer; throws when there is nothing to sell. */
export async function loadOffer(userId: string): Promise<PremiumOffer> {
  const { Purchases: purchases } = await purchasesFor(userId)
  // The App Store's answer for the product comes with it, so this is the slow step.
  const { current, all } = await step("getOfferings", 25_000, purchases.getOfferings())
  // Weekly first: the website sells Premium by the week (69 kr with a free first week).
  const pkg = current?.weekly ?? current?.monthly ?? current?.annual ?? current?.availablePackages?.[0]
  // RevenueCat leaves out a package whose product the App Store did not return.
  if (!pkg) {
    throw new Error(
      `no-package: current=${current?.identifier ?? "none"}, offerings=${Object.keys(all ?? {}).join(",") || "none"}`,
    )
  }
  const product = pkg.product
  let freeTrial = ""
  const intro = product.introPrice
  if (intro && intro.price === 0) {
    try {
      // Without an answer in time the price is shown without the trial (as not eligible).
      const eligibility = await step(
        "eligibility",
        6_000,
        purchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers: [product.identifier] }),
      )
      // 2 is INTRO_ELIGIBILITY_STATUS_ELIGIBLE. Unknown counts as not eligible: the
      // paywall must never promise a free period Apple will not give.
      if (eligibility[product.identifier]?.status === 2) {
        freeTrial = freePeriodText(intro.periodUnit, intro.periodNumberOfUnits)
      }
    } catch {
      /* As not eligible. */
    }
  }
  return { pkg, price: product.priceString, period: periodText(product.subscriptionPeriod), freeTrial }
}

export type PurchaseOutcome = "purchased" | "cancelled" | "pending"

/** Apple's payment sheet. 'pending': Apple has not charged yet (Ask to Buy, a bank check). */
export async function buyPremium(userId: string, offer: PremiumOffer): Promise<PurchaseOutcome> {
  const { Purchases: purchases } = await purchasesFor(userId)
  try {
    const { customerInfo } = await purchases.purchasePackage({ aPackage: offer.pkg })
    return customerInfo.entitlements.active[PREMIUM_ENTITLEMENT] ? "purchased" : "pending"
  } catch (error: any) {
    // RevenueCat's error codes: "1" the buyer cancelled, "20" payment pending.
    if (error?.code === "1" || error?.userCancelled) return "cancelled"
    if (error?.code === "20") return "pending"
    throw error
  }
}

/** "Återställ köp": a subscription bought with this Apple ID before. True when it is active. */
export async function restorePremium(userId: string): Promise<boolean> {
  const { Purchases: purchases } = await purchasesFor(userId)
  const { customerInfo } = await purchases.restorePurchases()
  return Boolean(customerInfo.entitlements.active[PREMIUM_ENTITLEMENT])
}

/** Before signing out: the next account on this phone does not inherit this one at RevenueCat. */
export async function forgetPurchaser(): Promise<void> {
  if (!purchasesAvailable()) return
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor")
    const { isConfigured } = await Purchases.isConfigured()
    if (isConfigured) await Purchases.logOut()
  } catch {
    /* Already anonymous. */
  }
}
