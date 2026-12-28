const Morph = (() => {
  const FORMS = {
    pl: { label: 'plural -s', from: 'n', pos: 'n', typed: ['s', 'es', 'plural', 'pluralize', 'pluralise'] },
    s3: { label: 'he/she -s', from: 'v', pos: 'v', typed: ['s', 'es', 'he/she'] },
    ing: { label: '-ing', from: 'v', pos: 'v', typed: ['ing'] },
    ed: { label: 'past -ed', from: 'v', pos: 'v', typed: ['ed', 'd', 'past'] },
    en: { label: 'participle -en', from: 'v', pos: 'v', typed: ['en', 'ed', 'participle'] },
    er: { label: 'more -er', from: 'ar', pos: '', typed: ['er', 'more', 'comparative'] },
    est: { label: 'most -est', from: 'ar', pos: '', typed: ['est', 'most', 'superlative'] },
    "'s": { label: "'s", from: 'n', pos: 'n', typed: ["'s", "'", 'possessive'] },
  };
  const FALLBACK = { '-er': 'er', '-en': 'en' };
  const VERB = ['s3', 'ing', 'ed', 'en'];

  const VOWEL = /[aeiou]/;
  const doubles = (w) => /^[^aeiou]*(?:qu)?[aeiou][bdfgklmnprtvz]$/.test(w) && !/[^aeiou]y$/.test(w);
  const sibilant = (w) => /(?:s|x|z|ch|sh)$/.test(w);
  const addS = (w) => sibilant(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  const addVowel = (w, end) => {
    if (/[^aeiou]y$/.test(w) && end !== 'ing') return w.slice(0, -1) + 'i' + end;
    if (end === 'ing') {
      if (/ie$/.test(w)) return w.slice(0, -2) + 'ying';
      if (/[^eoy]e$/.test(w)) return w.slice(0, -1) + 'ing';
    } else if (/e$/.test(w)) return w + end.slice(1);
    return (doubles(w) ? w + w[w.length - 1] : w) + end;
  };
  const RULE = {
    pl: addS,
    s3: (w) => /[^aeiou]o$/.test(w) ? w + 'es' : addS(w),
    ing: (w) => addVowel(w, 'ing'),
    ed: (w) => addVowel(w, 'ed'),
    en: (w) => addVowel(w, 'ed'),
    er: (w) => addVowel(w, 'er'),
    est: (w) => addVowel(w, 'est'),
  };

  let words, at, lines, exact, lower, recipes, preferred, irregular, stems, affixes, roots;
  const cache = new Map();

  const isAffix = (id) => id[0] === '-' || id[id.length - 1] === '-';
  const isForm = (id) => id[0] === '+';
  const bare = (id) => id[0] === '^' ? id.slice(1) : id;
  const keyOf = (parts) => parts.map(bare).join(' ');

  function readForms(code, word) {
    const out = {};
    const order = [];
    const re = /([nvarx])(-|\+)?(?:\(([^)]*)\))?/g;
    let m;
    while ((m = re.exec(code))) {
      const [, c, sign, list] = m;
      order.push(c);
      if (sign === '-') continue;
      const cells = list === undefined ? [] : list.split(',');
      const names = c === 'n' ? ['pl'] : c === 'v' ? VERB : c === 'x' ? [] : sign === '+' ? ['er', 'est'] : [];
      names.forEach((f, i) => {
        const cell = cells[i];
        if (cell === '!') return;
        out[c + f] = !cell ? [RULE[f](word)] : cell.split('/').map((x) => x === '~' ? RULE[f](word) : x === '*' ? (f === 'er' ? 'more ' : 'most ') + word : x);
      });
      if (c === 'a' || c === 'r') {
        if (sign !== '+') { out[c + 'er'] = ['more ' + word]; out[c + 'est'] = ['most ' + word]; }
      }
    }
    return { order, out };
  }

  function entry(i) {
    let e = cache.get(i);
    if (e) return e;
    const cells = lines[i].split('\t');
    const t = cells[0];
    const code = cells[1];
    const { order, out } = readForms(code, t);
    e = {
      t, pos: order[0] || 'x', all: order, forms: out, formFirst: code[0] === '!',
      seg: cells[2] ? cells[2].split(' ') : null,
      alts: cells[3] ? cells[3].split('|').map((s) => s.split(' ')) : [],
    };
    if (cache.size > 5000) cache.clear();
    cache.set(i, e);
    return e;
  }

  const segCell = (i) => {
    const l = lines[i];
    const a = l.indexOf('\t', l.indexOf('\t') + 1);
    if (a < 0) return null;
    const b = l.indexOf('\t', a + 1);
    return [b < 0 ? l.slice(a + 1) : l.slice(a + 1, b), b < 0 ? '' : l.slice(b + 1)];
  };

  const flats = new Map();
  function flat(word, seen) {
    const i = exact.get(word);
    if (i === undefined) return [word];
    const known = flats.get(i);
    if (known) return known;
    const cell = segCell(i);
    if (!cell || !cell[0]) return [word];
    if (seen && seen.includes(word)) return [word];
    const out = expand(cell[0].split(' '), (seen || []).concat(word));
    flats.set(i, out);
    return out;
  }
  function expand(items, seen) {
    const out = [];
    for (const x of items) {
      if (isForm(x) || isAffix(x) || x[0] === '^') out.push(x);
      else out.push(...flat(x, seen));
    }
    return out;
  }

  function load(text) {
    const cut = text.indexOf('\n#');
    lines = text.slice(0, cut).split('\n');
    const extra = text.slice(cut + 2).split('\n#');
    exact = new Map();
    lower = new Map();
    recipes = new Map();
    irregular = new Map();
    flats.clear();
    cache.clear();
    preferred = new Set(extra[0].split('\n').slice(1));
    stems = new Set((extra[1] || '').split('\n').slice(1));
    affixes = new Map((extra[2] || '').split('\n').slice(1).filter(Boolean).map((x) => [x, true]));
    roots = new Set();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const w = l.slice(0, l.indexOf('\t'));
      exact.set(w, i);
      const lo = w.toLowerCase();
      if (lo !== w) {
        const have = lower.get(lo);
        if (have) have.push(i); else lower.set(lo, [i]);
      }
      if (l.indexOf('(') > 0) {
        const e = readForms(l.slice(w.length + 1).split('\t', 1)[0], w).out;
        for (const k in e) for (const f of e[k]) {
          if (f === w || f.indexOf(' ') > 0) continue;
          const have = irregular.get(f);
          if (have) have.push([i, k.slice(1)]); else irregular.set(f, [[i, k.slice(1)]]);
        }
      }
    }
    words = lines.length;
    at = 0;
    return words;
  }

  function index(ms) {
    const until = Date.now() + ms;
    for (; at < lines.length; at++) {
      const i = at;
      if (!(i & 255) && Date.now() > until) return false;
      const cell = segCell(i);
      if (!cell) continue;
      const w = lines[i].slice(0, lines[i].indexOf('\t'));
      const options = cell[1] ? [cell[0], ...cell[1].split('|')] : [cell[0]];
      options.forEach((o, n) => {
        if (!o) return;
        const parts = n ? expand(o.split(' '), [w]) : flat(w);
        for (const p of parts) if (p[0] === '^') roots.add(p.slice(1));
        const key = keyOf(parts);
        const have = recipes.get(key);
        if (have === undefined) recipes.set(key, i);
        else if (typeof have === 'number') { if (have !== i) recipes.set(key, preferred.has(w) ? [i, have] : [have, i]); }
        else if (!have.includes(i)) preferred.has(w) ? have.unshift(i) : have.push(i);
      });
    }
    return true;
  }
  const finish = () => { if (at < lines.length) index(Infinity); };

  const posOf = (e, form) => form === 'er' || form === 'est' ? (e.forms['a' + form] ? 'a' : 'r') : FORMS[form].pos;

  function inflect(word, form, plural) {
    if (form === "'s") {
      if (plural) return [{ t: /s$/.test(word) ? word + "'" : word + "'s", pos: 'n' }];
      const i = exact.get(word);
      return i !== undefined && entry(i).all.includes('n') ? [{ t: word + "'s", pos: 'n' }] : [];
    }
    const i = exact.get(word);
    if (i === undefined) return [];
    const e = entry(i);
    const out = [];
    for (const c of FORMS[form].from) {
      for (const t of e.forms[c + form] || []) if (!out.some((o) => o.t === t)) out.push({ t, pos: c });
    }
    return out;
  }

  const wordPiece = (i, parts) => {
    const e = entry(i);
    return { k: 'word', t: e.t, pos: e.pos, parts: parts || flat(e.t) };
  };
  const formPiece = (f) => ({ k: 'form', t: FORMS[f].label, form: f, parts: ['+' + f] });
  const formedPiece = (base, form, t, pos, parts) => ({ k: 'word', t, pos, base, form, parts });
  const affixPiece = (id) => ({ k: id[0] === '-' ? (id.length > 1 && id[id.length - 1] === '-' ? 'infix' : 'suffix') : 'prefix', t: id, parts: [id] });

  function piece(id, origin, whole) {
    let p;
    if (isForm(id)) p = formPiece(id.slice(1));
    else if (isAffix(id)) p = affixPiece(id);
    else if (id[0] === '^') p = { k: 'root', t: id.slice(1), parts: [id] };
    else {
      const i = exact.get(id);
      p = i === undefined ? { k: 'root', t: id, parts: ['^' + id] } : wordPiece(i, [id]);
    }
    if (origin) { p.origin = origin; p.whole = whole; }
    return p;
  }

  const shared = (t, origin) => {
    let n = t.length;
    while (n && !origin.includes(t.slice(0, n))) n--;
    return n;
  };
  const pick = (options, a, b) => {
    const from = [a, b].filter((p) => p.origin);
    if (!from.length || options.length < 2) return options[0];
    const size = a.parts.length + b.parts.length;
    const score = (o) => Math.max(...from.map((p) => p.origin === o.t ? (p.whole === size ? 1e6 : -1) : shared(o.t, p.origin) - o.t.length / 100));
    return options.reduce((x, y) => score(y) > score(x) ? y : x);
  };
  const inherit = (p, a, b) => {
    const from = a.origin ? a : b;
    if (from.origin && from.origin !== p.t) { p.origin = from.origin; p.whole = from.whole; }
    return p;
  };

  const variantsOf = (p) => {
    const list = [p.parts];
    if (p.k === 'word' && !p.form) {
      const f = flat(p.t);
      if (keyOf(f) !== keyOf(p.parts)) list.push(f);
      if (p.parts.length > 1) list.push([p.t]);
    }
    return list;
  };

  function lookup(a, b) {
    const found = [];
    for (const x of variantsOf(a)) for (const y of variantsOf(b)) {
      const hit = recipes.get(keyOf(x) + ' ' + keyOf(y));
      if (hit === undefined) continue;
      for (const i of typeof hit === 'number' ? [hit] : hit) if (!found.includes(i)) found.push(i);
    }
    return found;
  }

  function attach(word, f) {
    const parts = word.parts.concat('+' + f.form);
    const lexeme = lookup(word, f).map((i) => wordPiece(i, parts));
    const plural = word.form === 'pl';
    const usable = word.k === 'word' && (!word.form || exact.has(word.t));
    const formed = plural && f.form !== "'s" ? [] : usable || plural
      ? inflect(word.t, f.form, plural).map((o) => formedPiece(word.t, f.form, o.t, o.pos, parts)) : [];
    const options = formed.concat(lexeme);
    if (!options.length) return null;
    return inherit(pick(options, word, f), word, f);
  }

  function join(a, b) {
    const parts = a.parts.concat(b.parts);
    const found = lookup(a, b).map((i) => wordPiece(i, parts));
    if (found.length) return inherit(pick(found, a, b), a, b);
    if (b.k === 'suffix' && FALLBACK[b.t] && a.k === 'word') {
      const formed = attach(a, formPiece(FALLBACK[b.t]));
      if (formed) return formed;
    }
    return null;
  }

  function stem(a, b) {
    const parts = a.parts.concat(b.parts);
    if (!stems.has(keyOf(parts))) return null;
    const show = parts.map((x) => bare(x).replace(/^[-+]|-$/g, '')).join('·');
    return inherit({ k: 'stem', t: show, parts }, a, b);
  }

  function merge(a, b) {
    finish();
    if (a.k === 'unknown' || b.k === 'unknown') return null;
    if (a.k === 'form' && b.k === 'form') return null;
    if (b.k === 'form') return attach(a, b) || stem(a, b);
    if (a.k === 'form') return attach(b, a) || stem(b, a);
    return join(a, b) || join(b, a) || stem(a, b) || stem(b, a);
  }

  const split = (p) => p.parts.length < 2 ? [] : p.parts.map((id) => p.k === 'stem' ? piece(id, p.origin, p.whole) : piece(id, p.t, p.parts.length));

  function others(p) {
    finish();
    if (p.k !== 'word') return [];
    const out = [];
    const add = (q) => { if (q.t !== p.t && !out.some((o) => o.t === q.t)) out.push(q); };
    if (p.form) inflect(p.base, p.form).forEach((o) => add(formedPiece(p.base, p.form, o.t, o.pos, p.parts)));
    const hit = p.parts.length > 1 ? recipes.get(keyOf(p.parts)) : undefined;
    if (hit !== undefined) for (const i of typeof hit === 'number' ? [hit] : hit) add(wordPiece(i, p.parts));
    return out;
  }

  function stripped(w) {
    const out = new Set();
    const add = (stem) => { if (stem) out.add(stem); };
    if (/s$/.test(w)) { add(w.slice(0, -1)); if (/es$/.test(w)) add(w.slice(0, -2)); if (/ies$/.test(w)) add(w.slice(0, -3) + 'y'); }
    for (const end of ['ing', 'ed', 'er', 'est']) {
      if (!w.endsWith(end) || w.length <= end.length + 1) continue;
      const s = w.slice(0, -end.length);
      add(s);
      add(s + 'e');
      if (s[s.length - 1] === s[s.length - 2]) add(s.slice(0, -1));
      if (end === 'ing' && /y$/.test(s)) add(s.slice(0, -1) + 'ie');
      if (end !== 'ing' && /i$/.test(s)) add(s.slice(0, -1) + 'y');
    }
    return out;
  }

  function formsOf(w) {
    const out = [];
    const add = (i, form) => {
      const e = entry(i);
      for (const o of inflect(e.t, form)) {
        if (o.t !== w || out.some((p) => p.base === e.t && (p.form === form || (p.form === 'ed' && form === 'en')))) continue;
        out.push(formedPiece(e.t, form, w, o.pos, flat(e.t).concat('+' + form)));
      }
    };
    const more = /^(more|most) (.+)$/.exec(w);
    if (more) {
      const i = exact.get(more[2]);
      if (i !== undefined) add(i, more[1] === 'more' ? 'er' : 'est');
      return out;
    }
    for (const [i, form] of irregular.get(w) || []) add(i, form);
    for (const s of stripped(w)) {
      const i = exact.get(s);
      if (i !== undefined) for (const f of ['pl', 's3', 'ing', 'ed', 'en', 'er', 'est']) add(i, f);
    }
    const owner = /^(.+?)('s|')$/.exec(w);
    if (owner) {
      const base = owner[1];
      if (owner[2] === "'s") inflect(base, "'s").forEach((o) => out.push(formedPiece(base, "'s", o.t, 'n', flat(base).concat("+'s"))));
      for (const p of formsOf(base)) {
        if (p.form !== 'pl') continue;
        const [o] = inflect(base, "'s", true);
        if (o.t === w) out.push(formedPiece(base, "'s", w, 'n', p.parts.concat("+'s")));
      }
    }
    return out;
  }

  function wordsFor(w) {
    const out = [];
    const i = exact.get(w);
    const formed = formsOf(w);
    if (i !== undefined) {
      const p = wordPiece(i);
      const twin = formed.findIndex((f) => keyOf(f.parts) === keyOf(p.parts));
      if (twin >= 0 && entry(i).formFirst) out.push(formed.splice(twin, 1)[0], ...formed);
      else {
        if (twin >= 0) formed.splice(twin, 1);
        out.push(p, ...formed);
      }
    } else out.push(...formed);
    return out;
  }

  function read(typed) {
    const w = typed.trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    if (!w) return [];
    const lo = w.toLowerCase();
    const out = [];
    const start = w[0] === '-' && w.length > 1;
    const end = w[w.length - 1] === '-' && w.length > 1;
    const core = lo.replace(/^-|-$/g, '');
    if (!start && !end) {
      out.push(...wordsFor(w));
      if (lo !== w) for (const p of wordsFor(lo)) if (!out.some((o) => o.t === p.t && keyOf(o.parts) === keyOf(p.parts))) out.push(p);
      if (!out.length) for (const i of lower.get(lo) || []) out.push(wordPiece(i));
      if (!out.length && lo !== w) for (const p of formsOf(w[0].toUpperCase() + lo.slice(1))) out.push(p);
      if (!out.length && lo === w) for (const p of formsOf(w[0].toUpperCase() + w.slice(1))) out.push(p);
    }
    if (!end) for (const f in FORMS) if (FORMS[f].typed.includes(core) || FORMS[f].label === lo) out.push(formPiece(f));
    if (!start && affixes.has(core + '-')) out.push(affixPiece(core + '-'));
    if (!end && affixes.has('-' + core)) out.push(affixPiece('-' + core));
    if (start && end && affixes.has(w)) out.push(affixPiece(w));
    if (!start && !end && roots.has(core)) out.push({ k: 'root', t: core, parts: ['^' + core] });
    return out.length ? out.slice(0, 8) : [{ k: 'unknown', t: w, parts: [w] }];
  }

  return {
    FORMS, RULE, VERB, load, index, read, merge, split, others, piece, inflect, flat, keyOf, formPiece, wordsFor, isForm, isAffix,
    get size() { return words; },
    word: (i) => lines[i].slice(0, lines[i].indexOf('\t')),
    entry, stems: () => stems, recipes: () => { finish(); return recipes; },
  };
})();

if (typeof module !== 'undefined') module.exports = Morph;
