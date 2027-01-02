const fs = require('fs');
const path = require('path');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const [, , shard = '0', shards = '1', , mode = ''] = process.argv, file = mode === 'plain' ? 'index-plain.gz' : 'index.gz';
Morph.deepen(mode !== 'plain');
Morph.load(fs.readFileSync(path.join(__dirname, '..', 'words.txt'), 'utf8'), true);
const packed = require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, '..', file)));
if (!Morph.adopt(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length))) throw new Error(file + ' does not match words.txt, run tools/index.js');
Morph.spaced = true;

function rebuild(pieces) {
  const n = pieces.length;
  const table = pieces.map((p, i) => { const row = []; row[i] = [p]; return row; });
  for (let len = 2; len <= n; len++) for (let i = 0; i + len <= n; i++) {
    const j = i + len - 1;
    const seen = new Map();
    for (let k = i; k < j; k++) for (const a of table[i][k] || []) for (const b of table[k + 1][j] || []) {
      const p = Morph.merge(a, b);
      if (p && p.parts.length === len && Morph.keyOf(p.parts) === Morph.keyOf(pieces.slice(i, j + 1).flatMap((x) => x.parts)) && !seen.has(p.t)) seen.set(p.t, p);
    }
    if (seen.size) table[i][j] = [...seen.values()];
  }
  return (table[0][n - 1] || []).map((p) => p.t);
}

const report = { cuts: 0, cutsLost: 0, uneven: 0, words: 0, wordsLost: 0, forms: 0, formsLost: 0, unread: 0, swapped: 0 };
const lost = [];
for (let i = +shard; i < Morph.size; i += +shards) {
  const e = Morph.entry(i);
  const p = Morph.read(e.t).find((x) => x.k === 'word' && x.t === e.t);
  if (!p) { report.unread++; lost.push('unread ' + e.t); continue; }
  if (p.parts.length > 1) {
    if (Morph.segments(p).map((s) => s.text).join('') !== e.t) { report.uneven++; lost.push('uneven ' + e.t); }
    for (let k = 1; k < p.parts.length; k++) {
      report.cuts++;
      const [a, b] = Morph.cut(p, k), back = Morph.merge(a, b);
      if (!back || back.t !== e.t) { report.cutsLost++; lost.push(`cut ${e.t} ${k}: ${a.t} + ${b.t} -> ${back && back.t}`); }
    }
    report.words++;
    const got = rebuild(Morph.split(p));
    if (!got.includes(e.t)) { report.wordsLost++; lost.push(`${e.t} [${p.parts}] -> ${got}`); }
    else if (got[0] !== e.t) report.swapped++;
  }
  for (const f in Morph.FORMS) {
    if (f === "'s") continue;
    for (const o of Morph.inflect(e.t, f)) {
      if (o.t === e.t) continue;
      report.forms++;
      const q = Morph.read(o.t).find((x) => x.t === o.t && (x.base === e.t || [f, f === 'en' ? 'ed' : f].some((k) => Morph.keyOf(x.parts) === Morph.keyOf(Morph.flat(e.t).concat('+' + k)))));
      if (!q) { report.unread++; lost.push(`unread ${o.t} (${e.t} ${f})`); continue; }
      if (p.parts.length > 3) continue;
      const got = rebuild(Morph.split(q));
      if (!got.includes(o.t)) { report.formsLost++; lost.push(`${o.t} [${q.parts}] -> ${got}`); }
    }
  }
}
console.log(JSON.stringify(report));
if (process.argv[4]) fs.writeFileSync(process.argv[4], lost.join('\n') + '\n');
