import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyze, compareRequirement, extractRequirements, summarize, MAX_REQUIREMENTS } from '../matcher.mjs';

test('separates mandatory, preferred and unclear requirements from job benefits', () => {
  const ad = 'Krav\nB-körkort\nGoda kunskaper i svenska.\nMeriterande\nErfarenhet av Excel.\nDin profil\nDu är nyfiken och lösningsorienterad.\nVi erbjuder\nUtbildning inom försäljning.';
  const rows = analyze(ad, 'Jag har B-körkort och talar svenska.').requirements;
  assert.deepEqual(rows.map(r => r.kind), ['required', 'required', 'merit', 'review']);
  assert.equal(rows[0].suggested, true);
  assert.ok(rows.every(row => row.answer === 'unknown'));
});
test('does not count a negated qualification as a match', () => {
  assert.equal(compareRequirement('B-körkort krävs', 'Jag har inte B-körkort.').suggested, false);
  assert.equal(compareRequirement('Erfarenhet av Excel', 'Saknar erfarenhet av Excel.').suggested, false);
});
test('matches synonyms but not similar technical skills or wrong licence classes', () => {
  assert.equal(compareRequirement('Erfarenhet av kundservice', 'Arbetat i kundtjänst.').suggested, true);
  assert.equal(compareRequirement('Java krävs', 'JavaScript').suggested, false);
  assert.equal(compareRequirement('C-körkort', 'CE-körkort och B-körkort').suggested, false);
  assert.equal(compareRequirement('C++', 'C#').suggested, false);
  assert.equal(compareRequirement('Goda kunskaper i svenska', 'Swedish').suggested, true);
  assert.equal(compareRequirement('.NET', 'Jag arbetar med .NET och Node.js.').suggested, true);
  assert.equal(compareRequirement('Node.js', 'Jag arbetar med .NET och Node.js.').suggested, true);
});
test('experience duration, proficiency and alternatives remain unconfirmed', () => {
  for (const text of ['Minst fem års erfarenhet av Excel', 'Flytande engelska', 'Examen eller motsvarande erfarenhet']) {
    const row = analyze(`Krav\n${text}`, 'Ett års erfarenhet av Excel. Nybörjare i engelska.').requirements[0];
    assert.equal(row.answer, 'unknown');
    assert.match(row.note, /Kontrollera hela kravet/);
  }
});
test('handles inline headings and explicit requirements outside headings', () => {
  assert.equal(extractRequirements('Krav: B-körkort').requirements[0].kind, 'required');
  assert.equal(extractRequirements('Du måste ha erfarenhet av Excel.').requirements[0].kind, 'required');
  assert.equal(extractRequirements('Erfarenhet av Excel är meriterande.').requirements[0].kind, 'merit');
});
test('no requirement and mixed statements are not labelled mandatory or merit', () => {
  assert.equal(extractRequirements('Krav\nErfarenhet av Excel är inget krav.').requirements[0].kind, 'review');
  assert.equal(extractRequirements('Svenska är ett krav och engelska är meriterande.').requirements[0].kind, 'review');
  assert.equal(extractRequirements('Meriterande\nBiltestkoordinator - ingen arbetslivserfarenhet krävs').requirements[0].kind, 'review');
});
test('recognizes Platsbanken qualification subheadings and one-letter licences', () => {
  const result = extractRequirements('Kvalifikationer\nArbetslivserfarenhet\nMeriterande\nKundtjänstmedarbetare - erfarenhet efterfrågas\nSpråk\nKrav\nSvenska\nKörkort\nKrav\nB\nÖvrig information\nArbetsgivare\nEtt företag');
  assert.deepEqual(result.requirements.map(row => row.kind), ['merit', 'required', 'required']);
  assert.equal(result.requirements[2].text, 'Körkort: B');
});
test('deduplicates, bounds results and signals truncation', () => {
  assert.equal(extractRequirements('Krav\nB-körkort\nB-körkort').requirements.length, 1);
  const result = extractRequirements(`Krav\n${Array.from({ length: 50 }, (_, i) => `Erfarenhet av system ${i}`).join('\n')}`);
  assert.equal(result.requirements.length, MAX_REQUIREMENTS);
  assert.equal(result.truncated, true);
});
test('empty or irrelevant ads never produce a positive eligibility result', () => {
  assert.equal(analyze('', 'Excel').requirements.length, 0);
  assert.equal(analyze('Om oss\nVälkommen till vårt företag.\nVi erbjuder\nUtbildning i Excel.', 'Excel').requirements.length, 0);
  assert.deepEqual(summarize([]), { total: 0, suggested: 0, required: 0, confirmed: 0, missing: 0, unknown: 0, review: 0 });
});
test('only manual answers count toward fulfilled requirements', () => {
  const rows = analyze('Krav\nB-körkort\nExcel', 'B-körkort, Excel').requirements;
  assert.equal(summarize(rows).confirmed, 0);
  rows[0].answer = 'yes'; rows[1].answer = 'no';
  assert.equal(summarize(rows).confirmed, 1);
  assert.equal(summarize(rows).missing, 1);
});
test('manifest limits access and blocks remote resources', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage']);
  for (const key of ['host_permissions', 'optional_host_permissions', 'content_scripts', 'background', 'externally_connectable', 'web_accessible_resources']) assert.equal(manifest[key], undefined);
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
  assert.equal(manifest.incognito, 'not_allowed');
});
