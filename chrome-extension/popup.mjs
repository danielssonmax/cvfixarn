import { analyze, compareRequirement, summarize, MAX_AD, MAX_PROFILE } from './matcher.mjs';
import { readListing } from './reader.mjs';

const $ = id => document.getElementById(id);
const CONSENT_VERSION = 1;
let accepted = false;
let profile = '';
let rows = [];
let jobTitle = '';
let busy = false;
let nextId = 0;

function notice(message = '') {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}

function panel(name) {
  for (const id of ['profile-panel', 'job-panel', 'results']) $(id).hidden = id !== name;
  $('profile-tab').toggleAttribute('aria-current', name === 'profile-panel');
  $('job-tab').toggleAttribute('aria-current', name !== 'profile-panel');
  document.querySelectorAll('[aria-current]').forEach(button => button.setAttribute('aria-current', 'step'));
}

async function run(action) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll('button,textarea,input,select')];
  controls.forEach(control => { control.disabled = true; });
  try { await action(); }
  catch { notice('Det gick inte att slutföra. Försök igen. Inga uppgifter har skickats.'); }
  finally { busy = false; controls.forEach(control => { control.disabled = false; }); }
}

function showWorkspace() {
  accepted = true;
  $('onboarding').hidden = true;
  $('workspace').hidden = false;
  panel(profile ? 'job-panel' : 'profile-panel');
}

function updateSaveState() {
  $('save-state').textContent = $('remember').checked
    ? 'Sparas lokalt när du klickar på ”Använd mina kvalifikationer”.'
    : 'Utan sparande försvinner texten när du stänger tillägget.';
}

$('accept').addEventListener('click', () => run(async () => {
  await chrome.storage.local.set({ consent: { version: CONSENT_VERSION, acceptedAt: new Date().toISOString() } });
  showWorkspace();
  notice();
  // run() restores the form controls after the action finishes.
  setTimeout(() => $('qualifications').focus(), 0);
}));
$('decline').addEventListener('click', () => window.close());
$('profile-tab').addEventListener('click', () => { notice(); panel('profile-panel'); });
$('job-tab').addEventListener('click', () => {
  if (!profile || $('qualifications').value.trim() !== profile) {
    panel('profile-panel'); notice('Klicka på ”Använd mina kvalifikationer” först.'); return;
  }
  notice(); panel(rows.length ? 'results' : 'job-panel');
});
$('qualifications').addEventListener('input', () => { rows = []; });
$('remember').addEventListener('change', () => run(async () => {
  if (!$('remember').checked) {
    try { await chrome.storage.local.remove('profile'); }
    catch {
      $('remember').checked = true;
      updateSaveState();
      notice('Den sparade profilen kunde inte raderas. Försök avmarkera sparandet igen.');
      return;
    }
  }
  updateSaveState();
}));
$('profile-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    if (!accepted) return;
    const value = $('qualifications').value.trim();
    if (value.length < 10) { notice('Skriv lite mer om dina kvalifikationer, minst 10 tecken.'); return; }
    if (value.length > MAX_PROFILE) { notice('Korta kvalifikationerna till högst 6 000 tecken.'); return; }
    if ($('remember').checked) await chrome.storage.local.set({ profile: value });
    else await chrome.storage.local.remove('profile');
    profile = value;
    rows = [];
    notice(); panel('job-panel');
  });
});

$('read-ad').addEventListener('click', () => run(async () => {
  if (!accepted || !profile) return;
  notice();
  // Clear the old ad even if the next read fails. Never analyze a stale ad.
  $('ad-text').value = '';
  $('ad-source').hidden = true;
  rows = [];
  jobTitle = '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) throw new Error('unsupported');
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: readListing });
    const ad = results[0]?.result;
    if (!ad?.text || ad.error) throw new Error('empty');
    $('ad-text').value = ad.text.slice(0, MAX_AD);
    jobTitle = ad.title;
    $('ad-source').textContent = `${ad.title} · ${ad.site}`;
    $('ad-source').hidden = false;
    $('ad-editor').open = true;
    notice(ad.truncated ? 'Annonsen är lång och texten har kortats. Kontrollera att alla krav är med innan du jämför.'
      : ad.broad ? 'Texten kan innehålla fler delar av sidan. Behåll bara annonsen du vill jämföra.'
        : 'Annonsen är hämtad. Kontrollera texten och klicka sedan på ”Jämför med mina kvalifikationer”.');
  } catch {
    $('ad-editor').open = true;
    notice('Sidan kunde inte läsas. Öppna en vanlig webbsida med en jobbannons, eller klistra in annonstexten nedan.');
  }
}));

$('ad-text').addEventListener('input', () => {
  rows = [];
  jobTitle = '';
  $('ad-source').hidden = true;
});
$('compare').addEventListener('click', () => {
  if (!accepted || !profile || busy) return;
  const ad = $('ad-text').value.trim();
  if (ad.length < 60) { notice('Läs in eller klistra in annonsen först, minst 60 tecken.'); $('ad-editor').open = true; return; }
  if (ad.length > MAX_AD) { notice('Korta annonsen till högst 24 000 tecken och behåll alla krav.'); return; }
  const analysis = analyze(ad, profile);
  rows = analysis.requirements;
  nextId = rows.length;
  notice(analysis.truncated ? 'De första 40 möjliga kraven visas. Kontrollera originalannonsen och lägg till det som saknas.' : '');
  $('result-job').textContent = jobTitle || 'Din inskrivna annonstext';
  renderRows(); panel('results'); $('result-title').focus();
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderSummary() {
  const counts = summarize(rows);
  let title = 'Kontrollera kraven i annonsen';
  let detail = `${counts.suggested} av ${counts.total} punkter har ordträffar i din profil. `;
  if (!counts.total) {
    title = 'Inga tydliga krav kunde hittas';
    detail = 'Det betyder inte att jobbet saknar krav. Kontrollera annonstexten eller lägg till kraven själv nedan.';
  } else if (counts.missing) {
    title = `${counts.missing} krav som du inte uppfyller`;
    detail += 'Enligt dina egna svar. Läs originalannonsen och kontrollera om arbetsgivaren godtar alternativ.';
  } else if (counts.required && !counts.unknown) {
    title = 'Du har bekräftat de identifierade kraven';
    detail += counts.review ? `${counts.review} punkter har oklar kravtyp. Kontrollera dem också.` : 'Kontrollera att inget krav saknas innan du söker.';
  } else if (counts.required) {
    title = `${counts.confirmed} av ${counts.required} krav bekräftade`;
    detail += `${counts.unknown} krav återstår att bekräfta. Välj ditt svar under varje punkt.`;
  } else {
    detail += 'Inga säkra obligatoriska krav identifierades. Kontrollera kravtypen på varje rad.';
  }
  $('summary-title').textContent = title;
  $('summary-text').textContent = detail;
}

function renderRows() {
  $('requirements').replaceChildren();
  for (const row of rows) {
    const card = element('article', 'requirement');
    const top = element('div', 'row-top');
    const kind = element('select', 'kind-select');
    kind.setAttribute('aria-label', `Kravtyp för punkt ${row.id + 1}`);
    for (const [value, label] of [['required', 'Krav'], ['merit', 'Meriterande'], ['review', 'Oklar kravtyp']]) {
      const option = element('option', '', label); option.value = value; kind.append(option);
    }
    kind.value = row.kind;
    kind.addEventListener('change', () => { row.kind = kind.value; renderSummary(); });
    top.append(kind, element('span', `match-label${row.suggested ? '' : ' unknown'}`, row.suggested ? 'Ordträff i din profil' : 'Behöver kontrolleras'));
    const quote = element('blockquote', '', row.text);
    quote.id = `requirement-${row.id}`;
    card.append(top, quote);
    if (row.matches.length) card.append(element('p', 'evidence', `Gemensamma ord: ${row.matches.join(', ')}`));
    card.append(element('p', 'small', row.note));
    const answers = element('div', 'answers');
    answers.setAttribute('role', 'group');
    answers.setAttribute('aria-labelledby', quote.id);
    for (const [value, label] of [['yes', 'Jag uppfyller'], ['no', 'Jag saknar'], ['unknown', 'Osäker']]) {
      const button = element('button', '', label); button.type = 'button';
      button.setAttribute('aria-pressed', String(row.answer === value));
      button.addEventListener('click', () => {
        row.answer = value;
        answers.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        renderSummary();
      });
      answers.append(button);
    }
    const remove = element('button', 'text-button remove-row', 'Ta bort punkten'); remove.type = 'button';
    remove.setAttribute('aria-label', `Ta bort punkt ${row.id + 1}`);
    remove.addEventListener('click', () => { rows = rows.filter(item => item.id !== row.id); renderRows(); });
    card.append(answers, remove);
    $('requirements').append(card);
  }
  renderSummary();
}

$('edit-ad').addEventListener('click', () => { notice(); panel('job-panel'); $('ad-editor').open = true; });
$('add-requirement').addEventListener('click', () => {
  const text = $('extra-requirement').value.trim();
  if (text.length < 3) { notice('Skriv kravet du vill lägga till.'); return; }
  rows.push({ text, kind: 'review', id: nextId++, ...compareRequirement(text, profile), answer: 'unknown' });
  $('extra-requirement').value = ''; notice(); renderRows();
});
$('delete-data').addEventListener('click', () => run(async () => {
  await chrome.storage.local.clear();
  accepted = false; profile = ''; rows = []; jobTitle = '';
  $('profile-form').reset(); $('ad-text').value = ''; $('extra-requirement').value = '';
  $('requirements').replaceChildren(); $('ad-source').textContent = ''; $('result-job').textContent = '';
  $('summary-title').textContent = ''; $('summary-text').textContent = '';
  $('ad-source').hidden = true; $('ad-editor').open = false;
  $('workspace').hidden = true; $('onboarding').hidden = false;
  updateSaveState(); notice('Alla sparade uppgifter är raderade och ditt godkännande är återkallat.');
}));

async function init() {
  try {
    // Prevent the injected reader from accessing any stored qualification data.
    await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    const stored = await chrome.storage.local.get(['consent', 'profile']);
    if (stored.consent?.version === CONSENT_VERSION) {
      profile = typeof stored.profile === 'string' ? stored.profile.slice(0, MAX_PROFILE) : '';
      $('qualifications').value = profile;
      $('remember').checked = Boolean(profile);
      updateSaveState(); showWorkspace();
    } else {
      // A changed disclosure requires a fresh opt-in, before using old data.
      await chrome.storage.local.clear();
      $('onboarding').hidden = false;
    }
  } catch {
    $('onboarding').hidden = false;
    $('accept').disabled = true;
    notice('Tilläggets lagring är inte tillgänglig. Stäng och öppna tillägget igen.');
  }
}
init();
