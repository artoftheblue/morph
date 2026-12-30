const Suggest = (() => {
  const LABEL = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb', prefix: 'prefix', suffix: 'suffix', infix: 'link', root: 'root', form: 'ending', stem: 'part', unknown: 'unknown' };
  const START = 'happy un- play -er re- help -ful break -able +pl act -ion friend -ly kind -ness +ing teach +ed sun flower ^struct con- rain bow'.split(' ');
  const WORDS = 'play break act help happy friend teach light work hand book house sun rain snow day night port form use care hope kind dark fresh real love know read write run walk cook drive build paint black blue high good great big small man child wife foot ball bed room door water fire air land sea ship school home heart head eye star moon'.split(' ');
  let common = [], sorted = [], indexed = false;
  let rank = new Map(), derived = new Map(), rude = new Set(), kinds = new Map(), meanings = new Map(), tabs = {};

  const keyOf = (p) => p.k + ' ' + p.t + ' ' + (p.k === 'word' ? p.pos + p.parts.join(' ') : '');
  const wordPiece = (w) => Morph.wordsFor(w)[0];
  const pieceOf = (id) => /^[\^+]|^-|-$/.test(id) ? Morph.piece(id) : wordPiece(id);

  function load(text) {
    const parts = {};
    for (const block of text.trimEnd().split('#').slice(1)) {
      const lines = block.trimEnd().split('\n');
      parts[lines[0]] = lines.slice(1);
    }
    common = parts.words;
    derived = new Map(parts.derived.map((w, i) => [w, i]));
    rude = new Set(parts.rude);
    rank = new Map(common.map((w, i) => [w, i]));
    sorted = common.slice().sort();
    kinds = new Map(parts.kinds.flatMap((l) => { const [kind, words] = l.split('\t'); return words.split(' ').map((w) => [w, kind]); }));
    meanings = new Map(parts.meanings.map((l) => l.split('\t')));
    tabs = { prefixes: parts.prefixes, roots: parts.roots, suffixes: parts.suffixes };
  }

  const open = () => { indexed = true; };
  const ready = () => indexed;

  function kind(p) {
    if (p.k === 'stem') return !indexed || Morph.leads(p.parts) ? 'part' : 'made up';
    if (p.k !== 'word') return LABEL[p.k];
    if (p.pos !== 'x') return LABEL[p.pos];
    return kinds.get(p.t) || kinds.get(p.t.toLowerCase()) || (p.t.includes("'") ? 'contraction' : 'word');
  }

  function collect(max) {
    const out = [], seen = new Set();
    const add = (p) => {
      if (!p || out.length >= max) return;
      const key = keyOf(p);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(p);
    };
    return { out, add };
  }

  function completions(q, max) {
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < q) lo = mid + 1; else hi = mid; }
    const found = [];
    for (; lo < sorted.length && sorted[lo].startsWith(q); lo++) if (sorted[lo] !== q) found.push(sorted[lo]);
    found.sort((a, b) => rank.get(a) - rank.get(b)).splice(max);
    if (found.length < max && q.length > 1) {
      const rest = Morph.starting(q, 400).filter((w) => w !== q && !rank.has(w) && !/\./.test(w)).sort((a, b) => a.includes(' ') - b.includes(' ') || a.length - b.length);
      found.push(...rest.slice(0, max - found.length));
    }
    return found;
  }

  function distance(a, b, max) {
    let before = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let least = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
        row.push(v);
        if (v < least) least = v;
      }
      if (least > max) return max + 1;
      before = prev;
      prev = row;
    }
    return prev[b.length];
  }
  function similar(q, max) {
    const reach = q.length > 5 ? 2 : 1, found = [];
    common.forEach((w, i) => {
      if (Math.abs(w.length - q.length) > reach) return;
      const d = distance(q, w, reach);
      if (d <= reach) found.push([d + (w[0] === q[0] ? 0 : 0.5), i, w]);
    });
    return found.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max).map((f) => f[2]);
  }

  function search(text) {
    const { out, add } = collect(300);
    const q = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const exact = Morph.read(text), unknown = exact.length === 1 && exact[0].k === 'unknown';
    const front = q.length > 1 && q.endsWith('-'), back = q.length > 1 && q.startsWith('-'), core = q.replace(/^-|-$/g, '');
    const ids = [...meanings.keys()];
    if (!unknown) exact.forEach(add);
    if (!back) ids.filter((id) => id.endsWith('-') && id[0] !== '-' && id.startsWith(core)).forEach((id) => add(Morph.piece(id)));
    if (!front && core.length > 1 || back) ids.filter((id) => id[0] === '-' && id.slice(1).startsWith(core)).forEach((id) => add(Morph.piece(id)));
    if (!front && !back) {
      for (const f in Morph.FORMS) if (core.length > 2 && Morph.FORMS[f].label.includes(core)) add(Morph.formPiece(f));
      const words = completions(q, 160).filter((w) => !rude.has(w));
      words.slice(0, 12).forEach((w) => add(wordPiece(w)));
      if (core.length > 2) {
        ids.filter((id) => meanings.get(id).split(/[^a-z]+/).includes(core)).slice(0, 12).forEach((id) => add(Morph.piece(id)));
        ids.filter((id) => id[0] === '^' && id.slice(1).startsWith(core)).slice(0, 6).forEach((id) => add(Morph.piece(id)));
      }
      words.slice(12).forEach((w) => add(wordPiece(w)));
      if (core.length > 2) {
        let n = 0;
        for (const w of common) { if (w.indexOf(core) > 0) { add(wordPiece(w)); if (++n > 80) break; } }
      }
      if (unknown && q.length > 3 && out.length < 6) similar(q, 8).forEach((w) => add(wordPiece(w)));
    }
    if (unknown) out.splice(1, 0, exact[0]);
    return out;
  }

  const pairRank = (w) => w.split(' ').reduce((sum, x) => sum + (rank.has(x) ? rank.get(x) : 5e4), 5e5);
  const score = (w) => rank.has(w) ? rank.get(w) : derived.has(w) ? 1e5 + derived.get(w) : w.includes(' ') ? pairRank(w) : 1e6 + w.length + (/^[a-z]+$/.test(w) ? 0 : 100);

  function fits(p, loose) {
    if (!indexed || p.k === 'unknown') return [];
    const endings = [], prefixes = [], suffixes = [], before = [], after = [], longer = [], names = new Set(), direct = new Set();
    if (p.k === 'word') {
      const other = [];
      for (const f in Morph.FORMS) {
        const q = Morph.formPiece(f), m = Morph.merge(p, q);
        if (!m || !m.form || names.has(q.t)) continue;
        names.add(q.t);
        (Morph.FORMS[f].from.includes(p.pos) ? endings : other).push(q);
      }
      endings.push(...other);
    }
    if (p.k === 'form') for (const w of common) before.push([0, () => { const q = wordPiece(w), m = q && !q.form && Morph.merge(q, p); return m && m.form ? q : null; }]);
    for (const { side, rest, hits } of Morph.partners(p, true).sort((a, b) => ('[]'.includes(a.side)) - ('[]'.includes(b.side)))) {
      let best = null, least = Infinity;
      for (const [i, n] of hits) {
        const w = Morph.word(i), v = score(w);
        if (v < least && !rude.has(w)) { least = v; best = [i, n]; }
      }
      if (!best || rude.has(rest)) continue;
      const atoms = rest.split(' '), first = atoms[0], last = atoms[atoms.length - 1];
      const row = [least + (atoms.length > 1 ? 1e7 : 0), () => Morph.partner(side, rest, ...best)];
      if (atoms.length < 2 && (side === '>' || side === '<')) direct.add(side + rest);
      if (side === ']' || side === '[') {
        if (direct.has((side === ']' ? '>' : '<') + rest)) continue;
        if (loose || Morph.merge(...(side === ']' ? [p, row[1]()] : [row[1](), p]))) longer.push(row);
      } else if (side === '<') (first.endsWith('-') && last.endsWith('-') ? prefixes : before).push(row);
      else if (first[0] === '+' && atoms.length < 2) { const q = Morph.piece(first); if (!names.has(q.t) && Morph.merge(p, q)) { names.add(q.t); endings.push(q); } } else (first[0] === '-' || first[0] === '+' ? suffixes : after).push(row);
    }
    const out = [];
    const add = (head, list) => { if (list.length) out.push({ head }, ...list); };
    const sorted = (list) => list.sort((a, b) => a[0] - b[0]).map((r) => r[1]);
    add('Endings', endings);
    add('Prefixes', sorted(prefixes));
    add('Suffixes', sorted(suffixes));
    add('Before ' + p.t, sorted(before));
    add('After ' + p.t, sorted(after));
    add('In longer words', sorted(longer));
    return out;
  }

  function random(count) {
    const out = [], seen = new Set();
    for (let tries = 0; out.length < count && tries < 4000; tries++) {
      const w = common[Math.floor(Math.random() * (tries % 2 ? 4000 : common.length))], p = w && w.length > 2 && !seen.has(w) && wordPiece(w);
      if (!p || p.form || p.pos === 'x') continue;
      seen.add(w);
      out.push(p);
    }
    return out;
  }

  function tab(name) {
    if (name === 'ideas') return START.map(pieceOf).filter(Boolean);
    if (name === 'words') {
      const first = new Set(WORDS), plain = (w) => () => { const p = wordPiece(w); return p && !p.form && p.pos !== 'x' ? p : null; };
      return [...WORDS, ...common.slice(0, 6000).filter((w) => !first.has(w))].map(plain);
    }
    if (name === 'endings') return [...new Map(Object.keys(Morph.FORMS).map(Morph.formPiece).reverse().map((p) => [p.t, p])).values()].reverse();
    return (tabs[name] || []).map((id) => () => Morph.piece(id));
  }

  return { load, open, ready, kind, search, fits, random, tab };
})();

if (typeof module !== 'undefined') module.exports = Suggest;
