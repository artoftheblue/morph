const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const [, , input, output] = process.argv;
const rows = fs.readFileSync(input, 'utf8').trimEnd().split('\n').map((l) => JSON.parse(l));

const cell = (list, form, word) => {
  if (!list || !list.length) return '!';
  const rule = Morph.RULE[form](word);
  const s = list.map((f) => f === rule ? '~' : f).join('/');
  return s === '~' ? '' : s;
};
const trim = (cells) => {
  if (cells.every((c) => !c)) return '';
  return '(' + cells.join(',') + ')';
};
const code = (word, c, table) => {
  if (c === 'x') return 'x';
  if (c === 'n') return !table || !table.pl ? 'n-' : 'n' + trim([cell(table.pl, 'pl', word)]);
  if (c === 'v') return !table || !Object.keys(table).length ? 'v-' : 'v' + trim(Morph.VERB.map((f) => cell(table[f], f, word)));
  if (!table || (!table.er && !table.est)) return c + '-';
  const plain = (l) => l && l.length === 1 && l[0] === '*';
  if (plain(table.er) && plain(table.est)) return c;
  return c + '+' + trim([cell(table.er, 'er', word), cell(table.est, 'est', word)]);
};

const freq = new Map(rows.map((r) => [r[0], r[5]]));
const olds = new Map(rows.filter((r) => r[8]).map((r) => [r[0], r[8]]));
const faint = rows.filter((r) => r[7]).map((r) => r[0] + '\t' + r[7]);
const lines = rows.map(([w, pos, forms, seg, alts, , formFirst]) => {
  const own = (formFirst ? '!' : '') + pos.map((c) => code(w, c, forms[c])).join('');
  const cells = [w, own];
  if (seg || alts.length) cells.push((seg || []).join(' '));
  if (alts.length) cells.push(alts.map((s) => s.join(' ')).join('|'));
  const old = olds.get(w);
  if (old) { while (cells.length < 4) cells.push(''); cells.push(old.join(' ')); }
  return cells.join('\t');
});

const counts = new Map(), roots = new Map();
for (const r of rows) for (const s of [r[3], ...r[4], r[8]]) for (const x of s || []) {
  if (Morph.isAffix(x)) counts.set(x, (counts.get(x) || 0) + 1); else roots.set(x.replace('^', ''), (roots.get(x.replace('^', '')) || 0) + 1);
}
const aliases = fs.readFileSync(input + '.alias', 'utf8').trimEnd().split('\n').map((l) => l.split('\t'))
  .map(([x, to]) => [x, to.split(' ')]).filter(([, to]) => to.every((x) => (Morph.isAffix(x) ? counts : roots).get(x.replace('^', '')) >= 3));
for (const [x, to] of aliases) if (!(counts.get(x) >= 3) && to.length > 1) counts.set(x, 3);
const affixes = [...counts].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).map(([x]) => x);
const twins = aliases.filter(([x]) => counts.has(x)).map(([x, to]) => x + '\t' + to.join(' ').replace('^', ''));

const bases = [];
const build = (prefer, stems) => [lines.join('\n'), ['prefer', ...prefer].join('\n'), ['stems', ...stems].join('\n'), ['affixes', ...affixes].join('\n'), ['bases', ...bases].join('\n'), ['aliases', ...twins].join('\n'), ['faint', ...faint].join('\n')].join('\n#');

Morph.load(build([], []));
const prefer = new Set();
let clash = 0;
for (const on of [false, true]) for (const [, hit] of (Morph.deepen(on), Morph.recipes())) {
  if (typeof hit === 'number') continue;
  clash++;
  const names = hit.map(Morph.word);
  const best = names.reduce((a, b) => (freq.get(b) > freq.get(a) ? b : a));
  if (best !== names[0]) prefer.add(best);
}

Morph.load(build(prefer, []));
const owners = new Map();
for (const [w, , table] of rows) for (const c in table) for (const f in table[c]) for (const t of table[c][f]) {
  if (t === w || t === '*') continue;
  if (!owners.has(t)) owners.set(t, new Set());
  owners.get(t).add(w);
}
for (const [t, set] of owners) {
  if (set.size < 2) continue;
  const best = [...set].reduce((a, b) => (freq.get(b) > freq.get(a) ? b : a));
  const now = Morph.wordsFor(t).find((p) => p.form);
  if (now && now.base !== best) bases.push(t + '\t' + best);
}
const stems = new Set();
const known = new Map();
const isWord = (parts) => {
  const key = Morph.keyOf(parts);
  if (known.has(key)) return known.get(key);
  let ok = Morph.recipes().has(key);
  const last = parts[parts.length - 1];
  if (!ok && Morph.isForm(last)) {
    const base = parts.slice(0, -1);
    const hit = base.length === 1 ? base[0] : Morph.recipes().get(Morph.keyOf(base));
    const names = typeof hit === 'string' ? [hit] : hit === undefined ? [] : (typeof hit === 'number' ? [hit] : hit).map(Morph.word);
    ok = names.some((n) => Morph.inflect(n, last.slice(1)).length > 0);
  }
  known.set(key, ok);
  return ok;
};
let dead = 0;
for (const on of [false, true]) for (const [w] of (Morph.deepen(on), known.clear(), rows)) {
  const parts = Morph.flat(w);
  const n = parts.length;
  if (n < 3) continue;
  const link = parts.indexOf('-at-');
  if (link > 0) for (const slice of [parts.slice(0, link + 1), parts.slice(link), parts.slice(link - 1), parts.slice(link - 1, link + 1)]) if (slice.length < n && !isWord(slice)) stems.add(Morph.keyOf(slice));
  const cost = [];
  for (let i = 0; i < n; i++) { cost.push([]); cost[i][i] = [0, null]; }
  for (let len = 2; len <= n; len++) for (let i = 0; i + len <= n; i++) {
    const j = i + len - 1;
    let best = null;
    for (let k = i; k < j; k++) {
      const c = cost[i][k][0] + cost[k + 1][j][0];
      if (!best || c < best[0]) best = [c, k];
    }
    const whole = len === n || isWord(parts.slice(i, j + 1));
    cost[i][j] = [best[0] + (whole ? 0 : 1), best[1]];
  }
  if (!cost[0][n - 1][0]) continue;
  dead++;
  const walk = (i, j) => {
    if (i === j) return;
    const slice = parts.slice(i, j + 1);
    if (!(i === 0 && j === n - 1) && !isWord(slice)) stems.add(Morph.keyOf(slice));
    walk(i, cost[i][j][1]);
    walk(cost[i][j][1] + 1, j);
  };
  walk(0, n - 1);
}

const text = build(prefer, stems);
fs.writeFileSync(output, text);

Morph.load(text);
let wrong = 0, forms = 0;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
rows.forEach(([w, , table], i) => {
  const e = Morph.entry(i);
  for (const c in table) for (const f in table[c]) {
    if (c === 'x' || !table[c][f].length) continue;
    const want = table[c][f].map((x) => x === '*' ? (f === 'er' ? 'more ' : 'most ') + w : x);
    forms += want.length;
    if (!same(want, e.forms[c + f] || []) && wrong++ < 10) console.log('MISMATCH', w, c, f, want, e.forms[c + f]);
  }
});
console.log({ words: rows.length, forms, wrong, clash, prefer: prefer.size, needStems: dead, stems: stems.size, affixes: affixes.length, bases: bases.length, aliases: twins.length, faint: faint.length,
  mb: +(text.length / 1e6).toFixed(2), gz: +(zlib.gzipSync(text, { level: 9 }).length / 1e6).toFixed(2) });
