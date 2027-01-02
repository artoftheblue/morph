const Suggest = (() => {
  const HIDDEN = new Set(["'s"]), offered = () => Object.keys(Morph.FORMS).filter((f) => !HIDDEN.has(f));
  const LABEL = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb', prefix: 'prefix', suffix: 'suffix', infix: 'link', root: 'root', form: 'ending', stem: 'part', unknown: 'unknown' };
  const WORDS = 'play break act help happy friend teach light work hand book house sun rain snow day night port form use care hope kind dark fresh real love know read write run walk cook drive build paint black blue high good great big small man child wife foot ball bed room door water fire air land sea ship school home heart head eye star moon'.split(' ');
  let common = [], sorted = [], indexed = false;
  let rank = new Map(), derived = new Map(), rude = new Set(), kinds = new Map(), meanings = new Map(), levels = new Map(), old = new Set(), tabs = {}, limit = 9, mild = false;
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'common', 'all'], usable = new Map();
  const SLUR = /^(nigg|fagg|fag$|fags$|kike|spic$|spics$|chink|gook|coon|wetback|tranny|negro|paki$|pakis$|dyke)/;

  const keyOf = (p) => p.k + ' ' + p.t + ' ' + (p.k === 'word' ? p.pos + p.parts.join(' ') : '');
  const wordPiece = (w) => Morph.wordsFor(w)[0];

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
    levels = new Map((parts.levels || []).flatMap((l, i) => l.split('\t')[1].split(' ').map((w) => [w.replace(/_/g, ' '), i])));
    old = new Set(parts.old);
    tabs = { prefixes: parts.prefixes, roots: parts.roots, suffixes: parts.suffixes.filter((p) => !HIDDEN.has((p.t || p).slice(1))) };
  }

  const open = () => { indexed = true; };
  const ready = () => indexed;

  const levelOf = (w) => w.includes(' ') && !levels.has(w) ? Math.min(5, Math.max(...w.split(' ').map(level)) + 2) : levels.has(w) ? levels.get(w) : old.has(w) ? 7 : rank.has(w) ? (rank.get(w) < 3000 ? 3 : rank.get(w) < 9000 ? 4 : 5) : 7;
  const crude = (w) => rude.has(w) || rude.has(w.toLowerCase());
  const rough = (p) => mild && p.k === 'word' && (crude(p.t) || !!p.base && crude(p.base));
  const level = (w) => {
    let n = levelOf(w);
    if (n > limit) for (const q of Morph.wordsFor(w)) if (q.form) n = Math.min(n, level(q.base));
    return n;
  };
  const filtered = () => limit < 9 || mild;
  const permits = (w) => (Morph.spaced || !w.includes(' ')) && !(mild && crude(w)) && (limit > 8 || level(w) <= limit);
  function allows(p) {
    if (p.k === 'unknown' || p.k === 'form') return true;
    if (p.k === 'word' && p.form) return !filtered() || permits(p.base) && !(mild && crude(p.t));
    if (p.k === 'word') return permits(p.t);
    if (!filtered()) return true;
    if (p.k === 'stem') return limit > 4 && !(mild && p.origin && crude(p.origin));
    if (!indexed) return true;
    const id = p.parts[0];
    if (!usable.has(id)) usable.set(id, Morph.users(id, permits, 2));
    return usable.get(id);
  }
  function sieve(name, child) {
    const n = LEVELS.indexOf(name);
    limit = n < 0 || n > 5 ? 9 : n;
    mild = !!child;
    usable.clear();
  }

  function kind(p) {
    if (p.k === 'stem') return !indexed || Morph.leads(p.parts) ? 'part' : 'made up';
    if (p.k !== 'word') return LABEL[p.k];
    if (p.pos !== 'x') return LABEL[p.pos];
    return kinds.get(p.t) || kinds.get(p.t.toLowerCase()) || (p.t.includes("'") ? 'contraction' : 'word');
  }

  function collect(max) {
    const out = [], seen = new Set();
    const add = (p, sure) => {
      if (!p || out.length >= max || sure !== true && !allows(p)) return;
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
    for (; lo < sorted.length && sorted[lo].startsWith(q); lo++) if (sorted[lo] !== q && permits(sorted[lo])) found.push(sorted[lo]);
    found.sort((a, b) => rank.get(a) - rank.get(b)).splice(max);
    if (found.length < max && q.length > 1) {
      const rest = Morph.starting(q, Morph.spaced ? 400 : 900).filter((w) => w !== q && !rank.has(w) && !/\./.test(w) && permits(w)).sort((a, b) => a.includes(' ') - b.includes(' ') || a.length - b.length);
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
    if (!unknown) exact.forEach((p) => { if (!rough(p)) add(p, true); });
    if (!back) ids.filter((id) => id.endsWith('-') && id[0] !== '-' && id.startsWith(core)).forEach((id) => add(Morph.piece(id)));
    if (!front && core.length > 1 || back) ids.filter((id) => id[0] === '-' && id.slice(1).startsWith(core)).forEach((id) => add(Morph.piece(id)));
    if (!front && !back) {
      for (const f of offered()) if (core.length > 2 && Morph.FORMS[f].label.includes(core)) add(Morph.formPiece(f));
      const words = completions(q, 200);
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
      for (const f of offered()) {
        const q = Morph.formPiece(f), m = Morph.merge(p, q);
        if (!m || !m.form || names.has(q.t)) continue;
        names.add(q.t);
        (Morph.FORMS[f].from.includes(p.pos) ? endings : other).push(q);
      }
      endings.push(...other);
    }
    if (p.k === 'form') for (const w of filtered() ? common.filter(permits) : common) before.push([0, () => { const q = wordPiece(w), m = q && !q.form && Morph.merge(q, p); return m && m.form ? q : null; }]);
    const mine = Morph.partners(p, true), known = new Set(mine.map((q) => q.side + q.rest)), more = p.form ? [] : Morph.twins(p).flatMap((who) => Morph.partners(who).filter((q) => !known.has(q.side + q.rest) && known.add(q.side + q.rest)).map((q) => ({ ...q, who })));
    for (const { side, rest, hits, soft, who = p } of [...mine, ...more].sort((a, b) => ('[]'.includes(a.side)) - ('[]'.includes(b.side)))) {
      let best = null, least = Infinity;
      for (const [i, n] of hits) {
        const w = Morph.word(i), v = score(w);
        if (v < least && permits(w)) { least = v; best = [i, n]; }
      }
      if (!best || mild && crude(rest)) continue;
      const atoms = rest.split(' '), first = atoms[0], last = atoms[atoms.length - 1];
      if (atoms.some((id) => HIDDEN.has(id.slice(1)) && /^[+-]/.test(id))) continue;
      if (soft && side !== '>' && !(side === '<' && last.endsWith('-')) || first[0] === '+' && atoms.length > 1) continue;
      const row = [least + (atoms.length > 1 ? 1e7 : 0), () => { const q = Morph.partner(side, rest, ...best); return q && (side === '>' || side === '<') ? Morph.fitting(who, side === '<', q) : q; }];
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
    for (let tries = 0; out.length < count && tries < 12000; tries++) {
      const w = common[Math.floor(Math.random() * (tries % 2 ? 4000 : common.length))], p = w && w.length > 2 && !seen.has(w) && !SLUR.test(w) && permits(w) && wordPiece(w);
      if (!p || p.form || p.pos === 'x') continue;
      seen.add(w);
      out.push(p);
    }
    return out;
  }

  function tab(name) {
    if (name === 'words') {
      const first = new Set(WORDS), plain = (w) => () => { const p = wordPiece(w); return p && !p.form && p.pos !== 'x' ? p : null; };
      return [...WORDS, ...common.slice(0, 6000).filter((w) => !first.has(w))].filter(permits).map(plain);
    }
    if (name === 'endings') return [...new Map(offered().map(Morph.formPiece).reverse().map((p) => [p.t, p])).values()].reverse();
    return (tabs[name] || []).map((id) => () => { const p = Morph.piece(id); return allows(p) ? p : null; });
  }

  const rankOf = (w) => rank.has(w) ? rank.get(w) : derived.has(w) ? 2e5 + derived.get(w) : 1e6;
  return { rankOf, permits, load, open, ready, allows, sieve, filtered, kind, search, fits, random, tab };
})();

if (typeof module !== 'undefined') module.exports = Suggest;
