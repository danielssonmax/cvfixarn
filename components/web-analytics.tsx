"use client"

import { Analytics } from "@vercel/analytics/next"
import { isApp } from "@/lib/app-mode"

/** Vercel Analytics on the website only: the iOS app reports nothing (lib/app-mode.ts). */
export function WebAnalytics() {
  return <Analytics beforeSend={(event) => (isApp() ? null : event)} />
}
