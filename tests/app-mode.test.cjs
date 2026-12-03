// App mode: the site inside the iOS app (lib/app-mode.ts). The app is
// recognised by its user agent, in the browser only, and there the site loads
// no tracking tag, captures no click id and shows no cookie banner.
//   npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const APP_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 CVfixarenApp/1.0';
const SAFARI_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';

/** Compiles lib/<name>.ts in a sandbox; '@/lib/x' imports are compiled the same way. */
function loadLib(globals = {}) {
  const cache = {};
  function load(name) {
    if (cache[name]) return cache[name];
    const code = ts.transpileModule(read(`lib/${name}.ts`), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const exports = {};
    cache[name] = exports;
    const requireStub = (id) => {
      if (id.startsWith('@/lib/')) return load(id.slice('@/lib/'.length));
      throw new Error(`unexpected import in a test sandbox: ${id}`);
    };
    vm.runInNewContext(code, { exports, require: requireStub, URL, console, setTimeout, clearTimeout, ...globals });
    return exports;
  }
  return load;
}

test('the app is recognised by the token Capacitor appends to the user agent', () => {
  const { isAppUserAgent, APP_UA_TOKEN } = loadLib()('app-mode');
  assert.equal(isAppUserAgent(APP_UA), true);
  assert.equal(isAppUserAgent(SAFARI_UA), false);
  assert.equal(isAppUserAgent(null), false);
  assert.equal(isAppUserAgent(undefined), false);
  // The name without a version is not the token: a page that mentions the app is not the app.
  assert.equal(isAppUserAgent(`Mozilla/5.0 ${APP_UA_TOKEN}`), false);

  // capacitor.config.ts cannot import the constant, so it repeats it.
  const config = read('capacitor.config.ts');
  const appended = config.match(/appendUserAgent:\s*"([^"]+)"/)?.[1];
  assert.ok(appended, 'capacitor.config.ts must append a user agent');
  assert.equal(isAppUserAgent(`Mozilla/5.0 ${appended}`), true);
  assert.match(config, /url:\s*"https:\/\/www\.cvfixaren\.se"/, 'the app loads the www host, which is the canonical one');
});

test('isApp is false on the server and in a browser, true in the app', () => {
  assert.equal(loadLib()('app-mode').isApp(), false);
  assert.equal(loadLib({ navigator: { userAgent: SAFARI_UA } })('app-mode').isApp(), false);
  assert.equal(loadLib({ navigator: { userAgent: APP_UA } })('app-mode').isApp(), true);
});

test('the <head> script marks the document in the app only', () => {
  const { APP_MODE_SNIPPET } = loadLib()('app-mode');
  const fakeDocument = () => {
    const attributes = {};
    return { attributes, documentElement: { setAttribute: (key, value) => { attributes[key] = value; } } };
  };

  const web = { window: {}, document: fakeDocument() };
  vm.runInNewContext(APP_MODE_SNIPPET, { ...web, navigator: { userAgent: SAFARI_UA } });
  assert.deepEqual(web.document.attributes, {});
  assert.equal(web.window.__CVF_APP__, undefined);

  const app = { window: {}, document: fakeDocument() };
  vm.runInNewContext(APP_MODE_SNIPPET, { ...app, navigator: { userAgent: APP_UA } });
  assert.deepEqual(app.document.attributes, { 'data-app': '1' });
  assert.equal(app.window.__CVF_APP__, true);

  // A script that throws must never stop the page: nothing is defined here at all.
  vm.runInNewContext(APP_MODE_SNIPPET, {});
});

test("viewport-fit=cover is in the server's viewport tag, where iOS reads it", () => {
  // Set later from a script, iOS ignores it and reports 0 for the status bar,
  // Dynamic Island and home indicator: the header ends up under the clock.
  assert.match(read('app/layout.tsx'), /export const viewport: Viewport = \{[^}]*viewportFit: "cover"/);
  assert.match(read('app/layout.tsx'), /<script id="cvf-app-mode" dangerouslySetInnerHTML=\{\{ __html: APP_MODE_SNIPPET \}\} \/>/);
  // app mode is on <html> before React hydrates, so React must not report the attribute.
  assert.match(read('app/layout.tsx'), /<html lang="sv"[^>]*suppressHydrationWarning>/);
});

test('a web-only script runs in a browser and never in the app', () => {
  const { webOnlyScript } = loadLib()('app-mode');
  const run = (context) => {
    const sandbox = { ran: false, ...context };
    vm.runInNewContext(webOnlyScript('ran=true;'), sandbox);
    return sandbox.ran;
  };
  assert.equal(run({ navigator: { userAgent: SAFARI_UA } }), true);
  assert.equal(run({ navigator: { userAgent: APP_UA } }), false);
  assert.equal(run({}), true);
});

test('every Google loader in the layout is web-only, and Vercel Analytics drops app events', () => {
  const layout = read('app/layout.tsx');
  // Each <Script> that loads something from Google wraps its code in webOnlyScript.
  const loaders = [...layout.matchAll(/<Script id="([^"]+)"[^>]*>\s*\{([\s\S]*?)\}\s*<\/Script>/g)];
  const byId = Object.fromEntries(loaders.map((match) => [match[1], match[2].trim()]));
  for (const id of ['google-tag-manager', 'google-analytics']) {
    assert.ok(byId[id], `${id} is in the layout`);
    assert.ok(byId[id].startsWith('webOnlyScript('), `${id} must be wrapped in webOnlyScript`);
  }
  assert.match(byId['google-analytics'], /googletagmanager\.com\/gtag\/js/);
  // No tag loads by a src of its own, which no guard could stop.
  assert.doesNotMatch(layout, /<Script[^>]*\bsrc=/);
  // Vercel's measurements go through WebAnalytics, which drops every event in the app.
  assert.doesNotMatch(layout, /@vercel\//);
  assert.match(read('components/web-analytics.tsx'), /<Analytics beforeSend=\{\(event\) => \(isApp\(\) \? null : event\)\} \/>/);
});

test('the cookie banner never opens in the app, and no click id is captured there', () => {
  assert.match(read('components/cookie-consent.tsx'), /useEffect\(\(\) => \{[\s\S]{0,200}if \(isPrintPage \|\| isApp\(\)\) return/);
  assert.match(read('components/referrer-tracker.tsx'), /if \(isApp\(\)\) return\s*captureGclidsFromUrl\(\)/);
});

test('the app styles are keyed on data-app and cost the web nothing', () => {
  const css = read('app/globals.css');
  // Zero on the web, so shared classes such as pb-[var(--app-tabbar)] change nothing there.
  assert.match(css, /:root \{\s*--app-top: 0px;\s*--app-bottom: 0px;\s*--app-tabbar: 0px;\s*\}/);
  assert.match(css, /html\[data-app\] \{[^}]*--app-top: env\(safe-area-inset-top, 0px\);[^}]*--app-tabbar: calc\(4rem \+ env\(safe-area-inset-bottom, 0px\)\);/);
  const tailwind = read('tailwind.config.js');
  assert.match(tailwind, /addVariant\("app", "html\[data-app\] &"\)/);
  assert.match(tailwind, /addVariant\("web", "html:not\(\[data-app\]\) &"\)/);
  // The tab bar is in every page's HTML and shown by CSS in the app only.
  assert.match(read('components/app/app-tab-bar.tsx'), /className="[^"]*\bhidden\b[^"]*\bapp:flex\b/);
  // The sticky header stops below the status bar in the app.
  assert.match(read('components/header.tsx'), /sticky top-0[^"]*app:top-\[var\(--app-top\)\]/);
});

test('the native project is an iPhone and iPad app with its permission texts', () => {
  const plist = read('ios/App/App/Info.plist');
  const value = (key) => plist.match(new RegExp(`<key>${key}</key>\\s*<(?:string>([^<]*)</string|(true|false)/|array>([\\s\\S]*?)</array)>`))?.slice(1).find((v) => v !== undefined);
  // Without these, choosing "Take Photo" for the CV photo ends the app.
  assert.ok(value('NSCameraUsageDescription'));
  assert.ok(value('NSPhotoLibraryUsageDescription'));
  assert.equal(value('ITSAppUsesNonExemptEncryption'), 'false');
  // iPhone: portrait. iPad: every orientation, which iPadOS requires for Split View
  // and Slide Over unless the app asks for the full screen (it does not).
  assert.deepEqual(value('UISupportedInterfaceOrientations').match(/UIInterfaceOrientation\w+/g), ['UIInterfaceOrientationPortrait']);
  assert.deepEqual(value('UISupportedInterfaceOrientations~ipad').match(/UIInterfaceOrientation\w+/g).sort(), [
    'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown',
  ]);
  assert.doesNotMatch(plist, /UIRequiresFullScreen/);
  // One window: the web view is not built for two copies of the app side by side.
  assert.equal(value('UIApplicationSupportsMultipleScenes'), 'false');
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  // 1 is iPhone, 2 is iPad. Once a version with iPad is released, iPad cannot be dropped again.
  assert.deepEqual([...new Set(project.match(/TARGETED_DEVICE_FAMILY = [^;]+;/g))], ['TARGETED_DEVICE_FAMILY = "1,2";']);
  assert.deepEqual([...new Set(project.match(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g))], ['PRODUCT_BUNDLE_IDENTIFIER = se.cvfixaren.app;']);
  assert.match(read('capacitor.config.ts'), /appId: "se\.cvfixaren\.app"/);
  // The privacy manifest is part of the app bundle, not just a file in the folder.
  assert.match(project, /PrivacyInfo\.xcprivacy in Resources/);
  assert.match(read('ios/App/App/PrivacyInfo.xcprivacy'), /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  // No entitlements: this version asks for no capability the signing profile could lack (Codemagic exit 65).
  assert.doesNotMatch(project, /CODE_SIGN_ENTITLEMENTS/);
  // The page shown when the site cannot be reached ships inside the app.
  assert.match(read('capacitor.config.ts'), /errorPath: "offline\.html"/);
  assert.match(read('app-shell/offline.html'), /Försök igen/);
  assert.match(read('codemagic.yaml'), /bundle_identifier: se\.cvfixaren\.app/);
});

test('a saved PDF gets a file name the phone accepts', () => {
  const { safePdfName } = loadLib()('app-shell');
  assert.equal(safePdfName('Anna Svensson CV'), 'Anna Svensson CV.pdf');
  assert.equal(safePdfName('cv.pdf'), 'cv.pdf');
  assert.equal(safePdfName('a/b\\c:d*e?"f<g>h|i'), 'a b c d e f g h i.pdf');
  assert.equal(safePdfName(''), 'cv.pdf');
  assert.equal(safePdfName('///'), 'cv.pdf');
  assert.ok(safePdfName('x'.repeat(200)).length <= 84);
});

test('links and new windows in the app stay inside it', () => {
  const shell = read('lib/app-shell.ts');
  assert.match(shell, /if \(isApp\(\)\) \{\s*try \{\s*const \{ Browser \} = await import\("@capacitor\/browser"\)\s*await Browser\.open\(\{ url \}\)\s*return/);
  // Nothing native is imported by a web visitor until it is used.
  assert.doesNotMatch(shell, /^import .*@capacitor/m);
  assert.doesNotMatch(read('lib/app-purchases.ts'), /^import (?!type).*@revenuecat/m);
  const appShell = read('components/app/app-shell.tsx');
  assert.match(appShell, /if \(!isOwnHost\(url\.hostname\)\) \{\s*event\.preventDefault\(\)\s*void openExternal\(url\.href\)/);
  assert.match(appShell, /window\.open = /);
});

test("the paywall's period text follows the product App Store Connect sells", () => {
  // lib/app-purchases.ts reads its RevenueCat key from process.env, as Next.js inlines it.
  const { periodText } = loadLib({ process: { env: {} } })('app-purchases');
  assert.equal(periodText('P1W'), 'per vecka');
  assert.equal(periodText('P1M'), 'per månad');
  assert.equal(periodText('P1Y'), 'per år');
  assert.equal(periodText('P3M'), 'per 3 månader');
  assert.equal(periodText(null), '');
  assert.equal(periodText('weird'), '');
});

test('the paywall offers the weekly package first, as the website sells by the week', () => {
  const purchases = read('lib/app-purchases.ts');
  assert.match(purchases, /const pkg = current\?\.weekly \?\?/);
});

test('the CV editor fills the screen in the app, with no tab bar', () => {
  const tabBar = read('components/app/app-tab-bar.tsx');
  assert.match(tabBar, /FULLSCREEN_PATHS = \["\/profil\/skapa-cv"\]/);
  assert.match(tabBar, /if \(hidesTabBar\(pathname\)\) return null/);
  assert.match(tabBar, /path === "\/print"/, 'the print page is never drawn on');
  assert.match(read('app/profil/skapa-cv/CVMallClient.tsx'), /<div data-app-fullscreen className="[^"]*app:h-\[calc\(100vh_-_var\(--app-top\)\)\]/);
  assert.match(read('app/globals.css'), /html\[data-app\] body:has\(\[data-app-fullscreen\]\) \{\s*padding-bottom: 0;/);
  // The full-screen preview starts below the status bar.
  assert.match(read('components/resume-editor.tsx'), /fixed inset-0 z-\[90\][^"]*app:pt-\[var\(--app-top\)\]/);
});

test('the account can be deleted from the account page, Stripe billing first and the account last', () => {
  const route = read('app/api/delete-account/route.ts');
  assert.match(route, /const userId = await getRequestUserId\(request\)/, "the account is the caller's own");
  assert.match(route, /body\?\.confirm !== true/, 'a stray call deletes nothing');
  const cancel = route.indexOf('stripe.subscriptions.cancel(');
  const rows = route.indexOf('admin.from(table).delete()');
  const account = route.indexOf('admin.auth.admin.deleteUser(');
  assert.ok(cancel > 0 && rows > cancel && account > rows, 'cancel billing, then rows, then the account');
  for (const table of ['"cvs"', '"email_reminders"', '"job_alerts"', '"premium"']) assert.ok(route.includes(table), table);
  assert.doesNotMatch(route, /customers\.del\(/, 'Stripe customers are kept for bookkeeping');

  const page = read('app/profil/konto/page.tsx');
  assert.match(page, /<DeleteAccountSection /);
  assert.match(page, /MANAGE_SUBSCRIPTIONS_URL/, 'an Apple member manages the subscription in the App Store');
  // No link to the website's payments from inside the app.
  assert.match(page, /webMember && \(\s*inApp \? \(/);
  const section = read('components/delete-account-section.tsx');
  assert.match(section, /fetch\("\/api\/delete-account"/);
  assert.match(section, /JSON\.stringify\(\{ confirm: true \}\)/);
});

test('in the app the CV goes to the AI provider only after the user has agreed', () => {
  const dialog = read('components/cv-optimize-dialog.tsx');
  assert.match(dialog, /if \(isApp\(\) && !hasAiConsent\(\)\) \{\s*setAskConsent\(true\)\s*return/);
  assert.match(dialog, /onClick=\{requestAnalysis\}/);
  assert.doesNotMatch(dialog, /onClick=\{analyse\}/);
  assert.match(read('components/app/ai-consent.tsx'), /Anthropic/);
});

test('pages fit every iPhone and iPad: no extra height, popups scroll, nothing only on hover', () => {
  const css = read('app/globals.css');
  // A page is never a full screen plus the status bar and tab bar (the editor could be dragged up).
  assert.match(css, /html\[data-app\] body \.min-h-screen \{\s*min-height: calc\(100vh - var\(--app-top\) - var\(--app-tabbar\)\);/);
  // Dialogs stay between the status bar and the home indicator, and scroll on iOS before 15.4 (no dvh).
  assert.match(read('components/ui/dialog.tsx'), /"dialog-frame fixed [^"]*max-h-\[90dvh\][^"]*overflow-y-auto/);
  assert.match(css, /\.dialog-frame \{\s*max-height: 90vh;/);
  assert.match(css, /html\[data-app\] \.dialog-frame \{\s*top: calc\(50% \+ \(var\(--app-top\) - var\(--app-bottom\)\) \/ 2\);\s*max-height: calc\(100vh - var\(--app-top\) - var\(--app-bottom\) - 2rem\);/);
  // overflow-hidden on a dialog cut off its last lines on a 320 x 568 screen.
  for (const file of ['components/login-popup.tsx', 'components/signup-popup.tsx']) {
    assert.doesNotMatch(read(file).match(/<DialogContent className="([^"]*)"/)[1], /overflow-hidden/, file);
  }
  // iOS zooms in on a focused field under 16px.
  const smallFields = css.match(/html\[data-app\] :is\(input, textarea, select\):is\(([^)]*)\) \{\s*font-size: 16px;/);
  assert.ok(smallFields, 'the 16px rule for fields in the app');
  for (const cls of ['.text-sm', '.md\\:text-sm']) assert.ok(smallFields[1].includes(cls), cls);
  // A touch screen has no hover: hide a control until hover only where hover exists.
  for (const file of ['app/profil/page.tsx', 'components/resume-editor.tsx', 'components/cv-optimize-dialog.tsx']) {
    assert.doesNotMatch(read(file), /(?<!\]:)(?:sm:|md:|lg:|\s)opacity-0 [^"]*group-hover:opacity-100(?![^"]*pointer-events-none)/, file);
  }
  // The iPad's home indicator: the editor's preview controls leave room for it.
  assert.match(read('components/resume-editor.tsx'), /app:pb-\[calc\(0\.75rem_\+_var\(--app-bottom\)\)\]/);
});

test("Apple's review account signs in with its password, never an email it cannot receive", () => {
  const { isReviewAccount, REVIEW_ACCOUNT_EMAIL } = loadLib()('review-account');
  assert.equal(isReviewAccount(REVIEW_ACCOUNT_EMAIL), true);
  assert.equal(isReviewAccount(`  ${REVIEW_ACCOUNT_EMAIL.toUpperCase()} `), true, 'as typed on a phone');
  assert.equal(isReviewAccount('someone@example.com'), false);
  assert.equal(isReviewAccount(''), false);
  assert.equal(isReviewAccount(undefined), false);

  // Both popups test the address before anything sends an email.
  const login = read('components/login-popup.tsx');
  assert.ok(login.indexOf('if (isReviewAccount(email))') > 0);
  assert.ok(login.indexOf('if (isReviewAccount(email))') < login.indexOf('await sendLoginEmail()'), 'login: before the code is sent');
  assert.match(login, /if \(isReviewAccount\(email\)\) \{\s*setError\(""\)\s*setStep\("password"\)\s*return/);
  const signup = read('components/signup-popup.tsx');
  assert.ok(signup.indexOf('if (isReviewAccount(email))') > 0);
  assert.ok(signup.indexOf('if (isReviewAccount(email))') < signup.indexOf('supabase.auth.signUp('), 'signup: before signUp, whose fallback sends a code');
  assert.match(signup, /passwordStep \? \(\s*<PasswordStep/);

  // The script that makes the account reads the same address, and keeps the password out of the repository.
  const script = read('scripts/create-review-account.cjs');
  assert.match(script, /lib\/review-account\.ts/);
  assert.match(script, /os\.homedir\(\)/);
  assert.match(script, /marketing_opt_out: true/);
  assert.doesNotMatch(script, /console\.log\([^)]*password\)/, 'the password is never printed');

  // The reminder emails are marketing: the privacy manifest says so for the email address.
  const manifest = read('ios/App/App/PrivacyInfo.xcprivacy');
  const email = manifest.match(/NSPrivacyCollectedDataTypeEmailAddress<\/string>[\s\S]*?<\/array>/)[0];
  assert.match(email, /NSPrivacyCollectedDataTypePurposeDeveloperAdvertising/);
});
