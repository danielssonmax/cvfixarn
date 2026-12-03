# CVfixaren iOS app: brief

Written 2026-12-02 for the session that plans the iOS app. Bostadscentralen
(`C:\Users\danie\Downloads\next-app`) was turned into an App Store app just before this, and that
project is the reference. Every file and line below was checked on 2026-12-02. Code changes after
that, so check again before relying on a line number.

**This brief is a starting point, not a spec.** Read the code and the reference files yourself and
correct this brief where it is wrong.

## Status, 2026-12-02 (build session)

Steps 1 to 3 are built in the working tree and not committed. Push and Universal Links are left out
of version 1. `docs/ios-app.md` describes what was built, the owner's setup and what is still
unverified. That document is current, and where it differs from this brief, it is right.

Corrections to the brief below:

- **2.1:** jsPDF's `pdf.save()` in `CVMallClient.tsx` is dead code. Its `handleDownloadClick` is
  never used. The download that runs is the Puppeteer export reached from
  `components/resume-editor.tsx`, which now saves through `saveFile` (`lib/app-shell.ts`).
- **2.2:** done. The renderer escaping is in `lib/cv-html-escape.ts`, and `/print` no longer reads
  data from the URL.
- **2.3:** done with `premium.premium_sources`. See `docs/ios-app.md`.
- **2.6:** the editor already has a mobile layout with its own bottom bar. In the app it fills the
  screen and has no tab bar.
- **Step 0:** with no push and no Universal Links in version 1, the App ID needs no extra
  capability. Both email templates (Magic Link and Confirm signup) need the code.
- **Toasts:** no `<Toaster />` is mounted anywhere, so `toast()` calls show nothing. The app's
  screens use inline messages instead. This was already true on the website and is not fixed here.
- **Decisions taken:**
  - Codemagic, with no Mac.
  - Apple purchase only in the app, through RevenueCat.
  - A weekly App Store subscription with a free first week, matching Stripe's 69 kr per week.
  - No push.

## 1. What cvfixaren is today

- Next.js 15 (App Router, no `src/`) on Vercel. Supabase for auth and data. Stripe embedded
  checkout for a subscription with a 7-day trial. Membership in a `premium` table. Resend for email.
  GTM, Google tag and Vercel Analytics. A cookie banner (`components/cookie-consent.tsx`, mounted in
  `app/layout.tsx`). AI CV tailoring through Anthropic.
- **Login** is an emailed link: `signInWithOtp` in `components/login-popup.tsx`,
  `components/signup-popup.tsx` and `app/auth/fortsatt/FortsattClient.tsx`. A password login
  already exists (`app/api/login/route.ts`, `contexts/AuthContext.tsx:48`), which Apple's review
  account can use.
- **Not there yet:** account deletion (none anywhere), a test suite for the site, a finished privacy
  policy and a working contact page (see 2.5).
- **Uncommitted work in the tree** that is not part of this job: `package.json` (three `extension:*`
  scripts), `chrome-extension/` and `public/chrome-extension-privacy.*`. Leave them alone.

## 2. What is different from Bostadscentralen

### 2.1 The PDF download will not work in the app

The editor saves the PDF in two ways that an iOS web view ignores:

- A download link on a blob: `components/resume-editor.tsx:2515-2518`, reached through
  `editorRef.current?.download()` at `app/profil/skapa-cv/CVMallClient.tsx:574` and `:609`.
- jsPDF's `pdf.save("resume.pdf")` at `app/profil/skapa-cv/CVMallClient.tsx:521`.

In the app, write the file with `@capacitor/filesystem` and open the share sheet with
`@capacitor/share`. Downloading the CV is the product's core action. It is also the strongest answer
to Apple's "repackaged website" rule (guideline 4.2).

### 2.2 Close the API holes first

These are open since the audit of 2026-11-03:

- `app/api/load-cv/route.ts` uses the service-role key, and its `user_id` filter is optional:
  **anyone with a CV id gets the whole CV**.
- `app/api/save-cv/route.ts` takes `user_id` from the request body ahead of the token, so anyone can
  write to any account.
- `app/api/export-pdf/route.ts` has no login or membership check. It runs Puppeteer with 3008 MB
  (`vercel.json`), so it is both **a free way around the purchase** and a way to run up costs.

The fix pattern already exists: `getUserIdFromRequest` in `lib/subscription.ts`, as
`app/api/optimize-cv/route.ts` uses it. Also escape user text in the CV renderer.

### 2.3 One membership flag shared by two providers

`premium.premium` is a single flag. The Stripe webhook and the manual reconcile route
(`app/api/cron/reconcile-premium/route.ts`) both call `syncPremiumWithSubscription` in
`lib/subscription.ts`. It sets the flag to false when the user's Stripe subscriptions have all ended,
**even if Apple is billing that user**. An Apple expiry would just as easily switch off an active
Stripe member. `getSubscriptionStatus` also falls back to Stripe checkout sessions.

The reconcile route is not scheduled: the owner runs it by hand with CRON_SECRET. It is not in
`vercel.json`.

Before the Apple webhook goes live, membership has to record which provider granted it. In next-app
this is `paid_sources` (`supabase/migrations/20261130110000_membership_sources.sql`). Here it belongs
on the `premium` table, and each provider changes only its own entry.

### 2.4 Apple's rule on AI and personal data (guideline 5.1.2)

CV text is personal data sent to a third-party AI. Only `app/api/optimize-cv/route.ts` calls
Anthropic. It already requires login and Premium, and the feature is behind
`NEXT_PUBLIC_CV_OPTIMIZE_ENABLED` (`components/resume-editor.tsx:536`,
`components/jobs/job-cv-cta.tsx:12`). If it is on in the app, add a one-time consent screen before
the first AI call. The screen must name who receives the text, and Anthropic must be named in the
privacy policy. If it is off at submission, add the screen before switching it on.

### 2.5 Support and privacy pages must be real

App Store Connect requires a support URL and a privacy policy URL, and the reviewer opens both.

- `lib/company.ts` has an empty `legalName` and `orgNumber`. `app/integritetspolicy/page.tsx` reads
  them, and it is still a draft.
- `app/kontakt/page.tsx` shows a placeholder phone number (08-123 45 67) and address
  (Storgatan 1). Its form has no submit handler.

### 2.6 The editor must work on a phone

The 2026-11-03 audit found no mobile navigation, and a cookie banner that blocks clicks. The banner
will be off in the app, but check the editor itself at phone width before building anything else.

### 2.7 Emails to the review account

`/api/cron/abandoned-cv` runs every hour (`0 * * * *`) and `/api/cron/job-alerts` runs weekly.
Exclude Apple's review account from both.

### 2.8 viewport-fit

`app/layout.tsx` has no `viewport` export. Add `viewportFit: 'cover'` through Next's
`export const viewport` so it is in the server-rendered meta tag (see lesson 2).

## 3. Roadmap

### Step 0. Owner's setup (in parallel with step 1)

- App Store Connect:
  - Create the app record and the bundle id (suggested `se.cvfixaren.app`). Tick **Push** and
    **Associated Domains** before the first build.
  - Fill in the Paid Apps Agreement, bank and tax forms until it shows **Active**.
  - Set EU trader status and join the Small Business Program.
- Codemagic: a new app with the App Store Connect API key.
- RevenueCat: a new project.
- Supabase: add the login code (`{{ .Token }}`) to the email template. Test a login right after
  saving it (lesson 8).

### Step 1. Before the app

- Close the three API holes and escape user text in the CV renderer (2.2).
- Check the editor at phone width and fix what blocks use (2.6).
- Record membership per provider. Neither the Stripe webhook nor the reconcile route may clear an
  Apple member (2.3).

### Step 2. Shell and app mode

- Capacitor 8 shell loading `https://www.cvfixaren.se`, an offline page, the Codemagic workflow and
  a first TestFlight build.
- App detection on the client by a user-agent token. In the app:
  - all trackers and the cookie banner off
  - safe areas and `viewportFit` (2.8)
  - external links in the in-app browser
- Code login in the app (a 6-digit code instead of the link), password login for the review account,
  and account deletion (Apple requires it in the app).

### Step 3. Native features and payments

- PDF to the share sheet (2.1).
- Photo and CV file upload, with the permission texts in Info.plist.
- A tab bar built in web code (proposal: Mina CV / Skapa / Jobb / Konto).
- Apple purchase through RevenueCat: its own paywall, a webhook, restore, and manage-subscription.
  Stripe is never offered in the app.
- The AI consent screen (2.4).
- Optional, the owner's call: push for the weekly job alerts, and Universal Links.

### Step 4. Test and submit

- Work through a TestFlight checklist. Make one sandbox purchase that works, and record the screen.
- Update the terms and privacy policy for Apple billing, and for Anthropic if AI is on.
- Submit the version and the subscription together (lesson 6), with review notes, the review
  account and the recording (lesson 7).

## 4. Reference files in next-app

Paths are relative to `C:\Users\danie\Downloads\next-app`, and all of them exist. next-app keeps its
code under `src/` and its membership on `profiles.paid`. cvfixaren has no `src/` and uses a `premium`
table. Copy the approach, not the code blindly.

| File | What it shows |
|---|---|
| `docs/ios-app.md` | **Read first.** How app mode works, membership per provider, push, owner's setup (Apple, RevenueCat, secrets, Codemagic, Supabase, privacy answers), what is unverified and what is left. |
| `capacitor.config.ts` | Shell pointing at the live site, user-agent token, `allowNavigation` for the bare domain, offline `errorPath`, `contentInset: 'never'`. |
| `codemagic.yaml` | Cloud build, signing and TestFlight upload without a Mac. |
| `src/utils/appMode.ts` | App detection from the user-agent token, read in the browser only, so pages stay cacheable. No imports, so middleware, inline scripts and components can all share it. |
| `src/lib/app-shell.ts` | Own-host check, external links in the in-app browser. Native plugins are loaded only in the app. |
| `src/lib/app-purchases.ts` | RevenueCat purchase and restore. Logs in with the Supabase user id so the purchase belongs to the account. |
| `src/lib/app-push.ts` | Push permission, device-token registration, opening the tapped item. |
| `src/components/app/AppShell.tsx` | Everything app-only that is not a style: tab bar, link handling, push. Mounted once. |
| `src/components/app/AppTabBar.tsx` | Tab bar built in web code. |
| `src/components/app/AppPaywall.tsx` | Apple paywall: offer, buy, restore, EULA link, error codes shown on screen. |
| `src/components/auth/LoginForm.tsx` | Code login in the app (`LOGIN_CODE_LENGTH` must equal Supabase's OTP length), password fallback. |
| `supabase/functions/revenuecat-webhook/index.ts` | Records Apple membership on the right account. |
| `supabase/functions/delete-account/index.ts` | Account deletion as Apple requires it. |
| `supabase/migrations/20261130110000_membership_sources.sql` | Membership per provider (`paid_sources`): the model for 2.3. |
| `ios/App/App/` | `Info.plist` (permission texts), `App.entitlements`, `PrivacyInfo.xcprivacy`, `AppDelegate.swift`, `SceneDelegate.swift`. |
| `tests/app-mode.test.cjs` | Tests app detection and that no tracker or banner loads in the app. Checks that the token matches `capacitor.config.ts`. |
| `tests/app-native.test.cjs` | Tests Universal Links, push, the paywall and the native project. |

## 5. Lessons from the Bostadscentralen build

1. **No Mac is needed to create the project.** `npx cap add ios` works on Windows. Codemagic does
   the builds.
2. **iOS ignores viewport-fit when a script sets it.** Symptom: the page does not draw under the
   notch. Fix: put `viewport-fit=cover` in the server-rendered meta tag.
3. **Never return or await a Capacitor plugin object from an async function.** The proxy answers
   `then`, so the promise never settles. Symptom: the paywall loader spun forever. Fix: return the
   module and read the plugin from it.
4. **Codemagic archive fails with exit 65** when the signing profile lacks the app's capabilities.
   Tick Push and Associated Domains on the bundle id before the first build.
5. **RevenueCat error 23 means the App Store returned no products.** Check that the Paid Apps
   Agreement is Active, that the product id matches, and that the countries are set. This was not
   fully solved in next-app at the time of writing.
6. **The first subscription can only be submitted together with an app version.**
7. **The first review asked for a screen recording of the purchase, a login, and a description of
   the app, its services and content rights.** Supply all of it in the first submission.
8. **A stray quote in the Supabase email template stopped every login email for 19 hours.** Test a
   login right after saving the template.
9. **There is no Safari inspector for the shipped app.** Show an error code on the paywall and report
   it to the server.
10. **Site changes reach the app on deploy.** Only native changes need a new build (20–30 minutes on
    Codemagic).
11. **Keys never go in chat or the repo.** An APNs key had to be replaced in next-app after one did.

## 6. Working rules

- Run `git status` first.
- Commit, push and deploy only when the owner asks.
- Paste SQL in the chat for the owner to run. Do not apply migrations yourself.
- The Chrome extension is out of scope. Its uncommitted files stay untouched.
- `.env.local` points at production. Test anything that writes to Stripe, Supabase or email with
  care, or by review.

## 7. Decisions to confirm with the owner before building

Defaults are what next-app did.

1. Builds on Codemagic, no Mac. *(Default: yes.)*
2. Apple purchase only in the app, through RevenueCat. *(Default: yes; Stripe is never shown in the
   app.)*
3. The same Apple Developer company account as Bostadscentralen, or a different one.
4. Subscription period and price on the App Store, and whether it has a trial like Stripe's 7 days.
5. Whether AI tailoring (`NEXT_PUBLIC_CV_OPTIMIZE_ENABLED`) is on in the app at launch.
6. Push for the weekly job alerts: yes or no.
