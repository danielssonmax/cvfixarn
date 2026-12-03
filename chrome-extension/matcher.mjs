// Intentionally conservative, local text matching. A keyword hit is never proof
// that a person meets a requirement. Only the user can confirm an entire row.
export const MAX_PROFILE = 6000;
export const MAX_AD = 24000;
export const MAX_REQUIREMENTS = 40;

export function normalize(text) {
  return String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();
}

const aliases = [
  ['svenska', 'swedish'], ['engelska', 'english'], ['tyska', 'german'],
  ['b-körkort', 'b körkort', 'körkort b', 'körkort: b', 'b-kort', 'körkort klass b', 'körkort behörighet b'],
  ['c-körkort', 'c körkort', 'körkort c', 'körkort: c', 'c-kort', 'körkort klass c'],
  ['ce-körkort', 'ce körkort', 'körkort ce', 'körkort: ce', 'ce-kort'],
  ['d-körkort', 'd körkort', 'körkort d', 'körkort: d', 'd-kort'], ['truckkort', 'truckkörkort'],
  ['excel', 'microsoft excel'], ['office', 'officepaketet', 'microsoft office'],
  ['kundservice', 'kundtjänst', 'customer service'],
  ['javascript', 'java script'], ['typescript', 'type script'],
  ['react', 'react.js', 'reactjs'], ['node.js', 'nodejs'],
  ['c++'], ['c#'], ['.net', 'dotnet'], ['python'], ['sql'], ['java'],
  ['bokföring', 'löpande bokföring'], ['redovisning'], ['försäljning', 'sales'],
  ['lagerarbete', 'lagerarbetare'], ['truckkörning'], ['projektledning'],
  ['gymnasieutbildning', 'gymnasieexamen'], ['högskoleutbildning', 'universitetsutbildning'],
].map(group => ({ label: group[0], variants: group.map(normalize) }));

const stop = new Set(normalize('du dig din dina ditt vi vår våra vårt och eller samt att som med inom från till för av på i en ett har ha vara är ska skall måste behöver krav krävs kräver kunskap kunskaper erfarenhet erfarenheter minst gärna god goda mycket relevant relevanta meriterande motsvarande eftergymnasial arbete arbeta rollen söker ser det den de detta tidigare flera års år tal skrift både flytande nivå exempelvis t ex the and or of in a an you your we have required requirements experience skills knowledge years year must with').split(' '));
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasPhrase = (text, phrase) => new RegExp(`(^|[^\\p{L}\\p{N}+#])${escape(phrase)}(?=$|[^\\p{L}\\p{N}+#])`, 'u').test(text);

export function termsIn(text) {
  let remaining = normalize(text);
  const terms = [];
  for (const group of aliases) {
    if (group.variants.some(term => hasPhrase(remaining, term))) {
      terms.push(group);
      for (const term of [...group.variants].sort((a, b) => b.length - a.length)) {
        remaining = remaining.replace(new RegExp(`(^|[^\\p{L}\\p{N}+#])${escape(term)}(?=$|[^\\p{L}\\p{N}+#])`, 'gu'), '$1 ');
      }
    }
  }
  for (const token of remaining.match(/[\p{L}][\p{L}\p{N}+#.-]*/gu) ?? []) {
    if (token.length >= 3 && !stop.has(token) && !terms.some(term => term.label === token)) {
      terms.push({ label: token, variants: [token] });
    }
  }
  return terms;
}

const negative = /\b(inte|ingen|inget|inga|saknar|utan|aldrig|not|no|without|lack)\b/;
const explicitRequired = /\b(krav|kravs|kraver|ska|skall|maste|behover|required|must|mandatory)\b/;
const merit = /\b(meriterande|merit|onskvart|onskvard|onskvarda|garna|plus|preferred|bonus|nice to have)\b/;
const qualification = /\b(erfarenhet|kunskap\w*|utbildning|examen|korkort|truckkort|certifikat\w*|certifier\w*|legitim\w*|behorighet\w*|svenska|engelska|flytande|kompetens\w*|experience|degree|license|fluent)\b/;

function headingKind(line) {
  const value = normalize(line).replace(/:$/, '');
  if (/^(krav|vara krav|skallkrav|obligatoriska krav|requirements|minimum qualifications|vi kraver)$/.test(value)) return 'required';
  if (/^(meriterande|meriter|det ar meriterande om du|onskvarda kvalifikationer|preferred qualifications|nice to have)$/.test(value)) return 'merit';
  if (/^(kvalifikationer|dina kvalifikationer|din profil|om dig|vem ar du\??|vi soker dig som|qualifications|your profile)$/.test(value)) return 'review';
  if (/^(om (oss|tjansten|rollen|foretaget|jobbet)|vi erbjuder|erbjudande|arbetsuppgifter|dina arbetsuppgifter|ansokan|kontakt|lon|anstallningsvillkor|ovrigt|ovrig information|arbetsgivare|var ligger arbetsplatsen|about us|benefits|responsibilities|how to apply)/.test(value) && value.length < 75) return 'skip';
  return null;
}

export function extractRequirements(ad) {
  const lines = String(ad).slice(0, MAX_AD).replace(/\r/g, '').split(/\n|(?<=[.!?;])\s+(?=[A-ZÅÄÖ])/);
  let section = null;
  let category = '';
  const found = [];
  const seen = new Set();
  for (const raw of lines) {
    const line = raw.replace(/^\s*[-•*▪‣]+\s*/, '').trim();
    if (!line) continue;
    if (/^(arbetslivserfarenhet|sprak|korkort|utbildning|kompetenser):?$/.test(normalize(line))) {
      category = line.replace(/:$/, ''); section = 'review'; continue;
    }
    const heading = headingKind(line);
    if (heading) {
      section = heading;
      if (!['required', 'merit'].includes(heading)) category = '';
      continue;
    }
    // Support compact lists such as "Krav: B-körkort".
    const colon = line.indexOf(':');
    const inlineHeading = colon > 0 ? headingKind(line.slice(0, colon)) : null;
    if (inlineHeading) section = inlineHeading;
    const value = inlineHeading ? line.slice(colon + 1).trim() : line;
    const text = category ? `${category}: ${value}` : value;
    const n = normalize(text);
    if (text.length < 3 || seen.has(n)) continue;
    const explicit = explicitRequired.test(n);
    const preferred = merit.test(n);
    const looksRelevant = qualification.test(n) || aliases.some(group => group.variants.some(term => hasPhrase(n, term)));
    const inSection = section && section !== 'skip';
    if (!inSection && !(looksRelevant && (section !== 'skip' || explicit || preferred))) continue;
    if (/\b(ansok|sista ansokningsdag|personuppgifter|rekryteringsforetag|rekryteringsprocess|kontaktperson|integritet|cookies)\b/.test(n)) continue;
    // "Inget krav" must not become a mandatory missing qualification.
    const waived = /\b(inget krav|inte (?:ett )?krav|kravs inte|behovs inte|(?:ingen|inget|inga) .{0,60}(?:kravs|krav|behovs)|no .{0,35}required|not required)\b/.test(n);
    // Mixed requirements stay undecided instead of downgrading a hard requirement.
    const kind = waived ? 'review' : preferred && explicit ? 'review' : preferred ? 'merit' : explicit ? 'required' : section === 'required' ? 'required' : section === 'merit' ? 'merit' : 'review';
    found.push({ text, kind });
    seen.add(n);
  }
  return { requirements: found.slice(0, MAX_REQUIREMENTS), truncated: found.length > MAX_REQUIREMENTS };
}

export function compareRequirement(text, profile) {
  const terms = termsIn(text);
  const sentences = String(profile).split(/[\n;!?]+|(?<=\S)\.(?=\s|$)/).map(normalize).filter(Boolean);
  const matches = terms.filter(term => sentences.some(sentence => !negative.test(sentence) && term.variants.some(variant => hasPhrase(sentence, variant))));
  const missing = terms.filter(term => !matches.includes(term));
  const n = normalize(text);
  const complex = /\b(\d+|ett|tva|tre|fyra|fem|sex|sju|atta|nio|tio|flera)\s*(?:-\s*\d+\s*)?ars?\b/.test(n)
    || /\b(examen|legitimation|certifikat|certifierad|behorighet|flytande|motsvarande|eller|or)\b/.test(n)
    || negative.test(n);
  return {
    suggested: matches.length > 0,
    matches: matches.map(term => term.label),
    missing: missing.map(term => term.label),
    // Even an exact match only gives a suggestion; never an automatic "qualified".
    note: complex ? 'Kontrollera hela kravet, särskilt nivå, antal år, behörighet eller alternativ.'
      : matches.length ? 'Liknande ord finns i din profil. Bekräfta att hela kravet stämmer.'
        : 'Ingen tydlig textmatchning. Du kan ändå ha kvalifikationen.',
  };
}

export function analyze(ad, profile) {
  const extracted = extractRequirements(ad);
  return {
    truncated: extracted.truncated,
    requirements: extracted.requirements.map((row, id) => ({ ...row, id, ...compareRequirement(row.text, String(profile).slice(0, MAX_PROFILE)), answer: 'unknown' })),
  };
}

export function summarize(rows) {
  const required = rows.filter(row => row.kind === 'required');
  return {
    total: rows.length,
    suggested: rows.filter(row => row.suggested).length,
    required: required.length,
    confirmed: required.filter(row => row.answer === 'yes').length,
    missing: required.filter(row => row.answer === 'no').length,
    unknown: required.filter(row => !['yes', 'no'].includes(row.answer)).length,
    review: rows.filter(row => row.kind === 'review').length,
  };
}
