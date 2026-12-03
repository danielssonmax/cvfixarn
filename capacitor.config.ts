import type { CapacitorConfig } from "@capacitor/cli"

/**
 * The iOS app: a native shell whose web view loads the live site. The site is
 * not bundled into the app, because its pages are rendered on the server.
 *
 * The web code recognises the app by the token appended to the user agent
 * below. It must stay the same as APP_UA_TOKEN in lib/app-mode.ts
 * (tests/app-mode.test.cjs checks that).
 *
 * `app-shell/` holds the only pages shipped inside the app: the screen shown
 * when the site cannot be reached.
 *
 * After changing this file, app-shell/ or a @capacitor/* package, run
 * `npx cap sync ios` and commit the result. It works on Windows.
 */
const config: CapacitorConfig = {
  appId: "se.cvfixaren.app",
  appName: "CVfixaren",
  webDir: "app-shell",
  server: {
    url: "https://www.cvfixaren.se",
    // The bare domain redirects to www; without this it would open in Safari.
    allowNavigation: ["cvfixaren.se"],
    errorPath: "offline.html",
  },
  ios: {
    appendUserAgent: "CVfixarenApp/1.0",
    // The page draws under the status bar and home indicator and pads itself
    // with env(safe-area-inset-*): see --app-top in app/globals.css.
    contentInset: "never",
    backgroundColor: "#FFFFFF",
    allowsLinkPreview: false,
  },
}

export default config
