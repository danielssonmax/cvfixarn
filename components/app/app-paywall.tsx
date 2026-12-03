"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Check, CheckCircle2, Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useAuth } from "@/contexts/AuthContext"
import { fetchIsSubscribed } from "@/lib/subscription-client"
import {
  APPLE_EULA_URL,
  buyPremium,
  describePurchaseError,
  loadOffer,
  purchasesAvailable,
  restorePremium,
  unavailableReason,
  type PremiumOffer,
} from "@/lib/app-purchases"
import { reportClientError } from "@/lib/report-client-error"

/** Logs a failed App Store step ("[client-error]" with source "app-paywall") and returns it in short. */
function reportPurchaseFailure(step: string, error: unknown): string {
  const detail = typeof error === "string" ? error : describePurchaseError(error)
  reportClientError(new Error(`${step}: ${detail}`), "app-paywall")
  return detail
}

interface AppPaywallProps {
  isOpen: boolean
  onClose: () => void
  /** The server has recorded Premium: carry on with what the user asked for (the download). */
  onPremium: () => void
}

type Stage = "loading" | "offer" | "unavailable" | "buying" | "activating" | "done"

/** How long to wait for /api/webhooks/revenuecat to record the purchase before saying it is on its way. */
const ACTIVATION_WAIT_MS = 60_000

const FEATURES = [
  "Ladda ner ditt CV som ATS-anpassad PDF",
  "Välj mellan flera professionella mallar",
  "Spara och redigera ditt CV när som helst",
]

/**
 * Premium in the iOS app, bought through Apple (lib/app-purchases.ts). It takes
 * the place of the Stripe paywall there (components/capture-payment.tsx).
 * What App Review checks is all on it: the price, the period and the free
 * trial as Apple states them for this buyer, how the subscription renews and
 * is cancelled, the terms, the privacy policy, Apple's licence agreement and a
 * way to restore a purchase. Failures show a short error code and are
 * reported to the server, since there is no inspector in the app.
 */
export function AppPaywall({ isOpen, onClose, onPremium }: AppPaywallProps) {
  const { user } = useAuth()
  const userId: string | null = user?.id ?? null
  const [stage, setStage] = useState<Stage>("loading")
  const [offer, setOffer] = useState<PremiumOffer | null>(null)
  // Why Premium cannot be bought, shown small under the message so a tester can pass it on.
  const [failure, setFailure] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const activationStarted = useRef(0)

  useEffect(() => {
    if (!isOpen || !userId) return
    setNotice(null)
    if (!purchasesAvailable()) {
      setFailure(reportPurchaseFailure("offer", unavailableReason()))
      setStage("unavailable")
      return
    }
    let cancelled = false
    setStage("loading")
    setFailure(null)
    loadOffer(userId)
      .then((loaded) => {
        if (!cancelled) {
          setOffer(loaded)
          setStage("offer")
        }
      })
      .catch((error) => {
        const detail = reportPurchaseFailure("offer", error)
        if (!cancelled) {
          setFailure(detail)
          setStage("unavailable")
        }
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, userId])

  const finish = useCallback(() => {
    setStage("done")
  }, [])

  // After the purchase: wait for the server to record it (RevenueCat's webhook).
  useEffect(() => {
    if (stage !== "activating") return
    let cancelled = false
    const check = async () => {
      if (cancelled) return
      if (await fetchIsSubscribed()) {
        if (!cancelled) finish()
        return
      }
      if (Date.now() - activationStarted.current > ACTIVATION_WAIT_MS) {
        if (!cancelled) {
          setNotice("Köpet är klart. Premium aktiveras inom några minuter; försök ladda ned igen då.")
          setStage("offer")
        }
        return
      }
      window.setTimeout(check, 2_000)
    }
    void check()
    return () => {
      cancelled = true
    }
  }, [stage, finish])

  const activate = () => {
    activationStarted.current = Date.now()
    setStage("activating")
  }

  const handleBuy = async () => {
    if (!userId || !offer) return
    setNotice(null)
    setStage("buying")
    try {
      const outcome = await buyPremium(userId, offer)
      if (outcome === "cancelled") {
        setStage("offer")
        return
      }
      if (outcome === "pending") {
        setNotice("Köpet väntar på godkännande. Premium aktiveras när Apple har godkänt betalningen.")
        setStage("offer")
        return
      }
      activate()
    } catch (error) {
      const detail = reportPurchaseFailure("purchase", error)
      setNotice(`Köpet kunde inte genomföras. Inget har debiterats. Försök igen om en stund. (Felkod: ${detail.slice(0, 80)})`)
      setStage("offer")
    }
  }

  const handleRestore = async () => {
    if (!userId) return
    setNotice(null)
    setStage("buying")
    try {
      if (await restorePremium(userId)) {
        activate()
      } else {
        setNotice("Det finns ingen aktiv prenumeration köpt med det här Apple-ID:t.")
        setStage(offer ? "offer" : "unavailable")
      }
    } catch (error) {
      reportPurchaseFailure("restore", error)
      setNotice("Köpen kunde inte återställas. Försök igen om en stund.")
      setStage(offer ? "offer" : "unavailable")
    }
  }

  const busy = stage === "buying" || stage === "activating"
  const price = offer?.price ?? ""
  const period = offer?.period ?? ""
  const trial = offer?.freeTrial ?? ""

  const close = () => {
    if (busy) return
    if (stage === "done") onPremium()
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-0 bg-white p-6 sm:max-w-[460px]">
        <DialogTitle className="pr-8 text-[1.5rem] font-bold leading-tight tracking-tight text-ink">
          {stage === "done" ? "Välkommen till Premium" : "CVfixaren Premium"}
        </DialogTitle>
        <DialogDescription className="text-sm text-ink-500">
          {stage === "done" ? "Nu kan du ladda ned ditt CV." : "Ladda ned ditt CV som PDF och använd alla mallar."}
        </DialogDescription>

        {stage === "done" ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-brand" aria-hidden="true" />
            <button
              type="button"
              onClick={close}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-cta text-base font-semibold text-cta-foreground"
            >
              Ladda ned mitt CV
            </button>
          </div>
        ) : stage === "loading" ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-8 w-8 animate-spin text-brand" aria-label="Laddar" />
          </div>
        ) : stage === "unavailable" ? (
          <div className="space-y-4 py-2">
            <p className="text-sm text-ink-700">
              Premium kan inte köpas just nu. Kontrollera din anslutning och försök igen om en stund.
            </p>
            {notice && <p className="text-sm text-ink-700">{notice}</p>}
            {failure && <p className="break-words text-xs text-ink-400">Felkod: {failure}</p>}
            <button
              type="button"
              onClick={handleRestore}
              className="h-11 w-full rounded-xl border border-ink-200 text-sm font-medium text-ink-700"
            >
              Återställ köp
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-5">
            <ul className="space-y-2.5">
              {FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100">
                    <Check className="h-3 w-3 text-brand-700" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="text-sm text-ink-600">{feature}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-2xl border border-brand-200 bg-gradient-to-b from-brand-50 to-white p-5">
              {trial ? (
                <>
                  <p className="text-2xl font-extrabold tracking-tight text-ink">{trial} gratis</p>
                  <p className="mt-1 text-sm text-ink-500">
                    Därefter {price} {period}.
                  </p>
                </>
              ) : (
                <p className="text-2xl font-extrabold tracking-tight text-ink">
                  {price} <span className="text-base font-medium text-ink-500">{period}</span>
                </p>
              )}
            </div>

            {notice && <p className="rounded-lg bg-ink-50 p-3 text-sm text-ink-700">{notice}</p>}

            <button
              type="button"
              onClick={handleBuy}
              disabled={busy}
              className="flex h-14 w-full items-center justify-center rounded-xl bg-cta text-lg font-semibold text-cta-foreground shadow-[0_0_0_1px_rgb(22_35_58/0.10)] disabled:opacity-70"
            >
              {stage === "activating" ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
                  Aktiverar Premium…
                </>
              ) : stage === "buying" ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
                  Väntar på App Store…
                </>
              ) : trial ? (
                `Prova gratis i ${trial}`
              ) : (
                "Skaffa Premium"
              )}
            </button>

            <p className="text-xs leading-relaxed text-ink-500">
              {trial
                ? `Efter ${trial} förnyas prenumerationen automatiskt för ${price} ${period}. `
                : `Prenumerationen förnyas automatiskt för ${price} ${period}. `}
              Betalningen dras från ditt Apple-konto{trial ? " när gratisperioden är slut" : " när du bekräftar köpet"}. Den
              förnyas tills du säger upp den, senast 24 timmar innan perioden tar slut, under Prenumerationer i dina
              Apple-inställningar. Ingen bindningstid.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
              <button
                type="button"
                onClick={handleRestore}
                disabled={busy}
                className="font-medium text-brand-700 hover:underline disabled:text-ink-300"
              >
                Återställ köp
              </button>
              <Link href="/anvandarvillkor" className="text-ink-500 underline underline-offset-2">
                Användarvillkor
              </Link>
              <Link href="/integritetspolicy" className="text-ink-500 underline underline-offset-2">
                Integritetspolicy
              </Link>
              <a href={APPLE_EULA_URL} className="text-ink-500 underline underline-offset-2">
                Apples licensavtal (EULA)
              </a>
            </div>

            {user?.email && (
              <p className="text-center text-xs text-ink-400">
                Premium kopplas till <span className="break-all font-medium">{user.email}</span>.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
