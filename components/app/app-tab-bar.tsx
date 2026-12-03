"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Briefcase, FileText, PlusCircle, User } from "lucide-react"
import { cn } from "@/lib/utils"

/** The pages each tab stands for: the tab is lit on any of them. */
const TABS = [
  {
    title: "Mina CV",
    href: "/profil",
    icon: FileText,
    active: (path: string) => path === "/profil" || path.startsWith("/resumes/"),
  },
  {
    title: "Skapa",
    href: "/profil/skapa-cv",
    icon: PlusCircle,
    active: (path: string) => path.startsWith("/profil/skapa-cv") || path.startsWith("/cv-mallar"),
  },
  {
    title: "Jobb",
    href: "/lediga-jobb",
    icon: Briefcase,
    active: (path: string) => path.startsWith("/lediga-jobb"),
  },
  {
    title: "Konto",
    href: "/profil/konto",
    icon: User,
    active: (path: string) => path.startsWith("/profil/konto") || path.startsWith("/auth"),
  },
] as const

/** The pages a tab opens. */
export const TAB_ROOTS: readonly string[] = TABS.map((tab) => tab.href)

/**
 * Pages with no tab bar: the CV editor fills the screen, with its own bottom
 * bar and a back button to Mina CV. Its root carries data-app-fullscreen, so the
 * body leaves no room for the bar either (app/globals.css).
 */
const FULLSCREEN_PATHS = ["/profil/skapa-cv"]

export function hidesTabBar(path: string): boolean {
  // The print page is rendered into the PDF: never draw on it.
  return path === "/print" || FULLSCREEN_PATHS.some((root) => path === root || path.startsWith(`${root}/`))
}

/**
 * The iOS app's tab bar. Rendered on every page and hidden by CSS outside the
 * app, so the server's HTML is the same for everyone. Its height is
 * --app-tabbar (app/globals.css), which the page leaves room for.
 */
export function AppTabBar() {
  const pathname = usePathname() || "/"

  if (hidesTabBar(pathname)) return null

  return (
    <nav
      aria-label="Appens flikar"
      className="fixed inset-x-0 bottom-0 z-50 hidden h-[var(--app-tabbar)] border-t border-ink-100 bg-white/95 pb-[var(--app-bottom)] backdrop-blur-md app:flex"
    >
      {/* On an iPad the four tabs stay together in the middle, as in iPadOS. */}
      <div className="mx-auto flex w-full max-w-xl">
        {TABS.map((tab) => {
          const active = tab.active(pathname)
          const Icon = tab.icon
          return (
            <Link
              prefetch={false}
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                // The whole column is the button, the full 4rem high.
                "flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors active:bg-ink-50",
                active ? "text-brand-700" : "text-ink-500",
              )}
            >
              <Icon className="h-6 w-6" strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
              {tab.title}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
