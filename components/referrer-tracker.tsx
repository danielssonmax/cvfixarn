"use client"

import { useEffect } from "react"
import { captureReferrer, captureGclidsFromUrl } from "@/lib/gclid-utils"
import { isApp } from "@/lib/app-mode"

export function ReferrerTracker() {
  useEffect(() => {
    // The iOS app captures no click ids or referrers (lib/app-mode.ts).
    if (isApp()) return
    captureGclidsFromUrl()
    captureReferrer()
  }, [])

  return null
}
