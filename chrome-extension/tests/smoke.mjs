import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import extract from 'extract-zip';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const output = path.join(root, 'build/chrome-extension');
const shots = path.join(output, 'screenshots');
await mkdir(shots, { recursive: true });
const fixture = `<!doctype html><html lang="sv"><head><title>Kundservice</title></head><body>
<nav>NAV_SECRET</nav><main><h1>Kundservicemedarbetare</h1><h2>Om tjänsten</h2><p>Hjälp våra kunder med deras beställningar.</p>
<h2>Krav</h2><ul><li>Minst två års erfarenhet av kundservice.</li><li>Goda kunskaper i svenska och engelska.</li><li>B-körkort.</li></ul>
<h2>Meriterande</h2><p>Erfarenhet av Excel.</p><p>Erfarenhet av bokföring.</p>
<p hidden>HIDDEN_SECRET</p><div style="display:none"><p>NESTED_SECRET</p></div><div style="visibility:hidden">VISIBILITY_SECRET</div>
<div style="opacity:0">OPACITY_SECRET</div><div aria-hidden="true">ARIA_SECRET</div>
<form>FORM_SECRET<input value="INPUT_SECRET"><textarea>TEXTAREA_SECRET</textarea></form>
<div contenteditable="true">EDITABLE_SECRET</div><input value="OUTSIDE_INPUT_SECRET"><select><option>SELECT_SECRET</option></select>
<script type="application/ld+json">{"secret":"JSON_SECRET"}</script><h2>Vi erbjuder</h2><p>Heltid i Eskilstuna.</p></main><footer>FOOTER_SECRET</footer></body></html>`;
const profile = '3 års erfarenhet av kundservice. Flytande svenska och god engelska. B-körkort. Excel.';
const ad = 'Kundservicemedarbetare\nKrav\nMinst två års erfarenhet av kundservice.\nGoda kunskaper i svenska och engelska.\nB-körkort.\nMeriterande\nErfarenhet av Excel.\nErfarenhet av bokföring.';
// Intercepted fixture: no network, localhost server or live job-board dependency.
const jobUrl = 'https://jobs.example.test/job';
const checks = [];
const errors = [];
const network = [];
let browser;
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };
const text = (page, selector) => page.$eval(selector, element => element.textContent);
const fill = (page, selector, value) => page.$eval(selector, (element, next) => {
  element.value = next; element.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const screenshot = async (page, filename, y = 0) => {
  // Chrome action popups do not support reliable beyond-viewport capture.
  // Capture the actual visible region, with a separate view for scrolled rows.
  await page.evaluate(async position => {
    scrollTo(0, position);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, y);
  await page.screenshot({ path: path.join(shots, filename) });
};
try {
  const manifest = JSON.parse(await readFile(path.join(root, 'chrome-extension/manifest.json'), 'utf8'));
  const extractedPackage = await mkdtemp(path.join(output, 'zip-test-'));
  await extract(path.join(output, `cvfixaren-jobbmatchning-${manifest.version}.zip`), { dir: extractedPackage });
  const packagedFiles = await readdir(extractedPackage, { recursive: true, withFileTypes: true });
  const runtimeFiles = packagedFiles.filter(entry => entry.isFile());
  check('ZIP contains exactly 11 runtime files', runtimeFiles.length === 11);
  for (const entry of runtimeFiles) {
    const file = path.join(entry.parentPath, entry.name);
    const relative = path.relative(extractedPackage, file);
    assert.deepEqual(await readFile(file), await readFile(path.join(root, 'chrome-extension', relative)));
  }
  check('ZIP contents exactly match the tested source', true);
  browser = await puppeteer.launch({
    headless: true, pipe: true, enableExtensions: true, defaultViewport: null,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : process.platform === 'win32' ? { channel: 'chrome' } : {}),
    userDataDir: await mkdtemp(path.join(os.tmpdir(), 'cvfixaren-extension-test-')),
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,900'],
  });
  const id = await browser.installExtension(extractedPackage);
  const browserSession = await browser.target().createCDPSession();
  check('packaged Manifest V3 extension installs', Boolean(id));
  // A local extension page supplies a context for inspecting persisted storage.
  // No test-only permissions, background script or production hooks are added.
  const control = await browser.newPage();
  await control.goto(`chrome-extension://${id}/privacy.html`);
  const job = await browser.newPage();
  await job.setRequestInterception(true);
  job.on('request', request => request.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture }));
  await job.goto(jobUrl);
  const openPopup = async () => {
    await job.bringToFront();
    const existing = new Set(browser.targets());
    // Unlike action.openPopup(), a toolbar action grants activeTab. Chrome's
    // testing protocol reproduces that real user gesture without extra rights.
    const { targetInfos } = await browserSession.send('Target.getTargets', { filter: [{ type: 'tab', exclude: false }] });
    const targetInfo = targetInfos.find(target => target.type === 'tab' && target.url === job.url());
    assert.ok(targetInfo, 'job tab target exists');
    await browserSession.send('Extensions.triggerAction', { id, targetId: targetInfo.targetId });
    const target = await browser.waitForTarget(t => !existing.has(t) && t.url() === `chrome-extension://${id}/popup.html`);
    const popup = await target.asPage();
    popup.on('pageerror', error => errors.push(error.message));
    popup.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
    await popup.waitForSelector('#accept, #workspace', { timeout: 10000 });
    await popup.waitForFunction(() => !document.getElementById('onboarding').hidden || !document.getElementById('workspace').hidden);
    await popup.evaluate(() => {
      globalThis.readCalls = 0;
      const original = chrome.scripting.executeScript.bind(chrome.scripting);
      chrome.scripting.executeScript = (...args) => { globalThis.readCalls++; return original(...args); };
    });
    return popup;
  };
  let popup = await openPopup();
  await popup.waitForFunction(() => innerWidth >= 420);
  check('popup has a usable 420px width', await popup.evaluate(() => innerWidth >= 420));
  check('disclosure appears before any profile inputs', await popup.$eval('#workspace', node => node.hidden));
  check('no injection before consent', await popup.evaluate(() => globalThis.readCalls === 0));
  check('storage empty before consent', await control.evaluate(async () => Object.keys(await chrome.storage.local.get(null)).length === 0));
  await screenshot(popup, '01-disclosure.png');
  await popup.click('#accept');
  await popup.waitForSelector('#qualifications:not(:disabled)', { visible: true });
  check('profile persistence defaults off', await popup.$eval('#remember', node => !node.checked));
  await fill(popup, '#qualifications', profile);
  await screenshot(popup, '02-qualifications.png');
  await popup.click('#use-profile');
  await popup.waitForSelector('#read-ad:not(:disabled)', { visible: true });
  check('profile not saved without opt-in', await control.evaluate(async () => !(await chrome.storage.local.get('profile')).profile));
  check('using profile does not read page', await popup.evaluate(() => globalThis.readCalls === 0));
  await popup.click('#read-ad');
  await popup.waitForFunction(() => !document.getElementById('read-ad').disabled);
  const extracted = await popup.$eval('#ad-text', node => node.value);
  check('real activeTab injection extracts job text', extracted.includes('Minst två års erfarenhet av kundservice.'));
  check('excludes forms, navigation, hidden and editable content', !extracted.includes('SECRET'));
  check('exactly one extraction after explicit click', await popup.evaluate(() => globalThis.readCalls === 1));
  const denied = await popup.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
      try { await chrome.storage.local.get('profile'); return false; } catch { return true; }
    } });
    return result.result;
  });
  check('injected page context cannot read stored profile', denied);
  check('source identifies the correct job', (await text(popup, '#ad-source')).includes('Kundservicemedarbetare'));
  await popup.click('#compare');
  await popup.waitForSelector('#results', { visible: true });
  check('requirements and merits found', await popup.$$eval('.requirement', nodes => nodes.length === 5));
  check('keyword matches never automatically confirm requirements', (await text(popup, '#summary-title')).includes('0 av 3'));
  await screenshot(popup, '03-comparison.png');
  await screenshot(popup, '04-requirements.png', 460);
  await popup.click('.answers button');
  check('manual confirmation updates summary', (await text(popup, '#summary-title')).includes('1 av 3'));
  await popup.select('.kind-select', 'merit');
  check('correcting requirement type recalculates summary', (await text(popup, '#summary-title')).includes('0 av 2'));
  await fill(popup, '#extra-requirement', 'Certifikat <img src=x onerror=alert(1)>');
  await popup.click('#add-requirement');
  check('untrusted text is rendered as text, never markup', await popup.$$eval('#requirements img, #requirements script', nodes => nodes.length === 0));
  await popup.click('#profile-tab');
  await popup.click('#remember');
  await popup.waitForSelector('#use-profile:not(:disabled)');
  await popup.click('#use-profile');
  await popup.waitForSelector('#read-ad:not(:disabled)', { visible: true });
  check('profile saves after explicit opt-in and submit', await control.evaluate(async value => (await chrome.storage.local.get('profile')).profile === value, profile));
  await popup.close();
  popup = await openPopup();
  check('saved profile survives reopening', await popup.$eval('#qualifications', node => node.value === '3 års erfarenhet av kundservice. Flytande svenska och god engelska. B-körkort. Excel.'));
  check('advertisement and results do not survive reopening', await popup.$eval('#ad-text', node => node.value === '') && await popup.$$eval('.requirement', nodes => nodes.length === 0));
  check('reopening does not trigger extraction', await popup.evaluate(() => globalThis.readCalls === 0));
  await popup.click('#profile-tab');
  await popup.evaluate(() => {
    const remove = chrome.storage.local.remove.bind(chrome.storage.local);
    chrome.storage.local.remove = async (...args) => {
      chrome.storage.local.remove = remove;
      throw new Error('Simulated storage failure');
    };
  });
  await popup.click('#remember');
  await popup.waitForSelector('#use-profile:not(:disabled)');
  check('failed deletion keeps the saved-state checkbox honest', await popup.$eval('#remember', node => node.checked) && (await text(popup, '#notice')).includes('kunde inte raderas'));
  await popup.click('#remember');
  await popup.waitForSelector('#use-profile:not(:disabled)');
  check('unchecking persistence immediately removes stored profile', await control.evaluate(async () => !(await chrome.storage.local.get('profile')).profile));
  await popup.click('#use-profile');
  await popup.waitForSelector('#read-ad:not(:disabled)', { visible: true });
  await popup.click('#ad-editor summary');
  await fill(popup, '#ad-text', ad);
  await popup.click('#compare');
  check('manual-paste fallback works without reading the page', await popup.$$eval('.requirement', nodes => nodes.length === 5) && await popup.evaluate(() => globalThis.readCalls === 0));
  await popup.click('#delete-data');
  await popup.waitForSelector('#accept:not(:disabled)', { visible: true });
  check('revoke clears all persistent data', await control.evaluate(async () => Object.keys(await chrome.storage.local.get(null)).length === 0));
  check('revoke clears in-memory rendered data', await popup.$eval('#qualifications', node => node.value === '') && await popup.$eval('#ad-text', node => node.value === '') && await popup.$$eval('.requirement', nodes => nodes.length === 0));
  await popup.close();
  // Restricted pages must show a useful error and must not reuse an old ad.
  await job.goto('chrome://version');
  popup = await openPopup();
  await popup.click('#accept');
  await popup.waitForSelector('#qualifications:not(:disabled)', { visible: true });
  await fill(popup, '#qualifications', profile);
  await popup.click('#use-profile');
  await popup.waitForSelector('#read-ad:not(:disabled)', { visible: true });
  await popup.click('#read-ad');
  await popup.waitForFunction(() => !document.getElementById('read-ad').disabled);
  check('restricted-page error offers manual fallback', (await text(popup, '#notice')).includes('Sidan kunde inte läsas') && await popup.$eval('#ad-editor', node => node.open));
  check('popup sends no HTTP requests', network.length === 0);
  check('no uncaught popup errors', errors.length === 0);
  await writeFile(path.join(output, 'smoke-report.json'), JSON.stringify({ browser: await browser.version(), checks, errors, network }, null, 2));
  console.log(`\n${checks.length} browser checks passed. Screenshots: ${shots}`);
} finally {
  if (browser) await browser.close();
}
