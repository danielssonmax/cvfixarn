# App Store Connect: submitting CVfixaren 1.0

Instructions for the agent that fills in App Store Connect for the CVfixaren iOS app. It works in
the owner's App Store Connect account, in a browser. Every value to enter is given below.

## The app

| | |
|---|---|
| App name | CVfixaren |
| Apple ID | 6842340703 |
| Bundle ID | se.cvfixaren.app |
| SKU | 1337 |
| Primary language | Swedish |
| Platforms | iPhone and iPad |
| Price | Free, with one auto-renewable subscription (Premium) |

The App Store text is in Swedish. The notes to App Review are in English.

## Rules

1. **Do not submit.** Fill in everything, then stop before "Add for Review" and "Submit to App
   Review" and report to the owner. Submit only when the owner says so in this conversation.
2. **Never invent a value.** If an item below is marked **OWNER**, ask the owner for it. If the
   owner is not available, leave the field empty and put it on your report.
3. **Do not touch these:**
   - agreements, banking or tax
   - users and roles
   - API keys and integrations
   - the bundle ID, the SKU, or the ID of a product that already exists
   - builds: never expire or delete one
   - anything outside the app CVfixaren

   Do not accept any agreement on the owner's behalf.
4. **The review account's password** comes from the owner: it is in the file
   `C:\Users\danie\cvfixaren-app-review-account.txt` on the owner's computer. Type it only into
   App Review Information > Password and, if asked, TestFlight > Test Information. Never write
   it anywhere else: not in a note, a report or a chat message.
5. **If a screen does not match** these instructions, because App Store Connect has changed a
   label or moved a section, find the field with the same meaning. If none fits, stop and ask.
   Do not guess.
6. **Save after each section** and check the page shows no error before going on.

## Before you start: check, do not fix

Check each item. Report any that is not met. If item 1, 3 or 6 is not met, stop: the
submission cannot go ahead.

1. **The Paid Apps Agreement** is Active (Business > Agreements). Without it the subscription
   cannot be sold or reviewed.
2. **Trader status** (EU Digital Services Act) is complete under Business. Apple shows the
   trader's address, phone number and email on the App Store page in the EU.
3. **The build:** TestFlight has a processed build with iPad support and the green "CV" icon.
   Its build number must be **2 or higher**. Build 1 is iPhone-only with a placeholder icon;
   never select it.
4. **Screenshots** have been supplied by the owner (sizes under "Version 1.0" below).
5. **The support page:** https://www.cvfixaren.se/kontakt shows the company's real contact
   details. On 2026-12-03 it still showed a placeholder phone number ("08-123 45 67") and
   address ("Storgatan 1"). App Review opens the support URL.
6. **The subscription works in TestFlight:** the owner has bought it with a sandbox Apple ID
   and downloaded a CV.

## 1. App Information (General > App Information)

| Field | Value |
|---|---|
| Name | `CVfixaren` |
| Subtitle | `Skapa CV med färdiga mallar` |
| Primary language | Swedish |
| Primary category | Business |
| Secondary category | Productivity |
| Content rights | **Yes**, the app contains, shows or accesses third-party content, and **yes**, we have the rights. The job ads come from the Swedish Public Employment Service's open API (JobTech, licence CC0). |
| License agreement | Apple's standard license agreement (leave as it is) |

**App Store Server Notifications** (on this page):
- Version 2, for both the production URL and the sandbox URL.
- **OWNER:** the URL RevenueCat shows for its App Store Server Notifications.

**Age Rating** (Edit next to Age Rating). Answer the questionnaire:

- every content question (violence, sexual content, profanity, horror, drugs, alcohol and
  tobacco, gambling, contests, medical or wellness topics, mature themes): **None** or **No**
- unrestricted web access: **No**. Links open single pages in an in-app browser, and the app has
  no browser of its own.
- user-generated content shared with other users: **No**
- messaging or chat: **No**
- advertising: **No**
- parental controls and age assurance: **No**
- made for kids: **No**

The expected result is the lowest age rating (4+). If a different rating comes out, report the
answer that caused it.

## 2. Pricing and Availability

| Field | Value |
|---|---|
| Price | Free (0 kr), base country Sweden |
| Availability | **Sweden only** (the app and its job ads are Swedish). The owner may widen it later. |
| Distribution | Public |
| iPhone and iPad apps on Apple silicon Macs | **Off** (not tested on a Mac) |
| Apple Vision Pro | **Off** (not tested) |

## 3. App Privacy (Trust and Safety > App Privacy)

**Privacy Policy URL:** `https://www.cvfixaren.se/integritetspolicy`

Answer "Yes, we collect data from this app". Then select these data types and answer for each one.

| Data type | Purposes | Linked to the user | Used for tracking |
|---|---|---|---|
| Contact Info > Email Address | App Functionality, **and** Developer's Advertising or Marketing (the reminder email about an unfinished CV) | Yes | No |
| Contact Info > Name | App Functionality | Yes | No |
| Contact Info > Phone Number | App Functionality | Yes | No |
| Contact Info > Physical Address | App Functionality | Yes | No |
| User Content > Photos or Videos | App Functionality (the CV photo) | Yes | No |
| User Content > Other User Content | App Functionality (the CV's text) | Yes | No |
| Identifiers > User ID | App Functionality | Yes | No |
| Purchases > Purchase History | App Functionality | Yes | No |
| Diagnostics > Other Diagnostic Data | App Functionality | **No** | No |

Select nothing else. These answers must match the privacy manifest in the build
(`ios/App/App/PrivacyInfo.xcprivacy`). Then publish the privacy answers.

## 4. The subscription (Monetization > Subscriptions)

The owner may already have created it. If so, check the values and fill in what is missing.
**Do not create a second group or a second product.**

**Subscription group**
- Reference name: `CVfixaren Premium`
- Localization, Swedish:
  - Subscription group display name: `CVfixaren Premium`
  - App name display: use the app name

**Subscription**

| Field | Value |
|---|---|
| Reference name | `Premium vecka` |
| Product ID | `se.cvfixaren.premium.weekly`. It cannot be changed once saved. If a product exists already, keep its ID and tell the owner what it is. |
| Duration | 1 week |
| Family Sharing | Off |
| Price | Sweden: **69,00 kr**. Let Apple set the other countries from it. |
| Availability | All countries the app is available in |
| Localization, Swedish: display name | `CVfixaren Premium` |
| Localization, Swedish: description | `Ladda ner ditt CV som PDF, redo att skicka` |

**Introductory offer**
- Type: Free
- Duration: 1 week
- Countries: all
- Start: today
- End: none

**Review information** for the subscription:
- **Screenshot:** the paywall in the app, which the owner supplies. **OWNER.**
- **Review notes:** `The subscription unlocks downloading the CV as a PDF. It is offered when the user taps "Ladda ned" in the CV editor.`

The subscription is ready when its status is "Ready to Submit". The first subscription of an app
can only be reviewed together with an app version (section 5).

## 5. Version 1.0 (iOS App > 1.0)

### Screenshots

Upload the files the owner supplies. **OWNER.**
- **iPhone, 6.9-inch display:** 1320 × 2868 or 1290 × 2796 pixels, portrait. 3 to 10 images.
- **iPad, 13-inch display:** 2064 × 2752 or 2048 × 2732 pixels, portrait or landscape. 3 to 10
  images. Required because the app supports iPad.

Suggested order:
1. the editor with a filled-in CV
2. the template picker
3. the CV preview
4. the job search
5. Mina CV

### Text

**Promotional text:**

```
Skapa ett professionellt CV på några minuter. Välj bland 15 ATS-anpassade mallar, fyll i dina uppgifter och se ditt CV växa fram medan du skriver.
```

**Description:**

```
CVfixaren är en svensk CV-byggare. Fyll i dina uppgifter steg för steg, se ditt CV växa fram medan du skriver och välj den mall som passar dig och ditt yrke.

SÅ FUNKAR DET
• Fyll i personuppgifter, erfarenhet, utbildning, kompetenser och språk
• Se ditt CV i förhandsgranskningen medan du skriver
• Byt mellan 15 ATS-anpassade mallar, typsnitt, textstorlek och färg
• Har du redan ett CV? Ladda upp det som PDF eller Word så fyller vi i fälten åt dig
• Spara flera CV och fortsätt där du slutade

LEDIGA JOBB
Sök bland lediga jobb från Arbetsförmedlingen direkt i appen.

PREMIUM
Du skapar och redigerar ditt CV gratis. Med CVfixaren Premium laddar du ner ditt CV som PDF, redo att skicka till arbetsgivare.
• CVfixaren Premium kostar 69 kr per vecka. Den första veckan är gratis för nya prenumeranter.
• Betalningen dras från ditt Apple-konto när gratisveckan är slut.
• Prenumerationen förnyas automatiskt om du inte säger upp den senast 24 timmar innan perioden tar slut. Du säger upp den under Prenumerationer i dina Apple-inställningar. Ingen bindningstid.

Du kan radera ditt konto när som helst under Konto i appen.

Användarvillkor: https://www.cvfixaren.se/anvandarvillkor
Integritetspolicy: https://www.cvfixaren.se/integritetspolicy
Apples licensavtal (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

**Keywords:**

```
cv-mall,cvmall,meritförteckning,jobbansökan,ansökan,lediga jobb,jobb,ats,resume,mallar,pdf,arbete
```

Do not add other apps' names or trademarks. Apple rejects keywords that use them.

| Field | Value |
|---|---|
| Support URL | `https://www.cvfixaren.se/kontakt` (see "Before you start", item 5) |
| Marketing URL | `https://www.cvfixaren.se` |
| Version | `1.0` |
| Copyright | `2026 ` followed by the company's registered name. **OWNER.** |
| Routing app coverage file | none |

### Build

- Select the newest processed build with a build number of 2 or higher (see "Before you
  start", item 3).
- Export compliance is answered in the build (no non-exempt encryption). If App Store Connect
  still asks, answer that the app uses no encryption other than the exemptions (standard
  HTTPS).
- **Advertising Identifier (IDFA):** No.

### In-App Purchases and Subscriptions

On the version page, add `Premium vecka` so it is reviewed with this version.

### App Review Information

| Field | Value |
|---|---|
| Sign-in required | Yes |
| User name | `appreview@cvfixaren.se` |
| Password | from the owner (Rules, item 4) |
| Contact first name, last name, phone, email | **OWNER** |
| Attachment | a screen recording, if the owner supplies one (see below) |

**Notes:**

```
CVfixaren is a Swedish CV builder. The app is in Swedish.

SIGNING IN
Open the "Mina CV" tab and tap "Logga in". Enter appreview@cvfixaren.se and tap "Fortsätt". This demo account has no inbox, so the app asks for its password instead of sending a login code. Real users sign in with a 6-digit code sent to their email address.

CREATING A CV
Creating and editing a CV is free. Tap the "Skapa" tab and fill in a few fields; the preview updates as you type. On iPhone, "Förhandsgranska" shows the CV full screen with templates, fonts and colours. On iPad the preview is shown beside the form.

IN-APP PURCHASE
Tap "Ladda ned" in the editor. When signed in, the app shows the CVfixaren Premium paywall: an auto-renewable weekly subscription, 69 kr per week, with the first week free. After buying with a sandbox account, "Ladda ned" creates the PDF and opens the iOS share sheet ("Spara i Filer", Mail). "Återställ köp" restores purchases. There is no other way to pay in the app.

ACCOUNT DELETION
Konto tab > "Radera mitt konto", then type RADERA to confirm. If you delete the demo account, please tell us in your reply so we can recreate it for later reviews.

JOB ADS
The "Jobb" tab lists job ads from the Swedish Public Employment Service's open API (JobTech, licence CC0). Application links open in an in-app browser.

NATIVE FEATURES
Apple in-app purchase with restore, PDF export through the share sheet and Files, the camera and photo library for the CV photo, a tab bar, an in-app browser for outside links, and an offline screen.
```

If the owner says the AI CV suggestions are switched on in production
(`NEXT_PUBLIC_CV_OPTIMIZE_ENABLED`), add this paragraph to the notes:

```
AI SUGGESTIONS
Premium users can ask for suggestions to improve their CV. Before the first request the app asks for consent to send the CV text to our AI provider, Anthropic (USA).
```

**Screen recording.** Apple often asks for one. The owner records it on TestFlight; it shows:
- the password login
- creating a CV
- the sandbox purchase
- the PDF in the share sheet
- account deletion

If it exists, attach it here.

### Version release

Choose "Manually release this version", so the owner decides when it goes live after approval.

## 6. TestFlight > Test Information (optional, for external testers)

This is only needed if the owner wants external testers. Build uploads also stop failing at
their last step once it is filled in.

| Field | Value |
|---|---|
| Beta app description | `CVfixaren: skapa ett CV med färdiga mallar och ladda ner det som PDF.` |
| Feedback email | `support@cvfixaren.se` |
| Review contact | the same as App Review Information. **OWNER.** |
| Sign-in required | Yes: `appreview@cvfixaren.se` and its password |

## 7. Report to the owner

When every section is saved, stop and send the owner a report. Do not include the password.
The report lists:

- each section, saved or not
- every **OWNER** value still missing
- every check under "Before you start" that failed
- anything that differed from these instructions, and what you did about it
- the question: "Everything is filled in. Shall I submit it for review?"

Only after a yes:
1. Choose "Add for Review", then "Submit to App Review".
2. Confirm that the version and the subscription both show "Waiting for Review".
