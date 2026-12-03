"use client"

import { useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"

/** The code in the login email. Must equal "Email OTP Length" in Supabase (Auth > Providers > Email). */
export const LOGIN_CODE_LENGTH = 6
/** Supabase sends one login email a minute to an address. */
const RESEND_AFTER_SECONDS = 60

interface EmailCodeStepProps {
  email: string
  /** The session is set (lib/supabase); AuthContext picks it up by itself. */
  onLoggedIn: () => void
  /** Back to the email field. */
  onBack: () => void
  /** Sends the login email again (the same call that sent the first one). */
  onResend: () => Promise<void>
}

/**
 * The iOS app's second login step. On the web the login email's link logs the
 * browser in; in the app that link would open Safari and log Safari in, not the
 * app. The same email also carries a code ({{ .Token }} in the Supabase email
 * template), and the app asks for it here.
 */
export function EmailCodeStep({ email, onLoggedIn, onBack, onResend }: EmailCodeStepProps) {
  const [code, setCode] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [resendIn, setResendIn] = useState(RESEND_AFTER_SECONDS)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
  }, [])

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  const verify = async (value: string) => {
    if (value.length !== LOGIN_CODE_LENGTH || isLoading) return
    setIsLoading(true)
    setError("")
    setInfo("")
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim(), token: value, type: "email" })
      if (verifyError || !data.session) {
        setError("Koden stämmer inte. Den kan ha gått ut eller redan använts. Kontrollera siffrorna eller be om en ny kod.")
        setCode("")
        input.current?.focus()
        return
      }
      onLoggedIn()
    } catch {
      setError("Kunde inte logga in. Kontrollera din anslutning och försök igen.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, LOGIN_CODE_LENGTH)
    setCode(digits)
    // The last digit, typed or filled in by iOS from the email, logs in at once.
    if (digits.length === LOGIN_CODE_LENGTH) void verify(digits)
  }

  const handleResend = async () => {
    if (resendIn > 0 || isLoading) return
    setIsLoading(true)
    setError("")
    try {
      await onResend()
      setResendIn(RESEND_AFTER_SECONDS)
      setInfo("Ny kod skickad. Den tidigare koden gäller inte längre.")
    } catch (resendError: any) {
      setError(resendError?.message || "Kunde inte skicka en ny kod. Försök igen om en stund.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void verify(code)
      }}
    >
      <p className="text-sm text-ink-600">
        Vi har skickat en kod med {LOGIN_CODE_LENGTH} siffror till{" "}
        <span className="break-all font-medium text-ink">{email.trim()}</span>. Ange den här för att logga in.
      </p>
      <div>
        <label htmlFor="auth-code" className="block text-sm font-medium text-ink-700">
          Kod
        </label>
        <input
          ref={input}
          id="auth-code"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={LOGIN_CODE_LENGTH}
          value={code}
          onChange={(event) => handleChange(event.target.value)}
          disabled={isLoading}
          aria-describedby="auth-code-help"
          className="mt-1.5 h-14 w-full rounded-xl border border-ink-200 bg-white px-3.5 text-center text-2xl tracking-[0.4em] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-50"
        />
        <p id="auth-code-help" className="mt-1.5 text-xs text-ink-400">
          Hittar du inte mejlet? Titta i skräpposten.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="text-sm text-brand-800">
          {info}
        </p>
      )}
      <button
        type="submit"
        disabled={isLoading || code.length !== LOGIN_CODE_LENGTH}
        className="h-12 w-full rounded-xl bg-cta px-4 text-base font-semibold text-cta-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? "Loggar in..." : "Logga in"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="font-medium text-brand-700 hover:underline">
          Byt e-postadress
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={resendIn > 0 || isLoading}
          className="font-medium text-brand-700 hover:underline disabled:text-ink-300 disabled:no-underline"
        >
          {resendIn > 0 ? `Ny kod om ${resendIn} s` : "Skicka en ny kod"}
        </button>
      </div>
    </form>
  )
}

interface PasswordStepProps {
  initialEmail: string
  onLoggedIn: () => void
  onBack: () => void
}

/**
 * Password login. Accounts are created with a random password nobody knows, so it
 * serves one account: Apple's review account (lib/review-account.ts), whose inbox
 * does not exist. Typing that address in the login or signup popup opens this
 * step. The app also offers it from a "Logga in med lösenord" link.
 */
export function PasswordStep({ initialEmail, onLoggedIn, onBack }: PasswordStepProps) {
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!email.includes("@") || !password || isLoading) return
    setIsLoading(true)
    setError("")
    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (loginError || !data.session) {
        setError("Fel e-post eller lösenord.")
        return
      }
      onLoggedIn()
    } catch {
      setError("Kunde inte logga in. Kontrollera din anslutning och försök igen.")
    } finally {
      setIsLoading(false)
    }
  }

  const field =
    "mt-1.5 h-12 w-full rounded-xl border border-ink-200 bg-white px-3.5 text-base text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"

  return (
    <form className="mt-4 space-y-4" onSubmit={submit}>
      <div>
        <label htmlFor="auth-password-email" className="block text-sm font-medium text-ink-700">
          E-post
        </label>
        <input
          id="auth-password-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={field}
          required
        />
      </div>
      <div>
        <label htmlFor="auth-password" className="block text-sm font-medium text-ink-700">
          Lösenord
        </label>
        <input
          id="auth-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={field}
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isLoading}
        className="h-12 w-full rounded-xl bg-cta px-4 text-base font-semibold text-cta-foreground disabled:opacity-50"
      >
        {isLoading ? "Loggar in..." : "Logga in"}
      </button>
      <div className="text-center">
        <button type="button" onClick={onBack} className="text-sm font-medium text-brand-700 hover:underline">
          Logga in med kod via e-post
        </button>
      </div>
    </form>
  )
}
