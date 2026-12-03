"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { authHeaders } from "@/lib/auth-token"
import { clearCVFromLocalStorage } from "@/lib/cv-storage"
import { MANAGE_SUBSCRIPTIONS_URL } from "@/lib/app-purchases"

/** What the user types to confirm. */
const CONFIRM_WORD = "RADERA"

interface DeleteAccountSectionProps {
  /** The member pays through the App Store: Apple bills them until they cancel there. */
  appleMember: boolean
  /** Inside the iOS app: the App Store's subscriptions page can be opened from here. */
  inApp: boolean
  /** The account is gone and the browser is signed out. */
  onDeleted: () => void
}

/**
 * Deletes the account (POST /api/delete-account), on the account page. Apple
 * requires it in an app where accounts are created, and the website offers it
 * too. A Stripe subscription is cancelled by the server; an App Store
 * subscription cannot be, so an Apple member is told to cancel it first.
 */
export function DeleteAccountSection({ appleMember, inApp, onDeleted }: DeleteAccountSectionProps) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState("")

  const confirmed = typed.trim().toUpperCase() === CONFIRM_WORD

  const deleteAccount = async () => {
    if (!confirmed || isDeleting) return
    setIsDeleting(true)
    setError("")
    try {
      const response = await fetch("/api/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ confirm: true }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(
          body?.error === "subscription_not_cancelled"
            ? "Vi kunde inte avsluta din prenumeration, så kontot har inte raderats. Försök igen om en stund eller kontakta oss."
            : response.status === 401
              ? "Du behöver logga in igen innan du kan radera kontot."
              : "Kontot kunde inte raderas. Försök igen om en stund eller kontakta oss.",
        )
        return
      }
      // The account is gone on the server; forget it on this device too.
      clearCVFromLocalStorage()
      try {
        localStorage.removeItem("cv-print-data")
      } catch {
        /* Storage blocked: nothing to clear. */
      }
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined)
      onDeleted()
    } catch {
      setError("Kunde inte nå servern. Kontrollera din anslutning och försök igen.")
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section aria-labelledby="delete-account-heading" className="rounded-xl border border-red-100 bg-white p-6">
      <h2 id="delete-account-heading" className="font-medium text-ink">
        Radera konto
      </h2>
      <p className="mt-1 text-sm text-ink-500">
        Ditt konto, dina sparade CV:n och dina jobbevakningar raderas permanent. Det går inte att ångra.
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 h-11 rounded-xl border border-red-200 px-4 text-sm font-medium text-red-600 hover:border-red-300 hover:bg-red-50"
        >
          Radera mitt konto
        </button>
      ) : (
        <div className="mt-4 space-y-4">
          {appleMember ? (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <p>
                Ditt Premium betalas via App Store. Apple fortsätter att debitera dig tills du avslutar prenumerationen
                där, även om kontot raderas. Avsluta den först under Prenumerationer i dina Apple-inställningar.
              </p>
              {inApp && (
                <a href={MANAGE_SUBSCRIPTIONS_URL} className="mt-2 inline-block font-medium underline underline-offset-2">
                  Öppna prenumerationer i App Store
                </a>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-600">
              Har du Premium via cvfixaren.se avslutas prenumerationen automatiskt och du debiteras inte igen. Kvitton
              sparas så länge bokföringslagen kräver.
            </p>
          )}

          <div>
            <label htmlFor="delete-confirm" className="block text-sm font-medium text-ink-700">
              Skriv {CONFIRM_WORD} för att bekräfta
            </label>
            <input
              id="delete-confirm"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={isDeleting}
              className="mt-1.5 h-11 w-full max-w-xs rounded-xl border border-ink-200 bg-white px-3.5 text-base text-ink outline-none focus:border-red-300 focus:ring-4 focus:ring-red-100 disabled:opacity-50"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={deleteAccount}
              disabled={!confirmed || isDeleting}
              className="flex h-11 items-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {isDeleting ? "Raderar..." : "Radera kontot permanent"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setTyped("")
                setError("")
              }}
              disabled={isDeleting}
              className="h-11 rounded-xl px-4 text-sm font-medium text-ink-600 hover:bg-ink-50"
            >
              Avbryt
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
