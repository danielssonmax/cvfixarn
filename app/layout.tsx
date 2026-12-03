import "./globals.css"
import { cn } from "@/lib/utils"
import type React from "react"
import type { Viewport } from "next"
import Script from "next/script"
import { AuthProvider } from "@/contexts/AuthContext"
import { sanitizeHTML } from "@/lib/sanitize"
import { CookieConsent } from "@/components/cookie-consent"
import { ReferrerTracker } from "@/components/referrer-tracker"
import { WebAnalytics } from "@/components/web-analytics"
import { AppShell } from "@/components/app/app-shell"
import { APP_MODE_SNIPPET, webOnlyScript } from "@/lib/app-mode"
import { Plus_Jakarta_Sans } from "next/font/google"

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || "GTM-KSFMWF8M"
const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "AW-16880470708"

// viewport-fit=cover: in the iOS app the page draws under the status bar and
// home indicator and keeps clear of them with env(safe-area-inset-*)
// (app/globals.css). iOS reads it only from the server's viewport tag; set
// later from a script it is ignored. On the web it changes nothing.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
})

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="sv" className={fontSans.variable} suppressHydrationWarning>
      <head>
        {/* App mode: marks <html data-app> in the iOS app before the first paint (lib/app-mode.ts). */}
        <script id="cvf-app-mode" dangerouslySetInnerHTML={{ __html: APP_MODE_SNIPPET }} />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="preconnect" href="https://www.google-analytics.com" />
        {/* Google Consent Mode - Default to denied. Only queues commands in the
            page's own dataLayer; the loaders below are what send anything, and
            they are wrapped in webOnlyScript so the iOS app loads none of them. */}
        <Script id="google-consent-default" strategy="beforeInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'default', {
              'analytics_storage': 'denied',
              'ad_storage': 'denied',
              'ad_user_data': 'denied',
              'ad_personalization': 'denied',
              'wait_for_update': 500
            });
            gtag('set', 'ads_data_redaction', true);
            gtag('set', 'url_passthrough', true);
          `}
        </Script>

        {/* Google Tag Manager (website only) */}
        <Script id="google-tag-manager" strategy="beforeInteractive">
          {webOnlyScript(`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
          new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
          j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
          'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
          })(window,document,'script','dataLayer','${GTM_ID}');`)}
        </Script>
        {/* End Google Tag Manager */}

        {/* Google tag (website only): the loader is added by script so the app can skip it. */}
        <Script id="google-analytics" strategy="afterInteractive">
          {webOnlyScript(`
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function(){dataLayer.push(arguments);};
            gtag('js', new Date());
            gtag('config', '${GA_ID}');
            var g = document.createElement('script');
            g.async = true;
            g.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_ID}';
            document.head.appendChild(g);
          `)}
        </Script>
      </head>
      <body className={cn("min-h-screen bg-background font-sans antialiased")}>
        {/* Google Tag Manager (noscript) */}
        <noscript
          dangerouslySetInnerHTML={{
            __html: sanitizeHTML(`<iframe src="https://www.googletagmanager.com/ns.html?id=${GTM_ID}" height="0" width="0" style="display:none;visibility:hidden"></iframe>`),
          }}
        />
        {/* End Google Tag Manager (noscript) */}
      <AuthProvider>
        {children}
        <ReferrerTracker />
        <CookieConsent />
        <WebAnalytics />
        <AppShell />
      </AuthProvider>
      </body>
    </html>
  )
}

export const metadata = {
  generator: "CVfixaren.se",
  metadataBase: new URL("https://www.cvfixaren.se"),
  alternates: {
    canonical: "./",
  },
  openGraph: {
    siteName: "CVfixaren.se",
    locale: "sv_SE",
    type: "website",
  },
  twitter: {
    card: "summary_large_image" as const,
  },
}
