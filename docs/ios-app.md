# The iOS app

CVfixaren for iPhone is a Capacitor shell around the live site: the app opens
`https://www.cvfixaren.se` in a web view. A change to the site reaches the app as soon as it is
deployed. Only a change under `ios/`, `app-shell/`, `capacitor.config.ts` or to a native package
needs a new build on Codemagic.

The roadmap and the lessons from Bostadscentralen are in `docs/ios-app-brief.md`.

## How app mode works

- The shell adds `CVfixarenApp/1.0` to the user agent (`capacitor.config.ts`). A script in
  `<head>` (`APP_MODE_SNIPPET`, `lib/app-mode.ts`) sees it before the page draws and sets
  `html[data-app]`. Page code asks `isApp()`.
- Styles: the Tailwind variants `app:` and `web:` (`tailwind.config.js`). The safe areas are
  `--app-top`, `--app-bottom` and `--app-tabbar` (`app/globals.css`), and all three are zero on
  the web. `viewport-fit=cover` comes from `export const viewport` in `app/layout.tsx`, so it is
  in the server's HTML.
- These are left out of the app:
  - Google Tag Manager and gtag (`webOnlyScript`).
  - Vercel Analytics events (`components/web-analytics.tsx`).
  - The cookie banner.
  - Click-id capture (`components/referrer-tracker.tsx`).
  - Stripe.
- `components/app/app-shell.tsx` does two things:
  - It mounts the tab bar: Mina CV, Skapa, Jobb, Konto.
  - It opens links to other sites in the in-app browser (`lib/app-shell.ts`).
  The CV editor (`/profil/skapa-cv`) fills the screen. It shows no tab bar and has its own
  bottom bar and back button.
- **PDF:** `saveFile` (`lib/app-shell.ts`) writes the PDF to the app's cache and opens the share
  sheet ("Spara i Filer", Mail and so on). A web view cannot download a blob.
- **Login:** the app asks for the 6-digit code in the login email
  (`components/app/email-code-step.tsx`). The email's link would log in Safari, not the app.
  There is also a password login, which exists only for the review account.
- **Premium in the app:** it is sold through Apple via RevenueCat (`lib/app-purchases.ts`,
  `components/app/app-paywall.tsx`). In the app, `components/capture-payment.tsx` shows the
  Apple paywall in place of the Stripe one.
- **AI:** before the first CV analysis, the app asks for consent to send the CV to Anthropic
  (`components/app/ai-consent.tsx`, Apple guideline 5.1.2). It remembers the answer per device.
- **Account deletion:** on `/profil/konto`, on the web and in the app
  (`components/delete-account-section.tsx`, `app/api/delete-account/route.ts`).
  - It cancels Stripe subscriptions.
  - It deletes CVs, reminders, job alerts and the premium row, then the RevenueCat customer,
    then the account.
  - Stripe customers and invoices are kept for bookkeeping.
  - It cannot cancel an App Store subscription. The page tells an Apple member to cancel it in
    their Apple settings first.
- **Errors in the app** go to `/api/client-error`. In Vercel's logs, search for `[client-error]`.

## iPhone and iPad

The app runs on both (`TARGETED_DEVICE_FAMILY = "1,2"`, chosen on 2026-12-03). The iPhone is
portrait only. The iPad turns to every orientation and works in Split View and Slide Over. There
it uses the site's tablet and desktop layouts, so the editor and the preview sit side by side
from 640 px wide. **Once a version with iPad support is released, a later version cannot drop
it.**

On an iPad the web view's user agent says Mac, not iPad. The site therefore never guesses the
device from the user agent. Only the `CVfixarenApp/` token and the screen width decide.

Rules in `app/globals.css` (app mode only):

- **Page height:** a page is at least the screen minus the status bar and the tab bar
  (`.min-h-screen`). Before this, every page was taller than the screen: short pages scrolled,
  and the CV editor could be dragged up under the status bar.
- **Dialogs** (`.dialog-frame`, `components/ui/dialog.tsx`) stay between the status bar and the
  home indicator, and scroll when they are taller than that. Do not put `overflow-hidden` on a
  `DialogContent`: on a 320 × 568 screen it cut off the bottom of the signup popup.
- **Text fields** in app mode use 16px text at every width. Under 16px, iOS zooms in when the
  field gets focus.
- **Controls:** never show one only on hover. Hide it until hover only where hover exists
  (`[@media(hover:hover)]:opacity-0`).

How it was checked on 2026-12-03: Puppeteer rendered every page in app mode at these sizes,
with the safe areas set by hand, because Chrome has none:

- 320 × 568 (iPhone SE first generation, or Display Zoom)
- 375 × 667 (iPhone SE)
- 375 × 812 (mini)
- 393 × 852 (iPhone 16)
- 440 × 956 (Pro Max)
- 744 × 1133 (iPad mini)
- 768 × 1024 (iPad with a home button)
- 820 × 1180 (iPad Air)
- 1180 × 820 (iPad Air, landscape)
- 1024 × 1366 and 1366 × 1024 (iPad Pro 13")
- 678 × 1024 (Split View)
- 320 × 1024 (Slide Over)

The script also opened the popups: login and signup, CV import, download, the phone preview and
the editor's menus. It checked three things: nothing sticks out sideways, nothing sits under the
status bar, the home indicator or the tab bar, and every popup either fits or scrolls.

To look at app mode yourself in desktop Chrome, open the developer tools, choose a device size,
and set the user agent (Network conditions) to one that ends with `CVfixarenApp/1.0`.

## Membership per provider

`premium.premium_sources` lists what grants Premium:

- `stripe`
- `apple`
- `legacy`, which is a direct write of `premium`, for example by hand.

A trigger keeps `premium` equal to "the list is not empty", so everything that reads `premium`
works unchanged. Each provider writes only its own source through `set_premium_source()`:

- the Stripe webhook and `lib/subscription.ts` write `stripe`
- `/api/webhooks/revenuecat` writes `apple`

As a result, a Stripe subscription that ends cannot switch off an Apple member, and the other
way round. A browser cannot grant itself Premium.

Migration: `supabase/migrations/20261202000000_premium_sources.sql`. Until it has run, Stripe
code falls back to writing `premium` directly, as before, so the deploy order cannot break Stripe.

## API changes made for the app (they apply to the web too)

- **`/api/save-cv` and `/api/load-cv`:** the user now comes from the access token or the session
  cookie (`lib/request-user.ts`), never from the request. Before this, anyone with a CV id could
  read the CV.
- **`/api/export-pdf`:** now requires login and Premium before Puppeteer runs. Before this it was
  open to anyone, which bypassed the paywall and could run up costs.
- **The CV generators** (`lib/generate-cv-html*.ts`) escape user text (`lib/cv-html-escape.ts`).
- **`/print`:** it no longer reads CV data from the URL, and it checks style values.
- **The editor** sends the token from the client the site logs in with (`lib/auth-token.ts`).

## What is in the repository

| Path | What |
|---|---|
| `capacitor.config.ts` | App id `se.cvfixaren.app`, the site URL, the user-agent token, the offline page |
| `app-shell/` | `offline.html` (shown when the site cannot be reached) and a fallback `index.html` |
| `ios/` | The Xcode project (Swift Package Manager), for iPhone and iPad. Info.plist in Swedish, portrait on iPhone, every orientation on iPad, permission texts, `PrivacyInfo.xcprivacy`, no entitlements |
| `codemagic.yaml` | The "iOS to TestFlight" workflow |
| `scripts/build-app-assets.cjs` | Builds the splash screens and, from `public/brand/app-icon-1024.png`, the app icon |
| `tests/app-mode.test.cjs` | `npm test` |

## Owner's setup

None of this can be done from the repository. Keys go into Vercel, RevenueCat and Codemagic,
never into chat or the repository.

### Apple

1. **App Store Connect > Agreements:** the Paid Apps Agreement must be Active, with bank and tax
   details. In-app purchases do not load without it.
2. **Trader status** (Business): required for the EU. The App Store page shows the company's
   address, phone number and email. `lib/company.ts` still has no legal name or org number, and
   `/kontakt` shows a placeholder phone number and address. Fix both before the support URL is
   set.
3. **Small Business Program:** enrol before the first sale, so Apple's commission is the lower
   rate from the start.
4. **App ID** `se.cvfixaren.app` (developer.apple.com > Identifiers). In-App Purchase is on by
   default. Version 1 uses no push and no Universal Links, so no other capability is needed.
5. **The app record** in App Store Connect:
   - Bundle id `se.cvfixaren.app`, primary language Swedish.
   - Put its Apple ID (the number under App Information) into `APP_STORE_APPLE_ID` in
     `codemagic.yaml`.
6. **The subscription** (the app > Subscriptions):
   - A subscription group containing an auto-renewable subscription of **1 week**.
   - Price tier **69 kr**, the same as the website.
   - An **introductory offer: free, 1 week**.
   - The product id is up to you, for example `se.cvfixaren.premium.weekly`.
   - It is submitted for review together with the first app version.
7. **In-App Purchase key** (Users and Access > Integrations > In-App Purchase): this is for
   RevenueCat.
8. **Sandbox tester** (Users and Access > Sandbox): an Apple ID for test purchases in TestFlight.
9. **App Store Server Notifications** (App Information): paste the URL that RevenueCat shows
   (RevenueCat, step 4). Set it for both production and sandbox.

### RevenueCat

1. Create a project and add an **App Store** app with bundle id `se.cvfixaren.app`. Give it the
   In-App Purchase key.
2. Create an **entitlement** with the identifier **`premium`**, attached to the weekly product.
   The app and the webhook both read that name.
3. Create an **offering** marked as current, with the product in its **Weekly** package. The
   paywall takes the weekly package first.
4. Copy RevenueCat's App Store Server Notifications URL into App Store Connect (Apple, step 9).
5. **Webhook** (Integrations > Webhooks):
   - URL: `https://www.cvfixaren.se/api/webhooks/revenuecat`.
   - An Authorization header value of your choice: a long random string.
   - Events for both production and sandbox.
6. Note the **public app key** (it starts with `appl_`) and a **secret API key** (v1, it starts
   with `sk_`).

### Vercel

Go to Project > Settings > Environment Variables, Production, then redeploy:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat's public app key (`appl_...`). Without it the paywall says Premium cannot be bought |
| `REVENUECAT_WEBHOOK_AUTH` | Exactly the Authorization value set on the webhook |
| `REVENUECAT_SECRET_KEY` | RevenueCat's secret key (`sk_...`). The webhook uses it to check a customer, and account deletion uses it to delete one |

### Codemagic

1. Add the app from the repository.
2. Go to Teams > Integrations > App Store Connect, and name the API key **`cvfixaren`**
   (`codemagic.yaml` refers to that name).
3. Start **iOS to TestFlight**. Do this again after any change under `ios/` or `app-shell/`, or
   to a native package.

**If the upload fails with `401 NOT_AUTHORIZED`** ("Provide a properly configured and signed
bearer token"), Apple is rejecting the API key itself. The first build, on 2026-12-03, failed
this way after building and signing the app. The key's role is not the cause: a role without
enough access gets 403, not 401. Check these:

- **In App Store Connect,** go to Users and Access > Integrations > App Store Connect API >
  **Team Keys**. The key must be there and active. An Individual key from a personal profile
  does not work.
- **In Codemagic,** the `cvfixaren` integration must hold this key's **Issuer ID** (the UUID
  above the key table) and its **Key ID**.
- **The `.p8` file** must be the one downloaded for that key. Its file name,
  `AuthKey_<Key ID>.p8`, contains the Key ID, so you can check it. Apple allows one download
  only. If the file is lost, revoke the key, make a new one with the role App Manager, and
  replace it in Codemagic under the same name.

The workflow's first step (`app-store-connect apps get`) now catches this in seconds, before
the build. It also checks that `APP_STORE_APPLE_ID` is the app's numeric Apple ID.

**If the last step fails with "Complete test information is required"**, the build itself is
fine: it is uploaded, processed and available to internal testers. The failure comes from
`submit_to_testflight`, which also sends the build to Beta App Review for external testers.
Fill in the app's TestFlight > **Test Information** page once:

- the beta app description
- the feedback email
- the review contact: first and last name, phone number and email
- sign-in information: the review account's email and password, with "Sign-in required"
  ticked

After that, a processed build can be added to an external group by hand, without a new build.

### Supabase

1. **Auth > Email templates.** Keep the link and add the code to both **Magic Link** (existing
   accounts) and **Confirm signup** (new accounts), so that one email serves both the web and
   the app. For example:

   ```html
   <p><a href="{{ .ConfirmationURL }}">Logga in på CVfixaren</a></p>
   <p>Loggar du in i appen? Ange koden: <strong>{{ .Token }}</strong></p>
   ```

   Right after saving, log in on the website once. At Bostadscentralen a stray quote in the
   template stopped logins for 19 hours.
2. **Auth > Providers > Email:** "Email OTP length" must be **6** (`LOGIN_CODE_LENGTH` in
   `components/app/email-code-step.tsx`).
3. **The review account** `appreview@cvfixaren.se` (`lib/review-account.ts`). It was created
   on 2026-12-03 with `node scripts/create-review-account.cjs`.
   - **Password login:** its inbox does not exist. Typing the address in the login or signup
     popup therefore opens the password field instead of sending a code.
   - **Free:** it is a normal free account, so the reviewer can buy Premium with a sandbox
     Apple ID.
   - **No email:** its premium row has `marketing_opt_out`, so the reminder and job-alert
     emails skip it.
   - **The password** is in `cvfixaren-app-review-account.txt` in your home folder, never in
     the repository.
   - **If Apple deletes the account,** or the password is lost:
     - Run the script again: it recreates a missing account.
     - Use `--reset-password` to replace the password, then update it in App Store Connect.

4. **Run the migration** `supabase/migrations/20261202000000_premium_sources.sql` in the SQL
   editor.

**Deploy order:**

1. The SQL.
2. The Vercel variables.
3. The site.
4. The first Codemagic build.

Stripe keeps working in between. The RevenueCat webhook answers 500 until the migration has run,
and RevenueCat retries.

### App icon

Put a 1024×1024 PNG at `public/brand/app-icon-1024.png`. It must have no transparency and no
rounded corners. Then run `node scripts/build-app-assets.cjs`. Until then the app has
Capacitor's placeholder icon, and App Review rejects that.

### App Store privacy answers

These must match `ios/App/App/PrivacyInfo.xcprivacy`.

- **Data used for tracking:** none.
- **Email address:** linked to the account. Used for app functionality, and for Developer's
  Advertising or Marketing: the reminder email about an unfinished CV
  (`/api/cron/abandoned-cv`).
- **Data collected, all linked to the account and used for app functionality only:**
  - name
  - phone number
  - physical address
  - photos (the CV photo)
  - other user content (the CV)
  - user ID
  - purchase history
- **Diagnostics** (errors): not linked to the account.

### The App Store submission

`docs/app-store-submission.md` has every field of the App Store Connect submission, written for
the agent that fills it in. It covers:
- the app information, age rating, price and availability
- the privacy answers
- the subscription
- the store text
- the review notes

It also lists the **OWNER** values that only you can give, and the checks to make before
submitting.

Apple usually asks for a screen recording of the purchase and the deletion, so make one on
TestFlight.

## Not verified yet

- **Little has run on a device yet.** Build 1 (iPhone only) reached TestFlight. These all need
  a TestFlight build, on an iPhone and an iPad:
  - the safe areas
  - the tab bar
  - on the iPad: rotation, Split View and the editor side by side
  - the keyboard: when it opens, iOS moves the page so the field stays in view. Check the editor
    and the popups on a small iPhone in particular.
  - the offline page (`server.errorPath` is documented for Android only)
  - the in-app browser
  - the share sheet for the PDF
  - the code login
  - purchases
  - account deletion
- **The RevenueCat webhook and account deletion have not run against real services.** Try
  deletion on throwaway accounts first: one that has paid through Stripe and one that has not.
- **The code login** cannot be tried until the email templates above are set.
- **`npm test` covers only part of this:** app mode, the config files, the links and the file
  names. It does not cover the screens.

## Open points for the owner

- **The terms and the privacy policy** have drafted sections on Apple billing, RevenueCat and
  account deletion. Read them before publishing. Two things need deciding:
  - The right of withdrawal (ångerrätt) for the first week.
  - The 48-hour rule before a Stripe member may cancel on `/profil/konto`.
- **The LinkedIn import** fetches profiles through a scraping service (iScraper). In an app this
  may be questioned under guideline 5.2.2. Hiding it in the app is one line if Apple asks.
- **The App Store screenshots and description** are still to be made. Because the app supports
  iPad, App Store Connect asks for iPad screenshots (the 13-inch size) as well as iPhone ones.
