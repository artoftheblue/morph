const Boards = (() => {
  const LIST_KEY = 'morpholizer-boards', LAST_KEY = 'morpholizer-previous', OPEN_KEY = 'morpholizer-open-board';
  const PRESETS = {
    'Saying no': ['un- in- dis- non- a-', 'happy fair correct visible possible polite', 'legal regular honest agree sense lucky'],
    'Making nouns': ['-ness -ment -ion -er -ity -ship', 'kind happy dark move agree enjoy', 'act create teach real friend'],
    'Making adjectives': ['-ful -less -y -ous -able -ish', 'care hope rain danger fame', 'break wash child help sun'],
    Plurals: ['+pl +pl +pl', 'cat box baby leaf tomato', 'child mouse tooth man sheep'],
    'Irregular verbs': ['+ed +en +ing +s3', 'go eat break write take', 'see swim buy think cut'],
    Comparing: ['+er +est +er +est', 'big happy large good bad', 'far easy beautiful fast'],
    Compounds: ['sun rain snow fire', 'flower bow man light fall', 'house book work place ball', 'tooth brush foot key board'],
    'Struct family': ['co- de- in- re- ob- infra-', '^struct', '-ion -ure -or -ive +ed +ing'],
    'Latin roots': ['trans- ex- re- in- pro- sub-', '^port ^spect ^dict ^scribe ^ject ^duce', '-ion -or -able'],
    'Greek roots': ['tele- micro- auto- peri-', 'photo ^bio ^geo ^thermo ^astro', 'graph phone scope meter ^log ^nom -y'],
    'One word, two meanings': ['un- lock -able un- lock -able'],
    'One spelling, many jobs': ['light play water book', 'run left back hand', 'round fast open well'],
    'The longest one': ['anti- dis- establish -ment -arian -ism'],
    'Endings filled in': ['-less -ful -ness -ly -ness -ly', 'mean will excite bless frighten', 'craft state sale sport bee', 'man wax person'],
    'Mild and gentle': ['^leni', '-ent -ence -ency'],
  };
  const TESTS = {
    'Edge cases': [
      'amphibious amphibian suspicious literal delirious obsequious pyromaniac discovery',
      'later creation nursery refugee European eighteen eighth fully loosen princess',
      'arachnodactyly telephone biology thermometer democracy paralysis astronaut psychosis appendectomy',
      'transport describe conception receive admission reunification possibility inspiration television',
      'workplace desktop babysit crossroads far-fetched know-it-all scaredy-cat tooth_fairy ice_cream self-defence',
      'salesperson spokesman bridesmaid excitedly makes hopes affright arrhythmia',
      'impossible irregular illegal immigrate connect compose collaborate corrupt cooperate',
      'attract accept support suggest offer omit effort emit divert differ symbol anarchy annihilate e-mail',
      'im- con- ac- sup- of- ef- dif- sym- an- tran-',
      'went children better worst sang mice oxen cuts left read lead feet',
      "can't I'm it's o'clock iPod Southern café naïve fo'c'sle",
      'unlockable biweekly nowadays nevertheless handful website werewolf cranberry',
      'pneumonoultramicroscopicsilicovolcanoconiosis floccinaucinihilipilification antidisestablishmentarianism',
      '^cept ^amphib -at- -ification +pl +en -er +er -ology -logy glompf',
      'mean -less -ful will -ness -i- -ent ^leni shoot star swim pool bake powder',
      'arachno- dactyly work place dog house tooth fairy music -ology bio -logy late -er',
    ],
    'Rude words': ['shit fuck ass piss bitch', 'dog chicken bull horse jack dumb smart mind', 'head hole face wit', '-y -er un- +ing +ed +s3'],
  };
  const node = el('boards');
  let current = '', trouble = '', asking = null;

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
    setCurrent(name);
    asking = null;
    fill();
    if (Suggest.ready()) setAim(chips[chips.length - 1] || null);
    playSound('put');
    saveBoard();
    stir();
    show();
  }
  const openSaved = (b) => swap(() => { placeChips(b.chips); lookAt(b.at); }, b.name || '');
  const openPreset = (name) => swap(() => { arrange(PRESETS[name] || TESTS[name]); showAll(); snapCamera(); }, '');

  function setCurrent(name) {
    current = name;
    store(OPEN_KEY, name);
  }
  const mark = (list) => JSON.stringify(list.map((c) => [c.p.k, c.p.t, c.p.pos || '', Math.round(c.x), Math.round(c.y)].join('|')).sort());
  const saved = () => all().find((b) => b.name === current);
  function saveAs(name) {
    const list = all(), was = list.findIndex((b) => b.name === name), entry = { name, ...snapshot() };
    if (was < 0) list.unshift(entry); else list[was] = entry;
    trouble = store(LIST_KEY, list) ? '' : 'No room left to save';
    asking = null;
    if (!trouble) setCurrent(name);
    show();
    const row = [...node.querySelectorAll('.saved')].find((r) => r.dataset.name === name);
    if (row && !trouble) row.classList.add('fresh');
  }
  function drop(name) {
    store(LIST_KEY, all().filter((b) => b.name !== name));
    if (current === name) setCurrent('');
    ask(null);
  }
  function ask(what) {
    asking = what;
    show();
    const first = node.querySelector('.keep input') || node.querySelector('.asked button:last-child');
    if (what && first) first.focus({ focusVisible: false });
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
  function tally() {
    if (node.hidden) return;
    const b = saved(), same = b && mark(b.chips) === mark(snapshot().chips), state = node.querySelector('.state');
    if (!state) return;
    state.textContent = !b ? '' : same ? 'Saved' : 'Changed';
    state.classList.toggle('changed', !!b && !same);
    for (const go of node.querySelectorAll('[data-go]')) go.disabled = !chips.length || go.dataset.go === 'update' && same;
  }
  function question(text, yes, run) {
    const box = make('div', 'asked');
    box.append(make('p', '', text), press(yes, run, 'yes'), press('Cancel', () => ask(null)));
    return box;
  }
  function head(last) {
    const box = make('section', 'keep'), title = make('header'), row = make('div', 'row');
    title.append(make('h3', '', current || 'New board'), make('span', 'state'));
    box.append(title);
    if (asking && asking.kind === 'name') {
      const form = make('form', 'row'), name = make('input'), go = make('button', 'yes', 'Save');
      name.maxLength = 40;
      name.placeholder = freeName();
      name.setAttribute('aria-label', 'Board name');
      name.autocomplete = 'off';
      go.type = 'submit';
      form.onsubmit = (e) => {
        e.preventDefault();
        const wanted = name.value.trim() || freeName();
        if (!chips.length) return;
        if (all().some((b) => b.name === wanted)) ask({ kind: 'replace', name: wanted }); else saveAs(wanted);
      };
      form.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); ask(null); } };
      form.append(name, go, press('Cancel', () => ask(null)));
      box.append(form);
    } else if (asking && asking.kind === 'replace') box.append(question(`Replace “${asking.name}” with this board?`, 'Replace', () => saveAs(asking.name)));
    else {
      const update = press('Save changes', () => ask({ kind: 'replace', name: current })), fresh = press(current ? 'Save as new' : 'Save board', () => ask({ kind: 'name' }), current ? '' : 'yes'), back = press('Previous board', () => openSaved(last));
      update.dataset.go = 'update';
      fresh.dataset.go = 'new';
      back.disabled = !last || !Array.isArray(last.chips) || !last.chips.length;
      row.append(...(current ? [update, fresh] : [fresh]), back);
      box.append(row);
    }
    if (trouble) box.append(make('p', 'trouble', trouble));
    return box;
  }
  function show() {
    const list = all(), at = node.scrollTop;
    if (current && !list.some((b) => b.name === current)) setCurrent('');
    node.textContent = '';
    node.append(head(stored(LAST_KEY, null)));
    tally();
    if (list.length) {
      const body = table('Saved', true);
      for (const b of list) {
        if (asking && asking.kind === 'delete' && asking.name === b.name) {
          const row = make('tr', 'saved'), cell = make('td');
          cell.colSpan = 3;
          cell.append(question(`Delete “${b.name}”?`, 'Delete', () => drop(b.name)));
          row.append(cell);
          body.append(row);
          continue;
        }
        const row = line(b.name, b.chips.length, () => openSaved(b)), gone = press('×', (e) => { e.stopPropagation(); ask({ kind: 'delete', name: b.name }); }, 'gone'), cell = make('td');
        row.className = b.name === current ? 'saved now' : 'saved';
        row.dataset.name = b.name;
        gone.setAttribute('aria-label', 'Delete ' + b.name);
        cell.append(gone);
        row.append(cell);
        body.append(row);
      }
    }
    for (const [title, group] of [['Presets', PRESETS], ['Test boards', TESTS]]) {
      const body = table(title, false);
      for (const n in group) body.append(line(n, group[n].join(' ').split(' ').length, () => openPreset(n)));
    }
    node.scrollTop = at;
  }
  function scatter({ count, show: as, lay }) {
    const words = Suggest.random(400).filter((p) => p.parts.length > 1 && p.parts.length < 5).slice(0, count), pieces = [];
    for (const p of words) pieces.push(...(as === 'words' ? [p] : Morph.split(p)).map(({ origin, whole, ...own }) => own));
    spill(pieces, lay);
  }
  function spill(pieces, lay) {
    if (!pieces.length) return;
    if (moving) snapCamera();
    pieces.sort(() => Math.random() - 0.5);
    const s = inSight(), mid = { x: (s.l + s.r) / 2, y: (s.t + s.b) / 2 }, gap = 14, fresh = pieces.map((p) => makeChip(p, 0, 0)), spots = [];
    if (lay === 'rows') {
      const lines = wrap(fresh, Math.max((s.r - s.l) * 0.8, ...fresh.map((c) => c.w)), gap), long = (line) => line.reduce((sum, c) => sum + c.w + gap, -gap), w = Math.max(...lines.map(long)), h = lines.reduce((sum, line) => sum + line[0].h + gap, -gap);
      const at = freeSpot(w, h, mid.x, mid.y, fresh);
      let y = at.y - h / 2;
      for (const line of lines) {
        let x = at.x - long(line) / 2;
        for (const c of line) { spots.push([c, x + c.w / 2, y + c.h / 2]); x += c.w + gap; }
        y += line[0].h + gap;
      }
    }
    const waiting = new Set(fresh);
    for (const c of fresh) {
      waiting.delete(c);
      const own = spots.find((q) => q[0] === c), spot = own ? { x: own[1], y: own[2] } : freeSpot(c.w, c.h, s.l + (0.1 + Math.random() * 0.8) * (s.r - s.l), s.t + (0.1 + Math.random() * 0.8) * (s.b - s.t), [c, ...waiting]);
      Object.assign(c, mid);
      glideTo(c, spot.x, spot.y, 0.34);
    }
    if (fresh.some((c) => c.glide.x1 < s.l || c.glide.x1 > s.r || c.glide.y1 < s.t || c.glide.y1 > s.b)) showAll();
    setAim(fresh.find((c) => c.p.k === 'word') || fresh[0] || aim);
    playSound('split');
    saveBoard();
  }

  current = stored(OPEN_KEY, '');
  return { show, tally, scatter, keep, forget: () => { setCurrent(''); if (tab === 'boards') show(); }, open: openPreset, presets: { ...PRESETS, ...TESTS } };
})();
