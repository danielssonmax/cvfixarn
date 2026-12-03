"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { APP_ATTRIBUTE, APP_UA_TOKEN, applyAppMode, isApp } from "@/lib/app-mode"
import { isOwnHost, openExternal } from "@/lib/app-shell"
import { AppTabBar } from "./app-tab-bar"

/**
 * Everything the site does differently inside the iOS app that is not a style:
 * the tab bar and where links lead. Mounted once in app/layout.tsx. Outside the
 * app it renders the hidden tab bar and does nothing else.
 */
export function AppShell() {
  const router = useRouter()

  useEffect(() => {
    if (!isApp()) return

    // The <head> script has already done this on every page but a 404, whose
    // <head> Next.js renders in the browser.
    applyAppMode(window, document, navigator.userAgent, APP_UA_TOKEN, APP_ATTRIBUTE)

    // Links out of the site open in the in-app browser. A link to the site
    // that asks for a new window opens in place: the app has one window.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!anchor) return
      // A download link (a blob or a file) is the page's own business.
      if (anchor.hasAttribute("download")) return
      let url: URL
      try {
        url = new URL(anchor.href, window.location.href)
      } catch {
        return
      }
      // mailto:, tel: and itms-apps: are for iOS to open.
      if (url.protocol !== "http:" && url.protocol !== "https:") return
      if (!isOwnHost(url.hostname)) {
        event.preventDefault()
        void openExternal(url.href)
      } else if (anchor.target === "_blank") {
        event.preventDefault()
        router.push(url.pathname + url.search + url.hash)
      }
    }
    document.addEventListener("click", onClick)

    // window.open from page code (a new tab on the web) stays in the app the same way.
    const nativeOpen = window.open
    window.open = ((target?: string | URL, name?: string, features?: string) => {
      // window.open() with no address opens a blank window the caller writes into.
      if (!target || String(target) === "about:blank") return nativeOpen.call(window, target as string, name, features)
      try {
        const url = new URL(String(target ?? ""), window.location.href)
        if (url.protocol === "http:" || url.protocol === "https:") {
          if (isOwnHost(url.hostname)) router.push(url.pathname + url.search + url.hash)
          else void openExternal(url.href)
          return null
        }
      } catch {
        // Not a URL: let the web view decide.
      }
      return nativeOpen.call(window, target as string, name, features)
    }) as typeof window.open

    return () => {
      document.removeEventListener("click", onClick)
      window.open = nativeOpen
    }
  }, [router])

  return <AppTabBar />
}
