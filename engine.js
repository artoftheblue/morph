const Morph = (() => {
  const FORMS = {
    pl: { label: '-s', from: 'n', pos: 'n', typed: ['s', 'es', 'plural', 'pluralize', 'pluralise', 'he/she'] },
    s3: { label: '-s', from: 'v', pos: 'v', typed: [] },
    ing: { label: '-ing', from: 'v', pos: 'v', typed: ['ing'] },
    ed: { label: '-ed', from: 'v', pos: 'v', typed: ['ed', 'd', 'past'] },
    en: { label: '-en', from: 'v', pos: 'v', typed: ['en', 'ed', 'participle'] },
    er: { label: '-er', from: 'ar', pos: '', typed: ['er', 'more', 'comparative'] },
    est: { label: '-est', from: 'ar', pos: '', typed: ['est', 'most', 'superlative'] },
    "'s": { label: "'s", from: 'n', pos: 'n', typed: ["'s", "'", 'possessive'] },
  };
  const FALLBACK = { '-er': 'er', '-en': 'en' };
  const TWIN = { pl: 's3', s3: 'pl' };
  const WHOLE_SUFFIX = new Map([['ification', ['ific', 'at', 'ion']], ['fication', ['fic', 'at', 'ion']]]);
  const SPELLINGS = new Map(`in: im il ir|co: con com col cor|a: an|ad: ac af ag al an ap ar as at|sub: suc suf sug sup sur sus|ob: oc of op|ex: e ef ec|dis: di dif|en: em|syn: sym syl sys|ab: abs|trans: tran tra
    |epi: ep|hypo: hyp|apo: ap|para: par|meta: met|anti: ant|cata: cat|mono: mon|homo: hom|iso: is|micro: micr|auto: aut|pseudo: pseud|proto: prot|penta: pent|hexa: hex|hepta: hept|octo: octa oct|tetra: tetr|deca: dec|quadri: quadru quadr`
    .split('|').map((l) => l.trim().split(':')).map(([id, all]) => [id + '-', all.trim().split(' ').map((x) => x + '-')]));
  const APART = new Set(['e-', 'di-', 'al-', 'sur-']), MEANT = new Map();
  for (const [id, all] of SPELLINGS) for (const x of all) MEANT.set(x, [...MEANT.get(x) || [], id]);
  const VARIANT = new Map([...MEANT].filter(([x]) => !APART.has(x)).map(([x, ids]) => [x, ids[0]]));
  const HIDDEN = { 'ad-': ['a'], 'ab-': ['a'], 'ob-': ['o'], 'sub-': ['su'], 'en-': ['im'], 'apo-': ['aph'], 'cata-': ['kata', 'cath'], 'deca-': ['deka'] };
  const ALLOMORPH = { '-ify': ['ifi', 'ific'], '-fy': ['fi', 'fic'], '-able': ['abil'], '-ible': ['ibil'] };
  for (const [id, all] of SPELLINGS) ALLOMORPH[id] = [...all.map((x) => x.slice(0, -1)), ...HIDDEN[id] || []];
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

  let words, at, lines, length = 0, print = 0, capitals = null, store = null, book = null, lower, recipes, preferred, irregular, stems, affixes, roots, bases, keys, uses, aliases = new Map(), faint = new Map();
  const cache = new Map();
  let spaced = false, scanned = 0;
  const apt = (i) => spaced || !lines[i].slice(0, lines[i].indexOf('\t')).includes(' ');

  const first = (rows, w) => {
    let lo = 0, hi = rows.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (rows[mid] < w) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const rowOf = (rows, w) => { const n = first(rows, w); return n < rows.length && rows[n].startsWith(w) && rows[n][w.length] === '\t' ? n : undefined; };
  const exact = { get: (w) => book ? book.get(w) : rowOf(lines, w), has: (w) => exact.get(w) !== undefined };
  const isAffix = (id) => id[0] === '-' || id[id.length - 1] === '-';
  const isForm = (id) => id[0] === '+';
  const bare = (id) => id[0] === '^' || id[0] === '?' ? id.slice(1) : aliases.get(id) || id;
  const atoms = (id) => bare(id).split(' ');
  const keyOf = (parts) => parts.map(bare).join(' ');
  const dry = (parts) => parts.filter((x) => !isForm(x)), LINKS = new Set(['-o-', '-i-', '-a-', '-s-']);
  const core = (parts) => keyOf(parts).split(' ').filter((x) => !isForm(x) && !LINKS.has(x)).join(' ');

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

  function load(text, later) {
    const cut = text.indexOf('\n#');
    lines = text.slice(0, cut).split('\n');
    const extra = text.slice(cut + 2).split('\n#');
    lower = new Map();
    capitals = store = book = null;
    length = text.length;
    print = 0;
    for (let i = 0; i < length; i += 97) print = Math.imul(print ^ text.charCodeAt(i), 16777619) >>> 0;
    recipes = new Map();
    eased = new Map();
    irregular = new Map();
    keys = [];
    uses = new Map();
    flats.clear();
    cache.clear();
    preferred = new Set(extra[0].split('\n').slice(1));
    stems = new Set((extra[1] || '').split('\n').slice(1));
    affixes = new Map((extra[2] || '').split('\n').slice(1).filter(Boolean).map((x) => [x, true]));
    aliases = new Map([['-ation', '-at- -ion'], ...VARIANT, ...(extra[4] || '').split('\n').slice(1).filter(Boolean).map((x) => x.split('\t'))]);
    faint = new Map((extra[5] || '').split('\n').slice(1).filter(Boolean).map((x) => x.split('\t')));
    bases = new Map((extra[3] || '').split('\n').slice(1).filter(Boolean).map((x) => x.split('\t')));
    roots = new Set();
    words = lines.length;
    at = scanned = 0;
    if (!later) scan(Infinity);
    return words;
  }
  function scan(ms) {
    if (!book) book = new Map();
    const until = Date.now() + ms;
    for (; scanned < lines.length; scanned++) {
      const i = scanned;
      if (!(i & 511) && Date.now() > until) return false;
      const l = lines[i];
      const w = l.slice(0, l.indexOf('\t'));
      book.set(w, i);
      const lo = w.toLowerCase();
      if (lo !== w) {
        const have = lower.get(lo);
        if (have) have.push(i); else lower.set(lo, [i]);
      }
      if (l.indexOf('(') > 0) {
        const e = readForms(l.slice(w.length + 1).split('\t', 1)[0], w).out;
        for (const k in e) for (const f of e[k]) {
          if (f === w || /^(?:more|most) /.test(f)) continue;
          const have = irregular.get(f);
          if (have) have.push([i, k.slice(1)]); else irregular.set(f, [[i, k.slice(1)]]);
        }
      }
    }
    return true;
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
        const list = (key) => {
          const k = keys.push(key) - 1;
          for (const x of key.split(' ')) {
            const list = uses.get(x);
            if (!list) uses.set(x, [k]); else if (list[list.length - 1] !== k) list.push(k);
          }
        };
        const short = core(parts);
        if (short !== key && short.includes(' ')) {
          const known = eased.get(short);
          if (!known) { eased.set(short, [i]); if (!recipes.has(short)) list(short); } else if (!known.includes(i)) preferred.has(w) ? known.unshift(i) : known.push(i);
        }
        if (have === undefined) {
          recipes.set(key, i);
          list(key);
        }
        else if (typeof have === 'number') { if (have !== i) recipes.set(key, preferred.has(w) ? [i, have] : [have, i]); }
        else if (!have.includes(i)) preferred.has(w) ? have.unshift(i) : have.push(i);
      });
    }
    return true;
  }

  const listOf = (hit) => hit === undefined ? [] : typeof hit === 'number' ? [hit] : hit;
  const keyAt = (n) => store ? store.key(n) : keys[n];
  const hitsAt = (n) => store ? store.recipes(n) || store.eased(n) || [] : listOf(recipes.get(keys[n]) ?? eased.get(keys[n]));
  const solid = (n) => store ? !!store.recipes(n) : recipes.has(keys[n]);

  function pack() {
    index(Infinity);
    const counts = new Map(), out = [], put = (n) => { while (n > 127) { out.push(n & 127 | 128); n >>>= 7; } out.push(n); }, zig = (n) => put(n < 0 ? -n * 2 - 1 : n * 2);
    for (const k of keys) for (const x of k.split(' ')) counts.set(x, (counts.get(x) || 0) + 1);
    const names = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([x]) => x), ids = new Map(names.map((x, i) => [x, i]));
    put(keys.length);
    put([...counts.values()].reduce((a, b) => a + b, 0));
    for (const k of keys) { const own = k.split(' '); put(own.length); for (const x of own) put(ids.get(x)); }
    for (const from of [recipes, eased]) {
      let last = 0;
      const rows = keys.map((k) => listOf(from.get(k)));
      put(rows.reduce((n, hits) => n + hits.length, 0));
      for (const hits of rows) { put(hits.length); for (const i of hits) { zig(i - last); last = i; } }
    }
    const caps = [];
    for (const list of lower.values()) caps.push(...list);
    caps.sort((a, b) => a - b);
    put(caps.length);
    caps.forEach((n, i) => put(i ? n - caps[i - 1] : n));
    const odd = [...irregular].map(([w, list]) => w + '\t' + list.map(([i, form]) => i + ' ' + form).join('|')).sort();
    const text = new TextEncoder().encode([names.map((x) => roots.has(x) ? '^' + x : x).join('\n'), odd.join('\n')].join('\f'));
    const file = new Uint8Array(16 + text.length + out.length);
    new Uint32Array(file.buffer, 0, 4).set([0x3158504d, length, print, text.length]);
    file.set(text, 16);
    file.set(out, 16 + text.length);
    return file;
  }
  function adopt(buffer) {
    const head = buffer && buffer.byteLength > 16 ? new Uint32Array(buffer, 0, 4) : [];
    if (head[0] !== 0x3158504d || head[1] !== length || head[2] !== print) return false;
    const [marked, odd] = new TextDecoder().decode(new Uint8Array(buffer, 16, head[3])).split('\f'), bytes = new Uint8Array(buffer, 16 + head[3]);
    let spot = 0;
    const take = () => { let n = 0, shift = 0, b; do { b = bytes[spot++]; n |= (b & 127) << shift; shift += 7; } while (b > 127); return n; }, zag = () => { const n = take(); return n & 1 ? -(n + 1) / 2 : n / 2; };
    const names = marked.split('\n'), ids = new Map(), bound = new Set();
    names.forEach((x, i) => { if (x[0] === '^') { names[i] = x.slice(1); bound.add(names[i]); } ids.set(names[i], i); });
    const count = take(), from = new Uint32Array(count + 1), atomsOf = new Uint32Array(take()), size = 2 ** Math.ceil(Math.log2(count * 2)), table = new Int32Array(size).fill(-1), tally = new Uint32Array(names.length + 1);
    let end = 0;
    const mix = (h, x) => Math.imul(h ^ x, 2654435761) ^ (h >>> 13);
    for (let n = 0; n < count; n++) {
      let h = 7;
      for (let k = take(); k; k--) { const x = take(); atomsOf[end++] = x; tally[x + 1]++; h = mix(h, x); }
      from[n + 1] = end;
      h = (h ^ h >>> 15) & size - 1;
      while (table[h] >= 0) h = h + 1 & size - 1;
      table[h] = n;
    }
    for (let x = 0; x < names.length; x++) tally[x + 1] += tally[x];
    const places = new Uint32Array(end), next = tally.slice(), fill = new Uint32Array(names.length);
    for (let n = 0; n < count; n++) for (let k = from[n]; k < from[n + 1]; k++) { const x = atomsOf[k]; if (fill[x] !== n + 1) { fill[x] = n + 1; places[next[x]++] = n; } }
    const hits = () => {
      const all = new Uint32Array(take()), start = new Uint32Array(count + 1);
      let last = 0, n = 0;
      for (let row = 0; row < count; row++) { for (let k = take(); k; k--) all[n++] = last += zag(); start[row + 1] = n; }
      return (row) => row < 0 || start[row] === start[row + 1] ? undefined : Array.from(all.subarray(start[row], start[row + 1]));
    };
    const whole = hits(), soft = hits();
    capitals = new Uint32Array(take());
    for (let i = 0, last = 0; i < capitals.length; i++) capitals[i] = last += take();
    const locate = (key) => {
      const own = [];
      let h = 7;
      for (const x of key.split(' ')) { const id = ids.get(x); if (id === undefined) return -1; own.push(id); h = mix(h, id); }
      h = (h ^ h >>> 15) & size - 1;
      for (let n; (n = table[h]) >= 0; h = h + 1 & size - 1) if (from[n + 1] - from[n] === own.length && own.every((x, k) => atomsOf[from[n] + k] === x)) return n;
      return -1;
    };
    const lookup = (of) => ({ get: (key) => of(locate(key)), has: (key) => !!of(locate(key)) });
    store = { recipes: whole, eased: soft, key: (n) => { let key = names[atomsOf[from[n]]]; for (let k = from[n] + 1; k < from[n + 1]; k++) key += ' ' + names[atomsOf[k]]; return key; } };
    recipes = lookup(whole);
    eased = lookup(soft);
    uses = { get: (x) => { const id = ids.get(x); return id === undefined ? undefined : places.subarray(tally[id], next[id]); }, has: (x) => ids.has(x) };
    roots = bound;
    const rows = odd.split('\n');
    irregular = { get: (w) => { const n = rowOf(rows, w); return n === undefined ? undefined : rows[n].slice(w.length + 1).split('|').map((x) => { const [i, form] = x.split(' '); return [+i, form]; }); } };
    at = scanned = lines.length;
    return true;
  }
  const shout = (lo) => {
    if (capitals) { for (const i of capitals) { const l = lines[i], w = l.slice(0, l.indexOf('\t')).toLowerCase(), have = lower.get(w); if (have) have.push(i); else lower.set(w, [i]); } capitals = null; }
    return lower.get(lo) || [];
  };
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

  const LIKELY = new Map(Object.entries({
    v: '-er -or -ar -able -ible -ability -ibility -ment -ion -tion -sion -ition -ation -ive -ative -ance -ence -ancy -ency -ant -ent -ee -ure +ing +ed +en +s3',
    a: '-ness -ity -ly -en -th -ety -ty +er +est', an: '-dom',
    n: "-ful -less -ous -ious -eous -y -ey -ie -ish -like -hood -ship -ic -ical -ian -an -ean -ese -ette -let -ling -ess -eer -ster -ist -wise -ward -wards -some -ology -logy +pl +'s",
    nv: '-age -ery -al', na: '-ize -ise -ify -ism -ization -isation',
  }).flatMap(([order, ids]) => ids.split(' ').map((id) => [id, order])));
  const MAKERS = new Set(['en-', 'em-', 'be-']), PARTICLES = new Set('up down out off in over away back through'.split(' '));
  const likely = (p, order, sure) => {
    const all = p.k === 'word' && !p.form && exact.has(p.t) ? entry(exact.get(p.t)).all : [], unusual = faint.get(p.t) || '';
    const pos = [...order || ''].find((c) => all.includes(c) && (sure || !unusual.includes(c)));
    return pos && pos !== p.pos ? { ...p, pos } : p;
  };
  function settled(p, parts, from, to, whole) {
    const next = parts[to], before = from ? parts[from - 1] : '';
    if (next === '-er' && 'ar'.includes(whole.pos)) return likely(p, 'ar');
    if (next && role(next) !== 'root') return likely(p, MAKERS.has(before) ? 'na' : LIKELY.get(next), isForm(next));
    if (next) return PARTICLES.has(next) ? likely(p, 'v') : !from && p.pos === 'r' && 'na'.includes(whole.pos) ? likely(p, 'na') : p;
    if (!from || whole.k !== 'word' || whole.form) return p;
    if (MAKERS.has(before)) return likely(p, 'na');
    return role(before) === 'prefix' || 'nv'.includes(whole.pos) && 'nva'.includes(p.pos) ? likely(p, whole.pos) : p;
  }
  function trimmed(id, text, before, after) {
    const own = id.slice(1), now = text.toLowerCase(), was = own.toLowerCase();
    if (!now || now === was) return own;
    const back = was.startsWith(now) ? was.slice(now.length) : '', front = was.endsWith(now) ? was.slice(0, -now.length) : '';
    const plainly = (x) => (x || '').toLowerCase().replace(/^[\s-]|[\s-]$/g, '');
    if (back && back !== 'e' && now.length > 2 && (back.length > 1 || VOWEL.test(back)) && (plainly(after).startsWith(back) || back.startsWith(plainly(after)) && plainly(after))) return own.slice(0, now.length);
    if (front && now.length > 2 && (front.length > 1 || VOWEL.test(front)) && plainly(before).endsWith(front)) return own.slice(-now.length);
    return own;
  }
  function lettered(p, segs) {
    const by = new Map(segs.map((s, i) => [s.part, i]));
    return p.parts.map((id, i) => {
      const n = by.get(i);
      return id[0] === '^' && n !== undefined ? trimmed(id, segs[n].text, n ? segs[n - 1].text : '', n < segs.length - 1 ? segs[n + 1].text : '') : null;
    });
  }

  function piece(id, origin, whole) {
    let p;
    id = VARIANT.get(id) || id;
    if (isForm(id)) p = formPiece(id.slice(1));
    else if (isAffix(id)) p = affixPiece(id);
    else if (id[0] === '^') p = { k: 'root', t: id.slice(1), parts: [id] };
    else if (id[0] === '?') p = { k: 'unknown', t: id.slice(1), parts: [id] };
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
    const told = [a, b].find((p) => p.k === 'prefix' && p.t !== p.parts[0]), lead = told && told.t.slice(0, -1), kept = told ? options.filter((o) => o.t.toLowerCase().includes(lead)) : [];
    if (kept.length) options = kept;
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
      for (const i of typeof hit === 'number' ? [hit] : hit) if (!found.includes(i) && apt(i)) found.push(i);
    }
    return found;
  }

  function lookalikes(p) {
    if (p.parts.length > 1 || p.k === 'form' || p.k === 'unknown') return [];
    const id = p.parts[0], core = id.replace(/^[\^-]|-$/g, '');
    return [isAffix(id) ? '^' + core : null, core + '-', '-' + core, id.startsWith('-o') && !id.endsWith('-') ? '-' + core.slice(1) : null]
      .filter((x) => x && x !== id && x.length > 2 && atoms(x).every((y) => uses.has(y))).map((x) => [x]);
  }
  function stretchJoin(a, b) {
    const found = [];
    const forA = lookalikes(a), forB = lookalikes(b);
    for (const [xs, ys] of [[forA, variantsOf(b)], [variantsOf(a), forB], [forA, forB]]) for (const x of xs) for (const y of ys) {
      const parts = x.concat(y), hit = recipes.get(keyOf(parts));
      if (hit !== undefined) for (const i of typeof hit === 'number' ? [hit] : hit) {
        if (!apt(i)) continue;
        const own = [flat(entry(i).t), ...entry(i).alts.map((o) => expand(o, [entry(i).t]))].find((o) => keyOf(o) === keyOf(parts)) || parts;
        if (!found.some((q) => q.t === entry(i).t)) found.push(wordPiece(i, own));
      }
    }
    return found.length ? inherit(pick(found, a, b), a, b) : null;
  }

  function attach(word, f) {
    const plural = word.form === 'pl';
    const usable = word.k === 'word' && (!word.form || exact.has(word.t));
    const own = f.form, twin = TWIN[own];
    const forms = !twin ? [own] : f.origin ? [own, twin] : word.pos === 'v' ? ['s3', 'pl'] : ['pl', 's3'];
    const suffix = Object.keys(FALLBACK).find((x) => FALLBACK[x] === own);
    const derive = () => suffix && word.k !== 'stem' ? join(word, affixPiece(suffix), true) : null;
    if (suffix && !f.origin && word.k === 'word' && !FORMS[own].from.includes(word.pos)) { const made = derive(); if (made) return made; }
    const options = [];
    for (const form of forms) {
      const parts = word.parts.concat('+' + form);
      const formed = plural && form !== "'s" ? [] : usable || plural
        ? inflect(word.t, form, plural).map((o) => formedPiece(word.t, form, o.t, o.pos, parts)) : [];
      for (const o of formed.concat(lookup(word, formPiece(form)).map((i) => wordPiece(i, parts)))) if (!options.some((x) => x.t === o.t)) options.push(o);
    }
    if (options.length) return inherit(pick(options, word, f), word, f);
    return derive();
  }

  const options = (i) => { const t = entry(i).t; return [flat(t), ...entry(i).alts.map((o) => expand(o, [t]))]; };
  const formed = (i, parts) => { const own = flat(entry(i).t); return own.length > parts.length && core(own) === core(parts) ? own : parts; };
  function ease(a, b) {
    if (a.k === 'form' || b.k === 'form') return null;
    const found = [];
    for (const x of variantsOf(a)) for (const y of variantsOf(b)) {
      const l = core(x), r = core(y);
      if (!l || !r) continue;
      const key = l + ' ' + r, same = key === keyOf(x) + ' ' + keyOf(y), hit = same ? undefined : recipes.get(key);
      for (const i of [...(hit === undefined ? [] : typeof hit === 'number' ? [hit] : hit), ...(eased.get(key) || [])]) {
        if (apt(i) && !found.some((q) => q.t === entry(i).t)) found.push(wordPiece(i, options(i).find((o) => core(o) === key) || key.split(' ')));
      }
    }
    return found.length ? inherit(pick(found, a, b), a, b) : null;
  }

  function join(a, b, strict) {
    const parts = a.parts.concat(b.parts);
    const found = lookup(a, b).map((i) => wordPiece(i, formed(i, parts)));
    if (found.length) return inherit(pick(found, a, b), a, b);
    if (!strict && b.k === 'suffix' && FALLBACK[b.t] && a.k === 'word') {
      const formed = attach(a, formPiece(FALLBACK[b.t]));
      if (formed) return formed;
    }
    if (isForm(b.parts[b.parts.length - 1])) {
      const whole = composed(parts);
      if (whole.length) return inherit(pick(whole, a, b), a, b);
    }
    return null;
  }

  const opens = (id) => { const r = role(id); return r === 'suffix' || r === 'form'; };
  const stemPiece = (parts, slices) => ({
    k: 'stem', parts, slices,
    t: (opens(parts[0]) || role(parts[0]) === 'infix' ? '-' : '') + slices.join('').replace(/^-|-$/g, '') + (['prefix', 'infix'].includes(role(parts[parts.length - 1])) ? '-' : ''),
  });
  function slicesOf(p) {
    if (p.slices) return p.slices.slice();
    const segs = segments(p), n = p.parts.length, front = n > 1 && segs[0].part === n - 1;
    return segs.slice().sort((x, y) => x.part - y.part).map((q) => q.role === 'form' && (n < 2 || front) ? ENDINGS[q.id.slice(1)][0] : q.role === 'root' || q.role === 'unknown' || q.role === 'form' ? q.text : q.text.replace(/^-|-$/g, ''));
  }
  function stem(a, b) {
    const parts = a.parts.concat(b.parts);
    if (!stems.has(keyOf(parts))) return null;
    const left = slicesOf(a);
    if (b.parts[0] === '-at-') left.push(left.pop().replace(/fy$/, 'fic'));
    return inherit(stemPiece(parts, left.concat(slicesOf(b))), a, b);
  }

  function soften(left, right, id) {
    const text = left.join('');
    if (id === '-at-' && /fy$/.test(text)) return [text.replace(/y$/, 'ic'), right];
    if (isForm(id) && RULE[id.slice(1)]) {
      const form = id.slice(1), whole = RULE[form](text), end = form === 'pl' || form === 's3' ? (whole === text + 's' && !/e$/.test(text) ? 's' : 'es') : form === 'en' ? 'ed' : form;
      return [whole.slice(0, -end.length), end];
    }
    if (/^[aeiou]/.test(right)) {
      if (/[^aeiou]y$/.test(text)) return [text.slice(0, -1) + (right[0] === 'i' ? '' : 'i'), right];
      if (/[^eoy]e$/.test(text)) return [text.slice(0, -1), right];
      if (doubles(text) && /^(er|ery|or|able|y|ie|ish|en|age)$/.test(right)) return [text + text[text.length - 1], right];
    } else if (/^[a-z]/.test(right) && /[^aeiou]y$/.test(text) && text.length > 3) return [text.slice(0, -1) + 'i', right];
    return [text, right];
  }
  function weld(a, b) {
    const starts = (p) => opens(p.parts[0]), ends = (p) => role(p.parts[p.parts.length - 1]) === 'prefix';
    if (starts(a) && !starts(b) || !starts(b) && ends(b) && !ends(a)) [a, b] = [b, a];
    const parts = a.parts.concat(b.parts), left = slicesOf(a), right = slicesOf(b);
    if (starts(b) && !ends(a)) {
      const [text, first] = soften(left, right[0], b.parts[0]), last = left.length - 1, before = left.slice(0, last).join('').length;
      if (text.length > before) { left[last] = text.slice(before); right[0] = first; }
    }
    return inherit(stemPiece(parts, left.concat(right)), a, b);
  }

  function leads(parts) {
    finish();
    const key = keyOf(parts), atoms = key.split(' ');
    const lists = atoms.map((x) => uses.get(x));
    if (lists.some((l) => !l)) return false;
    const inside = ' ' + key + ' ';
    return lists.reduce((a, b) => b.length < a.length ? b : a).some((n) => (' ' + keyAt(n) + ' ').includes(inside));
  }

  function partners(p, longer) {
    finish();
    const found = new Map();
    const add = (side, rest, n) => {
      const hit = hitsAt(n).filter(apt), key = side + rest, have = found.get(key) || { side, rest, hits: [], soft: true };
      if (solid(n)) have.soft = false;
      if (!hit.length) return;
      for (const i of hit) have.hits.push([i, n]);
      found.set(key, have);
    };
    const bases = p.parts.some(isForm) ? [dry(p.parts)].filter((x) => x.length) : [];
    for (const own of new Set([...variantsOf(p), ...lookalikes(p), ...bases].map(keyOf))) {
      const lists = own.split(' ').map((x) => uses.get(x));
      if (lists.some((l) => !l)) continue;
      for (const n of lists.reduce((a, b) => b.length < a.length ? b : a)) {
        const key = keyAt(n);
        if (key.length <= own.length) continue;
        if (key.startsWith(own + ' ')) add('>', key.slice(own.length + 1), n);
        if (key.endsWith(' ' + own)) add('<', key.slice(0, -own.length - 1), n);
        if (!longer) continue;
        const from = (' ' + key + ' ').indexOf(' ' + own + ' ');
        if (from <= 0 || from + own.length >= key.length) continue;
        add(']', key.slice(from + own.length + 1).split(' ', 1)[0], n);
        add('[', key.slice(0, from - 1).split(' ').pop(), n);
      }
    }
    return [...found.values()];
  }
  function partner(side, rest, i, n) {
    const key = keyAt(n), w = entry(i).t, size = (list) => list.join(' ').split(' ').length;
    const parts = [flat(w), ...entry(i).alts.map((a) => expand(a, [w]))].find((x) => keyOf(x) === key);
    const total = size([key]), wanted = size([rest]);
    if (parts && (side === '>' || side === '<')) {
      const edge = side === '>' ? total - wanted : wanted;
      for (let k = 1, from = 0; k < parts.length; k++) {
        from += size([bare(parts[k - 1])]);
        if (from !== edge) continue;
        const own = side === '>' ? parts.slice(k) : parts.slice(0, k);
        return own.length === 1 ? piece(own[0]) : cut({ k: 'word', t: w, parts }, k)[side === '>' ? 1 : 0];
      }
    }
    if (rest.includes(' ')) { const whole = [...aliases].find(([, to]) => to === rest); return whole ? affixPiece(whole[0]) : null; }
    return piece(parts && parts.includes('^' + rest) ? '^' + rest : rest);
  }

  function composed(parts) {
    const out = [];
    const last = parts[parts.length - 1];
    if (isForm(last)) {
      const form = last.slice(1), base = parts.slice(0, -1);
      const single = base.length === 1 ? piece(base[0]) : null;
      const bases = single ? (single.k === 'word' ? [single] : []) : base.length ? composed(base) : [];
      for (const b of bases) {
        const plural = b.form === 'pl';
        if (plural && form !== "'s" || b.form && !plural && !exact.has(b.t)) continue;
        for (const o of inflect(b.t, form, plural)) out.push(formedPiece(b.t, form, o.t, o.pos, parts));
      }
    }
    const hit = recipes.get(keyOf(parts));
    if (hit !== undefined) for (const i of typeof hit === 'number' ? [hit] : hit) out.push(wordPiece(i, parts));
    return out;
  }

  const DISTANCE = [];
  function distance(a, b) {
    const n = b.length;
    for (let j = 0; j <= n; j++) DISTANCE[j] = j;
    for (let i = 1; i <= a.length; i++) {
      let diagonal = DISTANCE[0];
      DISTANCE[0] = i;
      for (let j = 1; j <= n; j++) {
        const up = DISTANCE[j];
        DISTANCE[j] = Math.min(up + 1, DISTANCE[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
        diagonal = up;
      }
    }
    return DISTANCE[n];
  }

  const ENDINGS = {
    pl: ['s', 'es', 'i', 'a', 'ae', 'e', 'en', 'im'], s3: ['s', 'es'], ing: ['ing'], ed: ['ed', 'd', 't'], en: ['en', 'n', 'ne', 'ed', 'd', 't'],
    er: ['er', 'r'], est: ['est', 'st'], "'s": ["'s", "'"],
  };
  const role = (id) => isForm(id) ? 'form' : id[0] === '?' ? 'unknown' : id[0] === '-' ? (id.length > 1 && id[id.length - 1] === '-' ? 'infix' : 'suffix') : id[id.length - 1] === '-' ? 'prefix' : 'root';
  const plain = (s) => s.toLowerCase().replace(/[\s-]/g, '');

  function align(text, parts, fused) {
    const n = parts.length, L = text.length;
    const want = parts.map((x) => [plain(bare(x)), ...(ALLOMORPH[x] || [])]);
    const cost = (i, from, to) => {
      const slice = plain(text.slice(from, to));
      if (isForm(parts[i])) {
        if (from === to) return 0.9;
        if (fused && i === n - 1) return 99;
        const ends = ENDINGS[parts[i].slice(1)];
        if (ends.includes(slice)) return slice.length < 3 && from && text[from - 1] === 'e' && ends.includes('e' + slice) ? 1.4 : 0;
        return 0.5 + Math.min(...ends.map((e) => distance(slice, e)));
      }
      if (from === to) return 6;
      const own = want[i][0];
      if (role(parts[i]) === 'prefix' && slice !== own && (want[i].includes(slice) || slice.length === own.length + 1 && slice.startsWith(own) && slice[own.length] === plain(text[to] || '') && !VOWEL.test(slice[own.length]))) return 0.05;
      return Math.min(...want[i].map((w) => distance(slice, w))) * (isAffix(parts[i]) ? 1.3 : 1) + (from && (text[from] === '-' || text[from] === ' ') ? 0.1 : 0) + (from && !isAffix(parts[i]) && slice[0] !== own[0] ? 0.35 : 0);
    };
    let row = new Array(L + 1).fill(Infinity);
    row[0] = 0;
    const back = [];
    for (let i = 0; i < n; i++) {
      const next = new Array(L + 1).fill(Infinity), from = new Array(L + 1).fill(0);
      for (let to = 0; to <= L; to++) for (let f = 0; f <= to; f++) {
        if (row[f] === Infinity || (i === n - 1 && to !== L)) continue;
        const c = row[f] + cost(i, f, to);
        if (c < next[to]) { next[to] = c; from[to] = f; }
      }
      row = next;
      back.push(from);
    }
    const cuts = [L];
    for (let i = n - 1, at = L; i >= 0; i--) { at = back[i][at]; cuts.unshift(at); }
    return parts.map((id, i) => ({ part: i, id, role: role(id), text: text.slice(cuts[i], cuts[i + 1]) }));
  }

  const aligned = new Map();
  function segments(p) {
    const n = p.parts.length;
    if (p.slices) return p.parts.map((id, i) => ({ part: i, id, role: role(id), text: p.slices[i] }));
    if (n < 2) return [{ part: 0, id: p.parts[0], role: p.k, text: p.t }];
    const key = p.t + '\t' + p.parts.join(' ');
    const known = aligned.get(key);
    if (known) return known;
    const last = p.parts[n - 1], base = p.parts.slice(0, -1);
    const more = (last === '+er' || last === '+est') && /^(more|most) /.exec(p.t);
    const owner = last === "+'s" && /('s|')$/.exec(p.t);
    const rest = (text) => base.length > 1 ? segments({ t: text, parts: base }) : [{ part: 0, id: base[0], role: role(base[0]), text }];
    let out;
    if (more) out = [{ part: n - 1, id: last, role: 'form', text: more[0] }, ...rest(p.t.slice(more[0].length))];
    else if (owner) out = [...rest(p.t.slice(0, -owner[0].length)), { part: n - 1, id: last, role: 'form', text: owner[0] }];
    else {
      out = align(p.t, p.parts);
      const end = out[n - 1], stemmed = out[n - 2];
      if (end.role === 'form' && end.text && end.id !== '+ing' && stemmed.role === 'root') {
        const target = plain(bare(stemmed.id));
        if (p.base === p.t || distance(plain(stemmed.text), target) / target.length > 0.5) out = align(p.t, p.parts, true);
      }
    }
    if (aligned.size > 3000) aligned.clear();
    aligned.set(key, out);
    return out;
  }

  function cut(p, at) {
    finish();
    const segs = segments(p), n = p.parts.length;
    const front = segs[0].part === n - 1;
    const hint = { origin: p.k === 'stem' ? p.origin : p.t, whole: p.k === 'stem' ? p.whole : n };
    const text = new Map(segs.map((s) => [s.part, s.text])), letters = lettered(p, segs);
    const side = (from, to) => settled(half(from, to), p.parts, from, to, p);
    const half = (from, to) => {
      const parts = p.parts.slice(from, to);
      if (parts.length === 1) return spelt(piece(parts[0], hint.origin, hint.whole), letters[from]);
      const options = composed(parts);
      if (options.length) {
        const q = pick(options, { parts, ...hint }, { parts: [] });
        if (q.t !== hint.origin) Object.assign(q, hint);
        return q;
      }
      return { ...stemPiece(parts, parts.map((_, i) => text.get(from + i) || '')), ...hint };
    };
    if (!front) return [side(0, at), side(at, n)];
    if (at === 1) return [side(n - 1, n), side(0, n - 1)];
    return [side(n - 1, n), side(0, at - 1), side(at - 1, n - 1)];
  }

  function real(a, b) {
    if (a.k === 'unknown' || b.k === 'unknown') return null;
    if (a.k === 'form' && b.k === 'form') return null;
    if (b.k === 'form') return attach(a, b) || stem(a, b);
    if (a.k === 'form') return attach(b, a) || stem(b, a);
    return join(a, b) || join(b, a) || ease(a, b) || ease(b, a) || stem(a, b) || stem(b, a) || stretchJoin(a, b) || stretchJoin(b, a);
  }
  function merge(a, b, loose) {
    finish();
    return real(a, b) || (loose ? weld(a, b) : null);
  }

  function renew(p) {
    finish();
    if (p.k === 'form') return formPiece(p.form);
    if (p.k === 'unknown') return { k: 'unknown', t: p.t, parts: ['?' + p.t] };
    if (p.k === 'stem') return p;
    if (p.k === 'prefix') { const q = piece(p.parts[0]); return (SPELLINGS.get(q.t) || []).includes(p.t) ? { ...q, t: p.t } : q; }
    if (p.k !== 'word') { const q = piece(p.parts[0]); return q.k === 'root' && p.t && q.t !== p.t && (q.t.startsWith(p.t) || q.t.endsWith(p.t)) ? { ...q, t: p.t } : q; }
    if (p.parts.length === 1 && p.parts[0] === p.t && exact.has(p.t) || composed(p.parts).some((q) => q.t === p.t)) return p;
    return wordsFor(p.t)[0] || p;
  }

  const spelt = (q, t) => t && q.k === 'root' && t !== q.t ? { ...q, t } : q;
  function split(p) {
    if (p.parts.length < 2) return [];
    const letters = lettered(p, segments(p)), hint = p.k === 'stem' ? [p.origin, p.whole] : [p.t, p.parts.length];
    return p.parts.map((id, i) => settled(spelt(piece(id, ...hint), letters[i]), p.parts, i, i + 1, p));
  }

  function senses(p) {
    if (p.k === 'prefix') return SPELLINGS.has(p.parts[0]) ? [p.parts[0], ...SPELLINGS.get(p.parts[0])].map((t) => t === p.t ? p : { ...p, t }) : [];
    if (p.k === 'form' || p.k === 'suffix') {
      const out = Object.keys(FORMS).filter((f) => FORMS[f].label === p.t).map(formPiece);
      if (p.k === 'suffix' || affixes.has(p.t)) out.push(affixPiece(p.t));
      return out.map((q) => q.k === p.k && q.form === p.form ? p : q);
    }
    if (p.k !== 'word' && p.k !== 'root') return [];
    const out = [], plain = p.k === 'word' && !p.form;
    const add = (q) => { if (!out.some((o) => o.k === q.k && o.pos === q.pos && (o.form || '') === (q.form || '') && (!q.form || o.base === q.base))) out.push(q); };
    for (const q of wordsFor(p.t)) {
      if (q.form) { if (q.form !== 'en' || !out.some((o) => o.form === 'ed' && o.base === q.base)) add(q); } else for (const pos of entry(exact.get(q.t)).all) add({ ...(plain ? p : q), pos });
    }
    if (roots.has(p.t)) add(piece('^' + p.t));
    const now = out.findIndex((o) => o.k === p.k && o.pos === p.pos && (o.form || '') === (p.form || '') && (!p.form || o.base === p.base));
    if (now < 0) out.unshift(p); else out[now] = p;
    return out;
  }

  function starting(w, max) {
    let lo = first(lines, w);
    const out = [];
    for (; lo < lines.length && out.length < max && lines[lo].startsWith(w); lo++) out.push(lines[lo].slice(0, lines[lo].indexOf('\t')));
    return out;
  }

  function others(p) {
    finish();
    if (p.k !== 'word') return [];
    const out = [];
    const add = (q) => { if (q.t !== p.t && !out.some((o) => o.t === q.t)) out.push(q); };
    if (p.form) for (const f of [p.form, TWIN[p.form]]) if (f) inflect(p.base, f).forEach((o) => add(formedPiece(p.base, f, o.t, o.pos, p.parts.slice(0, -1).concat('+' + f))));
    const hit = p.parts.length > 1 ? recipes.get(keyOf(p.parts)) : undefined;
    if (hit !== undefined) for (const i of typeof hit === 'number' ? [hit] : hit) add(wordPiece(i, p.parts));
    const key = p.form ? '' : core(p.parts);
    if (key.includes(' ')) for (const i of (eased.get(key) || []).filter(apt)) add(wordPiece(i, options(i).find((o) => core(o) === key)));
    return out;
  }
  function users(id, test, enough) {
    finish();
    let n = 0;
    for (const k of uses.get(bare(id).split(' ')[0]) || []) {
      for (const i of hitsAt(k)) if (test(entry(i).t) && ++n >= enough) return true;
    }
    return false;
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
    const usual = bases.get(w);
    if (usual) formed.sort((a, b) => (b.base === usual) - (a.base === usual));
    if (i !== undefined) {
      const p = wordPiece(i);
      const twin = formed.findIndex((f) => keyOf(f.parts) === keyOf(p.parts));
      if (twin >= 0 && entry(i).formFirst) out.push(formed.splice(twin, 1)[0], ...formed);
      else if (formed.length && entry(i).formFirst) out.push(...formed, p);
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
    if (w.includes(' ') && !/^more |^most /.test(w)) {
      const whole = [w, w.toLowerCase(), w.replace(/ /g, ''), w.replace(/ /g, '-')].map(wordsFor).find((l) => l.length);
      if (whole) return whole.slice(0, 8);
    }
    const lo = w.toLowerCase();
    const out = [];
    const start = w[0] === '-' && w.length > 1;
    const end = w[w.length - 1] === '-' && w.length > 1;
    const core = lo.replace(/^-|-$/g, '');
    if (!start && !end) {
      out.push(...wordsFor(w));
      if (lo !== w) for (const p of wordsFor(lo)) if (!out.some((o) => o.t === p.t && keyOf(o.parts) === keyOf(p.parts))) out.push(p);
      if (!out.length) for (const i of shout(lo)) out.push(wordPiece(i));
      if (!out.length && lo !== w) for (const p of formsOf(w[0].toUpperCase() + lo.slice(1))) out.push(p);
      if (!out.length && lo === w) for (const p of formsOf(w[0].toUpperCase() + w.slice(1))) out.push(p);
    }
    if (!end) for (const f in FORMS) if (FORMS[f].typed.includes(core) || FORMS[f].label === lo) out.push(formPiece(f));
    if (!start && affixes.has(core + '-') && !VARIANT.has(core + '-')) out.push(piece(core + '-'));
    if (!start) for (const id of MEANT.get(core + '-') || []) out.push({ ...piece(id), t: core + '-' });
    if (!end && affixes.has('-' + core)) out.push(affixPiece('-' + core));
    if (start && end && affixes.has(w)) out.push(affixPiece(w));
    if (!start && roots.has(core) && (!end || !out.length)) out.push({ k: 'root', t: core, parts: ['^' + core] });
    if (!end && WHOLE_SUFFIX.has(core)) out.push(stemPiece([core[0] === 'i' ? '-ify' : '-fy', '-at-', '-ion'], WHOLE_SUFFIX.get(core)));
    return out.length ? out.slice(0, 8) : [{ k: 'unknown', t: w, parts: ['?' + w] }];
  }

  return {
    FORMS, RULE, VERB, load, scan, index, pack, adopt, read, merge, split, cut, segments, role, others, senses, piece, starting, partners, partner, users, leads, renew, compose: composed, inflect, flat, keyOf, formPiece, wordsFor, isForm, isAffix,
    get size() { return words; },
    get spaced() { return spaced; }, set spaced(v) { spaced = !!v; },
    word: (i) => lines[i].slice(0, lines[i].indexOf('\t')),
    entry, stems: () => stems, recipes: () => { finish(); return recipes; },
  };
})();

if (typeof module !== 'undefined') module.exports = Morph;
