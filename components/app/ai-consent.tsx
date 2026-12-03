"use client"

import Link from "next/link"
import { Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * Permission before the CV optimizer sends a CV to the AI provider, asked in
 * the iOS app. Apple's guideline 5.1.2(i) requires an app to say which third
 * party, AI included, gets personal data and to ask before it is sent. Asked
 * once per device; the answer is kept in localStorage.
 */

const AI_CONSENT_KEY = "cvf-ai-consent-v1"

export function hasAiConsent(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === "yes"
  } catch {
    return false
  }
}

export function rememberAiConsent(): void {
  try {
    localStorage.setItem(AI_CONSENT_KEY, "yes")
  } catch {
    // Storage blocked: the question comes back next time, which is the safe side.
  }
}

interface AiConsentPanelProps {
  onAccept: () => void
  onDecline: () => void
}

export function AiConsentPanel({ onAccept, onDecline }: AiConsentPanelProps) {
  return (
    <div className="space-y-4" role="region" aria-labelledby="ai-consent-heading">
      <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-4">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
        <div className="space-y-2 text-sm leading-relaxed text-gray-700">
          <h3 id="ai-consent-heading" className="font-semibold text-gray-900">
            Innan vi analyserar ditt CV
          </h3>
          <p>
            Förslagen tas fram av en AI-tjänst. För att göra det skickar vi annonsen och delar av ditt CV till{" "}
            <strong>Anthropic</strong> (USA): din jobbtitel, din profiltext, dina anställningar och dina kompetenser.
          </p>
          <p>
            Namn, e-postadress, telefonnummer, adress och foto skickas inte med, om du inte själv har skrivit in dem i
            de texterna. Uppgifterna används bara för att ta fram förslagen åt dig.
          </p>
          <p>
            Läs mer i vår{" "}
            <Link href="/integritetspolicy" className="font-medium underline underline-offset-2">
              integritetspolicy
            </Link>
            .
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onDecline}>
          Inte nu
        </Button>
        <Button
          onClick={() => {
            rememberAiConsent()
            onAccept()
          }}
        >
          Jag godkänner, analysera
        </Button>
      </div>
    </div>
  )
}
