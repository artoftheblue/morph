const fs = require('fs');
const path = require('path');
const readline = require('readline');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const [, , info, frequency] = process.argv;
const root = path.join(__dirname, '..');
const POS = { noun: 'n', name: 'n', verb: 'v', adj: 'a', adv: 'r' };
const SPELT = /^(?:(?:Alternative|Alternate|Standard|Uncommon|Dated|Rare|(?:Non-)?[A-Z][\w-]*(?:(?:,| and|, and)? (?:[A-Z][\w-]*|English))*)(?: standard)? spelling|Alternative letter-case form) of ([^.;:(,]+?)(?: \(|[.;:,]|$)/;
const LOOSE = /^Alternative form of ([^.;:(,]+?)(?: \(|[.;:,]|$)/;
const WRONG = /^(Archaic|Obsolete|Censored|Filter|Informal|Feminist|Early|Shavian|Leetspeak|Former|Eye|Nonstandard|Misspelling|Pronunciation|Etymologically)/;
const MOST = 6;

const plain = (w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ '-]/g, '');
function close(a, b) {
  a = plain(a); b = plain(b);
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

(async () => {
  Morph.load(fs.readFileSync(path.join(root, 'words.txt'), 'utf8'));
  const has = new Map(), freq = new Map(), met = new Set(), links = [];
  const kinds = (w) => { if (!has.has(w)) has.set(w, new Set(Morph.wordsFor(w).filter((p) => p.t === w && !p.form).map((p) => p.pos))); return has.get(w); };
  for (const l of fs.readFileSync(frequency, 'utf8').split('\n')) { const i = l.lastIndexOf(' '); freq.set(l.slice(0, i), +l.slice(i + 1)); }
  for await (const l of readline.createInterface({ input: fs.createReadStream(info), crlfDelay: Infinity })) {
    const [w, kind, senses] = JSON.parse(l), pos = POS[kind], key = pos + ' ' + w;
    if (!pos || met.has(key) || !senses.length) continue;
    met.add(key);
    const gloss = senses[0][0], sure = !WRONG.test(gloss) && SPELT.exec(gloss), m = sure || LOOSE.exec(gloss);
    if (!m || m[1] === w || !sure && !close(w, m[1])) continue;
    if (kinds(w).has(pos) && kinds(m[1]).has(pos)) links.push([pos, w, m[1]]);
  }
  const up = new Map(), top = (k) => { while (up.has(k)) k = up.get(k); return k; };
  for (const [pos, a, b] of links) { const x = top(pos + ' ' + a), y = top(pos + ' ' + b); if (x !== y) up.set(x, y); }
  const groups = new Map();
  for (const k of new Set(links.flatMap(([pos, a, b]) => [pos + ' ' + a, pos + ' ' + b]))) groups.set(top(k), [...(groups.get(top(k)) || []), k.slice(2)]);
  const rank = (w) => freq.get(w.toLowerCase()) || 0;
  for (const [k, l] of groups) {
    l.sort((a, b) => rank(b) - rank(a) || (a < b ? -1 : 1));
    const head = rank(l[0]), kept = l.filter((w, i) => !i || (plain(w) === plain(l[0]) ? !/[\u00e4\u00eb\u00ef\u00f6\u00fc]/.test(w) || rank(w) > 20 : head < 50 || rank(w) * 2000 >= head));
    if (kept.length > 1) groups.set(k, kept); else groups.delete(k);
  }
  const lines = [...groups].map(([k, l]) => k[0] + '\t' + l.slice(0, MOST).map((w) => w.replace(/ /g, '_')).join(' ')).sort();
  fs.writeFileSync(path.join(root, 'alike.txt'), lines.join('\n') + '\n');
  console.log(links.length, 'links', lines.length, 'groups', [...groups.values()].filter((l) => l.length > MOST).length, 'cut short');
  if (process.argv[4]) {
    const shown = [...groups.values()].sort((a, b) => rank(b[0]) - rank(a[0]));
    console.log(shown.slice(0, 160).map((l) => l.join('/')).join(' | '));
  }
})();
