const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const [, , sources, lexemes, out] = process.argv;
const PER_FILE = 400;
const POS = { adj: 'adjective', adv: 'adverb', intj: 'interjection', prep: 'preposition', conj: 'conjunction', pron: 'pronoun', det: 'determiner', num: 'number', abbrev: 'abbreviation', name: 'name' };
const CODE = { noun: 'n', name: 'n', verb: 'v', adjective: 'a', adverb: 'r' };
const CRUDE = new Set(['vulgar', 'offensive', 'derogatory', 'slur']);
const FORM_ONLY = /^(the )?(simple )?(past|plural|present|third|comparative|superlative|-ing|gerund)\b.*\b(of|for)\b/i;

const freq = new Map(), order = new Map();
for (const l of fs.readFileSync(lexemes, 'utf8').trimEnd().split('\n')) {
  const r = JSON.parse(l);
  freq.set(r[0], r[5]);
  order.set(r[0], r[1]);
}
Morph.load(fs.readFileSync(path.join(__dirname, '..', 'words.txt'), 'utf8'));
Morph.index(Infinity);

const meanings = new Map(fs.readFileSync(path.join(__dirname, 'meanings.txt'), 'utf8').trimEnd().split('\n').map((l) => l.split('|')));
const used = new Set(), bound = new Set();
const families = new Map();
for (const w of freq.keys()) for (const x of new Set(Morph.flat(w))) {
  if (Morph.isForm(x)) continue;
  used.add(x);
  if (Morph.isAffix(x)) continue;
  const key = x.replace(/^\^/, '');
  if (x[0] === '^') bound.add(key);
  if (!families.has(key)) families.set(key, []);
  families.get(key).push(w);
}

const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\[\d+\]/g, '').trim();
const stop = (s) => /[a-z0-9)]$/i.test(s) ? s + '.' : s;
const shorten = (s, max = 190) => {
  s = tidy(s);
  if (s.length <= max) return stop(s);
  const cut = s.slice(0, max);
  const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
  return at > 50 ? cut.slice(0, at + 1).replace(/;$/, '.') : cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
};

const entries = new Map();
const wanted = (w) => freq.has(w) || used.has(w) || (w[0] === '-' && used.has(w)) || meanings.has(w);
const slot = (w) => { let e = entries.get(w); if (!e) entries.set(w, e = { simple: new Map(), full: new Map(), sound: {}, syn: [], crude: 0, senses: 0 }); return e; };
const addSense = (map, pos, sense) => { const have = map.get(pos) || []; if (have.length < 4 && !have.some((h) => h[0] === sense[0])) { have.push(sense); map.set(pos, have); } };

function readSimple() {
  for (const l of zlib.gunzipSync(fs.readFileSync(`${sources}/simple/simple.jsonl.gz`)).toString('utf8').split('\n')) {
    if (!l) continue;
    const e = JSON.parse(l);
    const w = e.word.replace(/’/g, "'");
    if (!wanted(w)) continue;
    const s = slot(w);
    for (const x of e.senses || []) {
      const g = x.glosses && x.glosses[x.glosses.length - 1];
      if (!g || g.length < 3 || FORM_ONLY.test(g) || (x.tags || []).includes('no-gloss')) continue;
      const ex = (x.examples || []).map((q) => q.text).find((q) => q && q.length < 130);
      addSense(s.simple, POS[e.pos] || e.pos, ex ? [shorten(g), tidy(ex)] : [shorten(g)]);
    }
    for (const x of e.sounds || []) if (x.ipa && x.ipa[0] === '/') {
      const t = x.tags || [];
      const k = t.includes('UK') && t.includes('US') ? 'any' : t.includes('UK') ? 'uk' : t.includes('US') ? 'us' : t.length ? null : 'any';
      if (k && !s.sound[k]) s.sound[k] = x.ipa;
    }
  }
}

const addSynonyms = (s, w, list) => { for (const x of list) if (s.syn.length < 6 && !s.syn.includes(x) && x !== w && freq.get(x) >= 40) s.syn.push(x); };

async function readFull() {
  for await (const l of readline.createInterface({ input: fs.createReadStream(process.argv[5] || `${sources}/wiktionary/info.jsonl`), crlfDelay: Infinity })) {
    if (!l) continue;
    const [word, pos, senses, sound, syn] = JSON.parse(l);
    const w = word.replace(/’/g, "'");
    if (!wanted(w)) continue;
    const s = slot(w);
    const label = POS[pos] || pos;
    for (const [n, [g, , marks, ex, sy]] of senses.entries()) {
      s.senses++;
      if (marks.some((m) => CRUDE.has(m))) s.crude++;
      if (g.length < 2) continue;
      const row = [shorten(g)];
      if (ex.length || marks.length) row.push(ex[0] ? tidy(ex[0]) : '');
      if (marks.length) row.push(marks.join(', '));
      addSense(s.full, label, row);
      if (n === 0) addSynonyms(s, w, sy);
    }
    if (senses.length === 1) addSynonyms(s, w, syn);
    for (const k in sound) if (!s.sound[k]) s.sound[k] = sound[k];
  }
}

const crude = (w) => { const e = entries.get(w); return e && e.senses && e.crude / e.senses > 0.5; };

function finish() {
  const all = new Map();
  for (const [w, s] of entries) {
    const o = {};
    const { uk, us, any, other } = s.sound;
    if (uk && uk === us) o.p = uk; else if (uk && us) { o.uk = uk; o.us = us; } else if (any) o.p = any; else if (uk) o.uk = uk; else if (us) o.us = us; else if (other) o.p = other;
    const codes = order.get(w) || [];
    const rank = (p) => { const i = codes.indexOf(CODE[p] || 'x'); return i < 0 ? 9 : i; };
    const simple = [...s.simple.keys()], full = [...s.full.keys()].filter((p) => !s.simple.has(p));
    const defs = simple.map((p) => [p, s.simple.get(p).slice(0, 3)]).concat(full.map((p) => [p, s.full.get(p).slice(0, simple.length ? 1 : 3)]));
    defs.sort((a, b) => rank(a[0]) - rank(b[0]));
    if (defs.length) o.d = defs.slice(0, 4);
    if (simple.length) o.s = 1;
    if (s.syn.length) o.y = s.syn.slice(0, 6);
    all.set(w, o);
  }
  for (const [id, m] of meanings) {
    const o = all.get(id) || {};
    o.m = m;
    all.set(id, o);
  }
  for (const id of used) {
    if (!Morph.isAffix(id) || meanings.has(id)) continue;
    const o = all.get(id);
    if (o && o.d) o.m = shorten(o.d[0][1][0][0], 80);
  }
  for (const [root, list] of families) {
    const pick = list.filter((w) => w !== root && !/^[A-Z]/.test(w) && !crude(w)).sort((a, b) => freq.get(b) - freq.get(a));
    const top = pick.filter((w, i) => i < 4 || freq.get(w) >= 15).slice(0, 14);
    if (!top.length) continue;
    for (const id of [freq.has(root) && root, bound.has(root) && '^' + root]) {
      if (!id) continue;
      const o = all.get(id) || {};
      o.f = top;
      all.set(id, o);
    }
  }
  const keys = [...all.keys()].filter((k) => Object.keys(all.get(k)).length).sort();
  const old = path.join(out, 'index.json');
  const firsts = fs.existsSync(old) ? JSON.parse(fs.readFileSync(old, 'utf8')) : keys.filter((_, i) => i % PER_FILE === 0);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);
  let raw = 0, gz = 0, big = 0;
  for (let i = 0, n = 0; n < firsts.length; n++) {
    const part = {};
    for (; i < keys.length && !(keys[i] >= firsts[n + 1]); i++) part[keys[i]] = all.get(keys[i]);
    const text = JSON.stringify(part);
    fs.writeFileSync(path.join(out, n + '.json'), text);
    const z = zlib.gzipSync(text).length;
    raw += text.length; gz += z; big = Math.max(big, z);
  }
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(firsts));
  const lex = [...freq.keys()];
  console.log({ entries: keys.length, files: firsts.length, rawMB: +(raw / 1e6).toFixed(1), gzMB: +(gz / 1e6).toFixed(1), biggestKB: Math.round(big / 1000),
    withDefinition: lex.filter((w) => all.get(w) && all.get(w).d).length, simple: lex.filter((w) => all.get(w) && all.get(w).s).length,
    withSound: lex.filter((w) => { const o = all.get(w); return o && (o.uk || o.us || o.p); }).length, words: lex.length,
    affixes: [...used].filter(Morph.isAffix).length, affixMeaning: [...used].filter((x) => Morph.isAffix(x) && all.get(x) && all.get(x).m).length });
  for (const w of ['break', 'happy', 'boathouse', 'un-', '-able', '^cept', 'colour', 'teacher']) console.log(w, JSON.stringify(all.get(w)).slice(0, 420));
}

readSimple();
readFull().then(finish);
