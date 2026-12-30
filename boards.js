const Boards = (() => {
  const LIST_KEY = 'morpholizer-boards', LAST_KEY = 'morpholizer-previous';
  const PRESETS = {
    'Saying no': ['un- in- im- il- ir- dis- non-', 'happy fair correct visible possible polite', 'legal regular honest agree sense lucky'],
    'Making nouns': ['-ness -ment -ion -er -ity -ship', 'kind happy dark move agree enjoy', 'act create teach real friend'],
    'Making adjectives': ['-ful -less -y -ous -able -ish', 'care hope rain danger fame', 'break wash child help sun'],
    Plurals: ['+pl +pl +pl', 'cat box baby leaf tomato', 'child mouse tooth man sheep'],
    'Irregular verbs': ['+ed +en +ing +s3', 'go eat break write take', 'see swim buy think cut'],
    Comparing: ['+er +est +er +est', 'big happy large good bad', 'far easy beautiful fast'],
    Compounds: ['sun rain snow fire', 'flower bow man light fall', 'house book work place ball', 'tooth brush foot key board'],
    'Struct family': ['con- de- in- re- ob- infra-', '^struct', '-ion -ure -or -ive +ed +ing'],
    'Latin roots': ['trans- ex- im- re- in- pro- sub-', '^port ^spect ^dict ^scribe ^ject ^duce', '-ion -or -able'],
    'Greek roots': ['tele- micro- auto- peri-', 'photo ^bio ^geo ^thermo ^astro', 'graph phone scope meter ^log ^nom -y'],
    'One word, two meanings': ['un- lock -able un- lock -able'],
    'One spelling, many jobs': ['light play water book', 'run left back hand', 'round fast open well'],
    'The longest one': ['anti- dis- establish -ment -arian -ism'],
    'Edge cases': [
      'amphibious amphibian suspicious literal delirious obsequious pyromaniac discovery',
      'later creation nursery refugee European eighteen eighth fully loosen princess',
      'arachnodactyly telephone biology thermometer democracy paralysis astronaut psychosis appendectomy',
      'transport describe conception receive admission reunification possibility inspiration television',
      'workplace desktop babysit crossroads far-fetched know-it-all scaredy-cat tooth_fairy ice_cream self-defence',
      'went children better worst sang mice oxen cuts left read lead feet',
      "can't I'm it's o'clock iPod Southern café naïve fo'c'sle",
      'unlockable biweekly nowadays nevertheless handful website werewolf cranberry',
      'pneumonoultramicroscopicsilicovolcanoconiosis floccinaucinihilipilification antidisestablishmentarianism',
      '^cept ^amphib -at- -ification +pl +en -er +er -ology -logy glompf',
      'arachno- dactyly work place dog house tooth fairy music -ology bio -logy late -er',
    ],
  };
  const node = el('boards');
  let current = '', trouble = '';

  const stored = (key, other) => { try { return JSON.parse(localStorage.getItem(key)) || other; } catch (_) { return other; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };
  const all = () => { const list = stored(LIST_KEY, []); return Array.isArray(list) ? list.filter((b) => b && b.name && Array.isArray(b.chips)) : []; };
  const keep = () => { if (chips.length) store(LAST_KEY, { ...snapshot(), name: current }); };

  function pieceFrom(token) {
    const [, id, pos] = /^(.+?)(?::([nvarx]))?$/.exec(token.replace(/_/g, ' '));
    const found = /^[\^+]/.test(id) ? [Morph.piece(id)] : Morph.read(id), affix = /^-|-$/.test(id);
    const p = affix && found.find((q) => q.parts.length > 1 || q.t === id && q.k !== 'form') || found[0];
    return pos ? Morph.senses(p).find((q) => q.pos === pos) || p : p;
  }
  function wrap(row, limit, gap) {
    const lines = [[]];
    let x = 0;
    for (const c of row) {
      if (x && x + c.w > limit + 0.01) { lines.push([]); x = 0; }
      lines[lines.length - 1].push(c);
      x += c.w + gap;
    }
    return lines;
  }
  function arrange(rows) {
    const gap = 14, made = rows.map((row) => row.split(' ').map((t) => makeChip(pieceFrom(t), 0, 0))), flatRows = made.flat();
    const shape = Math.max(0.55, (board.r - board.l) / Math.max(1, board.b - board.t));
    const area = flatRows.reduce((sum, c) => sum + (c.w + gap) * (c.h + gap * 2), 0) * 1.2;
    const limit = Math.max(...flatRows.map((c) => c.w), Math.sqrt(area * shape));
    let y = 0;
    for (const row of made) {
      const total = row.reduce((sum, c) => sum + c.w + gap, -gap), few = wrap(row, limit, gap).length;
      let narrow = total / few;
      while (narrow < limit && wrap(row, narrow, gap).length > few) narrow += limit / 40;
      const lines = wrap(row, Math.min(limit, narrow), gap);
      for (const line of lines) {
        let left = -line.reduce((sum, c) => sum + c.w + gap, -gap) / 2;
        for (const c of line) { c.x = left + c.w / 2; c.y = y; left += c.w + gap; }
        y += line[0].h + gap;
      }
      y += gap;
    }
    for (const c of flatRows) c.pop = 0;
  }
  function swap(fill, name) {
    keep();
    wipeBoard();
    current = name;
    fill();
    if (Suggest.ready()) setAim(chips[chips.length - 1] || null);
    playSound('put');
    saveBoard();
    stir();
    show();
  }
  const openSaved = (b) => swap(() => { placeChips(b.chips); lookAt(b.at); }, b.name || '');
  const openPreset = (name) => swap(() => { arrange(PRESETS[name]); showAll(); snapCamera(); }, '');

  function saveAs(name) {
    const list = all().filter((b) => b.name !== name), was = all().findIndex((b) => b.name === name), entry = { name, ...snapshot() };
    if (was < 0) list.unshift(entry); else list.splice(was, 0, entry);
    trouble = store(LIST_KEY, list) ? '' : 'No room left to save';
    if (!trouble) current = name;
    show();
    const row = [...node.querySelectorAll('.saved')].find((r) => r.dataset.name === name);
    if (row && !trouble) row.classList.add('fresh');
  }
  function drop(name) {
    store(LIST_KEY, all().filter((b) => b.name !== name));
    if (current === name) current = '';
    show();
  }

  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const press = (label, run, cls) => { const b = make('button', cls, label); b.type = 'button'; b.onclick = run; return b; };
  function freeName() {
    const names = new Set(all().map((b) => b.name));
    let n = 1;
    while (names.has('Board ' + n)) n++;
    return 'Board ' + n;
  }
  function table(title, spare) {
    const box = make('table'), head = make('tr'), body = make('tbody'), top = make('thead');
    head.append(make('th', '', title), make('th', '', 'Chips'));
    if (spare) head.append(make('td'));
    top.append(head);
    box.append(top, body);
    node.append(box);
    return body;
  }
  function line(name, count, run) {
    const row = make('tr'), first = make('td'), b = press('', null);
    b.append(make('span', '', name));
    first.append(b);
    row.append(first, make('td', '', count));
    row.onclick = run;
    return row;
  }
  function tally() { const go = node.querySelector('[type=submit]'); if (go) go.disabled = !chips.length; }
  function show() {
    const list = all(), last = stored(LAST_KEY, null), at = node.scrollTop;
    node.textContent = '';
    const form = make('form', 'keep'), name = make('input'), go = make('button', '', 'Save');
    name.maxLength = 40;
    name.value = current || freeName();
    name.setAttribute('aria-label', 'Board name');
    name.autocomplete = 'off';
    go.type = 'submit';
    const back = press('Previous board', () => openSaved(last), 'last');
    back.disabled = !last || !Array.isArray(last.chips) || !last.chips.length;
    form.onsubmit = (e) => { e.preventDefault(); if (chips.length) saveAs(name.value.trim() || freeName()); };
    form.append(name, go, back);
    node.append(form);
    tally();
    if (trouble) node.append(make('p', 'trouble', trouble));
    if (list.length) {
      const body = table('Saved', true);
      for (const b of list) {
        const row = line(b.name, b.chips.length, () => openSaved(b)), gone = press('×', (e) => { e.stopPropagation(); drop(b.name); }, 'gone'), cell = make('td');
        row.className = 'saved';
        row.dataset.name = b.name;
        gone.setAttribute('aria-label', 'Delete ' + b.name);
        cell.append(gone);
        row.append(cell);
        body.append(row);
      }
    }
    const body = table('Presets', false);
    for (const n in PRESETS) body.append(line(n, PRESETS[n].join(' ').split(' ').length, () => openPreset(n)));
    node.scrollTop = at;
  }
  function scatter(count = 5) {
    if (moving) snapCamera();
    const words = Suggest.random(400).filter((p) => p.parts.length > 1 && p.parts.length < 5), pieces = [];
    for (const p of words.slice(0, count)) pieces.push(...Morph.split(p).map(({ origin, whole, ...own }) => own));
    pieces.sort(() => Math.random() - 0.5);
    const s = inSight(), fresh = [];
    for (const p of pieces) {
      const c = makeChip(p, 0, 0), from = { x: (s.l + s.r) / 2, y: (s.t + s.b) / 2 };
      const spot = freeSpot(c.w, c.h, s.l + (0.1 + Math.random() * 0.8) * (s.r - s.l), s.t + (0.1 + Math.random() * 0.8) * (s.b - s.t), [c]);
      Object.assign(c, from);
      glideTo(c, spot.x, spot.y, 0.34);
      fresh.push(c);
    }
    if (fresh.some((c) => c.glide.x1 < s.l || c.glide.x1 > s.r || c.glide.y1 < s.t || c.glide.y1 > s.b)) showAll();
    setAim(fresh.find((c) => c.p.k === 'word') || fresh[0] || aim);
    playSound('split');
    saveBoard();
  }

  return { show, tally, scatter, keep, forget: () => { current = ''; }, open: openPreset, presets: PRESETS };
})();
