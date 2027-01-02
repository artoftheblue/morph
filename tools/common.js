const fs = require('fs');
const path = require('path');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const [, , frequency, cefr] = process.argv;
const root = path.join(__dirname, '..');
const WORDS = 30000, STARTERS = 20000, HEARD = 25;
const KINDS = ['pronoun', 'preposition', 'determiner', 'conjunction', 'number', 'interjection', 'particle', 'contraction', 'article'];
const KNOWN = fs.readFileSync(path.join(__dirname, 'function-words.txt'), 'utf8').trimEnd().split('\n').map((l) => l.split('|'));
const SCRAPS = /^(don|wo|ca|st|nd)$/;
const CRUDE = /vulgar|offensive|slur|derogatory/;
const RUDE = /^(shit|fuck|cunt|bitch|whore|slut|wank|bollock|arse|arsehole|ass|asshole|dick|cock|puss|pussie|pussy|tit|titt|boob|cum|piss|damn|goddamn|bastard|crap|porn|porno|penis|vagina|dildo|anus|anal|semen|orgasm|rape|rapist|sex|sexist|sexual|sexually|horny|nude|prostitute|hooker|blowjob|homo|heroin|cocaine|retard)(s|es|ed|ing|er|ers|y|face|head|ography|ographic)?$|fuck|shit|nigger|faggot|masturbat|erotic|pervert|molest|p(a?)edophil|incest(?!ig)|striptease|brothel|genital(?!e)|testic|scrotum|vulva|clitor|ejaculat|erection|foreskin|condoms?$|hentai|^org(y|ies)$|nympho|sperm|skank|strumpet|harlot/;

Morph.load(fs.readFileSync(path.join(root, 'words.txt'), 'utf8'));
Morph.index(Infinity);
const info = new Map();
for (const f of fs.readdirSync(path.join(root, 'info'))) if (/^\d/.test(f)) for (const [w, e] of Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'info', f), 'utf8')))) info.set(w, e);

const DULL = new Set('^socio ^vacu ^initi ^toler ^toxico ^ordin ^termin ^patho ^nomin ^regul ^litera ^oper ^satis ^contra -a -ie -s -t -ium ac- as- op- ap- an-'.split(' '));
const stray = (w) => {
  const e = info.get(w), name = w[0].toUpperCase() + w.slice(1), named = info.get(name);
  return !(e && e.s) && !!(named && named.d && named.d[0][0] === 'name' && Morph.wordsFor(name).some((p) => p.t === name));
};
const crude = (w) => {
  if (w.includes(' ') && w.split(' ').some(crude)) return true;
  if (RUDE.test(w)) return true;
  const e = info.get(w), first = e && e.d && e.d[0] && e.d[0][1][0];
  return !!(first && first[2] && CRUDE.test(first[2]));
};
const words = [], derived = [], pieces = new Map(), seen = new Set();
for (const l of fs.readFileSync(frequency, 'utf8').split('\n')) {
  let w = l.slice(0, l.lastIndexOf(' '));
  if (words.length >= WORDS && +l.slice(w.length) < HEARD) break;
  if (w === 'i') w = 'I';
  if (!/^[a-z][a-z'-]*[a-z]$|^[aI]$/.test(w) || SCRAPS.test(w) || seen.has(w)) continue;
  seen.add(w);
  const p = Morph.wordsFor(w).find((q) => q.t === w);
  if (!p) continue;
  const base = p.form ? p.base : w;
  if (p.pos !== 'x' && !crude(w) && !crude(base) && stray(base)) continue;
  if (!p.form && w.length < 3 && p.pos !== 'x' && !/^(go|do|be|ox|ax|ad|is|am)$/.test(w)) continue;
  if (words.length < WORDS) { words.push(w); pieces.set(w, p); } else if (!p.form && p.parts.length > 1 && !p.parts.some(Morph.isForm)) derived.push(w);
}

const kinds = new Map(KINDS.map((k) => [k, []]));
const known = new Map(KNOWN.flatMap(([k, l]) => l.split(' ').map((w) => [w, k])));
for (const w of words) {
  const p = pieces.get(w);
  if (p.pos !== 'x' && !Morph.senses(p).some((q) => q.t === w && q.pos === 'x')) continue;
  const e = info.get(w);
  const kind = known.get(w) || (/'/.test(w) ? 'contraction' : e && e.d && (e.d.map((d) => d[0]).find((k) => KINDS.includes(k))));
  if (kinds.has(kind)) kinds.get(kind).push(w);
}

const counts = new Map();
words.slice(0, STARTERS).forEach((w) => {
  const p = pieces.get(w);
  if (p.form || p.parts.length < 2) return;
  for (const x of new Set(p.parts)) counts.set(x, (counts.get(x) || 0) + 1);
});
const meanings = fs.readFileSync(path.join(__dirname, 'meanings.txt'), 'utf8').trimEnd().split('\n').map((l) => l.split('|'));
const meant = new Map(meanings);
const ranked = [...counts].sort((a, b) => b[1] - a[1]);
const top = (test, n) => ranked.filter(([x]) => test(x) && !DULL.has(x)).slice(0, n).map(([x]) => x);
const prefixes = top((x) => /^[^^+-].*-$/.test(x) && meant.has(x), 200);
const suffixes = top((x) => /^-./.test(x) && meant.has(x), 200);
const roots = top((x) => x[0] === '^' && meant.has(x), 500);
const rude = [];
for (let i = 0; i < Morph.size; i++) { const w = Morph.word(i); if (crude(w) || crude(w.toLowerCase())) rude.push(w); }
if (process.argv[4]) {
  console.log('productive', top((x) => !/[\^+-]/.test(x), 160).join(' '));
  console.log('prefixes', prefixes.join(' '));
  console.log('suffixes', suffixes.join(' '));
  console.log('roots', roots.map((x) => x + ' ' + meant.get(x)).join(' | '));
  console.log('unmeant', ranked.filter(([x]) => /[\^-]/.test(x) && !meant.has(x)).slice(0, 40).join(' '));
  for (const [k, l] of kinds) console.log(k, l.length, l.slice(0, 40).join(' '));
  console.log(words.length, words.slice(-5).join(' '));
  console.log('rude', rude.length, rude.filter((_, i) => i % 40 === 0).join(' '));
}
const level = new Map();
for (const f of fs.readdirSync(cefr).filter((n) => n.endsWith('.csv')).sort()) for (const l of fs.readFileSync(path.join(cefr, f), 'utf8').split(/\r?\n/).slice(1)) {
  const [heads, , mark] = l.split(',');
  if (/^[ABC][12]$/.test(mark)) for (const w of heads.split('/')) if (Morph.wordsFor(w).some((p) => p.t === w) && !(level.get(w) <= mark)) level.set(w, mark);
}
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((mark) => mark + '\t' + [...level].filter(([, m]) => m === mark).map(([w]) => w.replace(/ /g, '_')).sort().join(' '));
const old = words.filter((w) => {
  const e = info.get(w), senses = e && e.d ? e.d.flatMap((d) => d[1]) : [];
  return !Morph.wordsFor(w).some((p) => p.form) && !level.has(w) && senses.length && senses.every((x) => /archaic|obsolete|rare|dated|dialectal/.test(x[2] || ''));
});
const section = (name, lines) => '#' + name + '\n' + lines.join('\n');
fs.writeFileSync(path.join(root, 'common.txt'), [
  section('words', words),
  section('derived', derived),
  section('kinds', [...kinds].filter(([, l]) => l.length).map(([k, l]) => k + '\t' + l.join(' '))),
  section('meanings', meanings.filter(([id]) => /[\^-]/.test(id)).map((m) => m.join('\t'))),
  section('prefixes', prefixes),
  section('suffixes', suffixes),
  section('roots', roots),
  section('rude', rude),
  section('levels', levels),
  section('old', old),
].join('\n') + '\n');
