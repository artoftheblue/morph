const download = (url, kind, tries = 4, wait = 600) => fetch(url)
  .then((r) => { if (!r.ok) throw new Error(r.status); return r[kind](); })
  .catch((e) => { if (tries < 2) throw e; return new Promise((go) => setTimeout(go, wait)).then(() => download(url, kind, tries - 1, wait * 2)); });

const Card = (() => {
  const ROLE = { prefix: 'prefix', suffix: 'suffix', infix: 'link', root: 'root', form: 'ending', unknown: 'unknown' };
  const FORM = {
    pl: ['plural', 'More than one.', 'cat → cats, child → children'],
    s3: ['he/she/it form', 'What he, she or it does.', 'go → goes, try → tries'],
    ing: ['-ing form', 'An action that is going on, or the activity itself.', 'run → running, make → making'],
    ed: ['past', 'An action that is finished.', 'walk → walked, go → went'],
    en: ['past participle', 'Used after “have” or “be”, or to describe something.', 'break → broken, write → written'],
    er: ['comparative', 'Compares two things.', 'big → bigger, beautiful → more beautiful'],
    est: ['superlative', 'Ahead of all the others.', 'big → biggest, good → best'],
    "'s": ['possessive', 'Belongs to someone or something.', 'teacher → teacher’s, teachers → teachers’'],
  };
  const OF = { pl: 'plural of', s3: 'he/she/it form of', ing: '-ing form of', ed: 'past of', en: 'past participle of', er: 'comparative of', est: 'superlative of', "'s": 'possessive of' };
  const files = new Map();
  let index = null, turn = 0, charted = false;
  try { charted = localStorage.getItem('morpholizer-family-graph') === '1'; } catch (_) {}

  const json = (url) => download(url, 'json', 3, 300);
  function find(id) {
    if (!index) index = json('info/index.json').catch((e) => { index = null; throw e; });
    return index.then((firsts) => {
      let lo = 0, hi = firsts.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (firsts[mid] <= id) lo = mid; else hi = mid - 1; }
      if (!files.has(lo)) files.set(lo, json(`info/${lo}.json`).catch((e) => { files.delete(lo); throw e; }));
      return files.get(lo);
    }).then((part) => Object.prototype.hasOwnProperty.call(part, id) ? part[id] : null);
  }

  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (label, run, cls) => { const b = make('button', cls, label); b.type = 'button'; b.onclick = run; return b; };

  function lemma(p) {
    let q = p;
    for (let i = 0; q && q.form && i < 3; i++) {
      const base = Morph.wordsFor(q.base);
      q = base.find((x) => x.t === q.base && !x.form) || base[0] || null;
    }
    return q;
  }

  function say(word, lang) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word), voices = speechSynthesis.getVoices(), voice = voices.find((v) => v.lang.replace('_', '-') === lang);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  function partRows(p, infos) {
    const list = make('div', 'parts');
    const segs = Morph.segments(p);
    for (const s of segs) {
      const id = p.parts[s.part], info = infos.get(id);
      const row = make('div', 'part');
      const tag = make('span', 'tag', Morph.isForm(id) ? Morph.FORMS[id.slice(1)].label : id.replace(/^[\^?]/, ''));
      tag.style.background = COLOURS[s.role];
      const meaning = Morph.isForm(id) ? FORM[id.slice(1)][0] : info && info.m ? info.m : '';
      row.append(tag, make('span', 'role', ROLE[s.role]), make('span', 'meaning', meaning));
      list.append(row);
    }
    return list;
  }

  function definitions(info, first) {
    const out = [];
    for (const [pos, senses] of (info.d || []).slice().sort((a, b) => (b[0] === first) - (a[0] === first))) {
      out.push(make('h3', '', pos));
      const list = make('ol');
      for (const [gloss, example, marks] of senses) {
        const item = make('li');
        if (marks) item.append(make('span', 'mark', marks), ' ');
        item.append(gloss);
        if (example) item.append(make('q', '', example));
        list.append(item);
      }
      out.push(list);
    }
    return out;
  }

  function formTable(word) {
    const rows = [];
    for (const f of ['pl', 's3', 'ing', 'ed', 'en', 'er', 'est']) {
      const list = Morph.inflect(word, f).map((o) => o.t);
      if (list.length) rows.push([FORM[f][0], list.slice(0, 3).join(', ')]);
    }
    if (!rows.length) return [];
    const table = make('dl');
    for (const [k, v] of rows) table.append(make('dt', '', k), make('dd', '', v));
    return [make('h3', '', 'forms'), table];
  }

  const SPEAKER = '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'.replace(/500/g, '5');
  function soundLine(word, info) {
    const line = make('p', 'sound'), speaks = 'speechSynthesis' in window;
    const one = (name, text, lang) => {
      const part = make('span', 'voice');
      if (name) part.append(make('small', '', name));
      if (text) part.append(make('span', 'said', text));
      if (speaks) { const b = button('', () => say(word, lang), 'say'); b.innerHTML = SPEAKER; b.title = 'Listen'; b.setAttribute('aria-label', name ? `Listen, ${name}` : 'Listen'); part.append(b); }
      line.append(part);
    };
    if (info && info.uk) one('UK', info.uk, 'en-GB');
    if (info && info.us) one('US', info.us, 'en-US');
    if (info && info.p) one('', info.p, 'en-GB');
    if (!line.childNodes.length) one('', '', 'en-GB');
    return line;
  }
  const KIN = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7.500 12C12.500 12 11 5.500 16.500 5.500M7.500 12H17M7.500 12C12.500 12 11 18.500 16.500 18.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><g fill="currentColor"><circle cx="5.500" cy="12" r="3.400"/><circle cx="18.500" cy="5" r="2.700"/><circle cx="19" cy="12" r="2.700"/><circle cx="18.500" cy="19" r="2.700"/></g></svg>'.replace(/(\d)00/g, '$1');

  const fitted = new ResizeObserver((list) => { for (const { target } of list) target.fit(); });
  function jobRow(jobs, spellings, moved) {
    const box = make('div', 'kinds'), row = make('div', 'jobs'), drop = make('select');
    const name = ({ p }) => spellings ? p.t : p.base ? `${OF[p.form]} ${p.base}` : p.form === 'pl' ? 'plural ending' : p.form === 's3' ? 'verb ending' : Suggest.kind(p);
    for (const [i, job] of jobs.entries()) {
      const b = button(name(job), job.run), choice = make('option', '', name(job));
      b.setAttribute('aria-pressed', job.on);
      choice.value = i;
      choice.selected = job.on;
      row.append(b);
      drop.append(choice);
    }
    drop.setAttribute('aria-label', spellings ? 'Spelling' : 'Kind of word');
    drop.onchange = () => jobs[drop.value].run();
    box.append(row, drop);
    box.fit = () => { const was = box.classList.contains('slim'), slim = row.offsetWidth > box.clientWidth; if (slim !== was) { box.classList.toggle('slim', slim); moved(); } };
    fitted.observe(box);
    return box;
  }
  function jobRows(jobs, moved) {
    const now = jobs.find((j) => j.on), group = ({ p }) => p.k === 'prefix' ? 'prefix' : p.k === 'form' ? p.form : null, own = now && group(now) ? jobs.filter((j) => group(j) === group(now)) : [];
    const kinds = jobs.filter((j) => !group(j) || (own.includes(j) ? j === now : jobs.find((q) => group(q) === group(j)) === j));
    return [kinds.length > 1 && jobRow(kinds, false, moved), own.length > 1 && jobRow(own, true, moved)].filter(Boolean);
  }

  let shrink = () => false;
  function show(node, p, actions, add, moved, jobs = [], spelt = []) {
    shrink = () => false;
    const mine = ++turn;
    fitted.disconnect();
    node.textContent = '';
    node.classList.remove('charted');
    const body = make('div', 'body');
    const head = make('header');
    head.append(make('h2', '', p.t));
    body.append(head);
    if (jobs.length) body.append(...jobRows(jobs, moved));
    if (spelt.length) body.append(jobRow(spelt, true, moved));
    const top = body.childNodes.length;
    const base = p.k === 'word' ? lemma(p) : null;
    const key = base ? base.t : p.parts.length === 1 ? p.parts[0] : null;
    const roots = [...new Set((base || p).parts.filter((x) => Morph.role(x) === 'root'))].slice(0, 2);
    const fill = (info, infos, state) => {
      while (body.childNodes.length > top) body.lastChild.remove();
      while (head.childNodes.length > 1) head.lastChild.remove();
      if (charted && state === 'Loading…' && roots.length) return;
      if (p.k === 'word' && state !== 'Loading…') body.append(soundLine(p.t, p.form && p.t !== p.base ? null : info));
      if (p.k === 'word' && p.form) body.append(make('p', 'note', `${OF[p.form]} ${p.base}`));
      if (p.parts.length > 1) body.append(partRows(p, infos));
      if (p.k === 'form') for (const f of (p.form === 'pl' || p.form === 's3') && !p.origin && !jobs.length ? ['pl', 's3'] : [p.form]) body.append(make('h3', '', FORM[f][0]), make('p', '', FORM[f][1]), make('q', '', FORM[f][2]));
      else if (p.k === 'unknown') body.append(make('p', 'note', 'Not in the word list.'));
      else if (state) body.append(make('p', 'note', state));
      if (info && info.m && p.parts.length === 1) body.append(make('p', 'note', jobs.length ? info.m.replace(/ \(also [^)]*\)$/, '') : info.m));
      if (info) body.append(...definitions(info, p.k === 'word' && !p.form ? Suggest.kind(p) : ''));
      if (base) body.append(...formTable(base.t));
      if (info && info.y) body.append(make('h3', '', 'similar words'), make('p', '', info.y.join(', ')));
      const family = infos.size ? [...new Set(roots.flatMap((r) => Graph.words(r)))].filter((w) => w !== p.t && w !== key) : [];
      if (family.length) {
        const small = innerWidth < 720, chart = charted, turn = () => { charted = !chart; try { localStorage.setItem('morpholizer-family-graph', charted ? '1' : ''); } catch (_) {} fill(info, infos, state); node.scrollTop = body.scrollTop = 0; body.scrollLeft = 0; moved(); }, turnTo = button('', turn, 'kin');
        turnTo.innerHTML = KIN;
        turnTo.title = 'Word family';
        turnTo.setAttribute('aria-label', 'Word family');
        turnTo.setAttribute('aria-pressed', chart);
        head.append(turnTo);
        let box;
        if (chart) {
          while (body.childNodes.length > top + (p.k === 'word' ? 1 : 0)) body.lastChild.remove();
          const made = Graph.draw(p, add, small), zoom = make('div', 'slide'), number = make('input');
          Object.assign(number, { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 3 });
          number.setAttribute('role', 'spinbutton');
          number.setAttribute('aria-label', 'Zoom');
          zoom.append(number);
          box = make('div', 'map');
          box.append(made.box);
          node.style.setProperty('--chart', Math.min(made.width, 620) + 54 + 'px');
          node.style.setProperty('--tall', made.height + 20 + 'px');
          body.append(box);
          if (made.kin) { const key = make('p', 'key'); key.innerHTML = '<span><i></i>built from</span><span><i class="kin"></i>same origin</span>'; body.append(key); }
          let dial = null;
          const view = Graph.roam(box, made, (k) => { if (dial) dial.show(Math.round(k * 100)); }), tools = make('div', 'zoom');
          dial = slider(zoom, 5, 200, (n) => view.zoom(n / 100));
          const vast = button('', () => stretch(!node.classList.contains('vast')), ''), stretch = (on) => { node.classList.toggle('vast', on); vast.textContent = on ? 'Exit full screen' : 'Full screen'; moved(); if (on) view.spread(); else view.start(); };
          shrink = () => { if (!node.classList.contains('vast')) return false; stretch(false); return true; };
          tools.append(zoom, button('Whole tree', view.all), vast);
          node.querySelectorAll('.zoom').forEach((n) => n.remove());
          node.append(tools);
          node.classList.add('charted');
          vast.textContent = node.classList.contains('vast') ? 'Exit full screen' : 'Full screen';
          moved();
          if (node.classList.contains('vast')) view.spread(); else view.start();
          box.fit = view.settle;
          fitted.observe(box);
        } else {
          box = make('div', 'family');
          const plain = [...new Set(roots.flatMap((r) => Graph.simple(r, 30)))].filter((w) => w !== p.t && w !== key);
          for (const w of plain.length > 2 ? plain : family.slice(0, 30)) { const b = button(w, null); add(w, b); box.append(b); }
          const title = make('div', 'kinship'), graph = button('', turn, 'chart');
          graph.innerHTML = KIN;
          graph.title = 'Show as a graph';
          graph.setAttribute('aria-label', 'Show as a graph');
          title.append(make('h3', '', 'word family'), graph);
          box.fit = () => { const all = [...box.children]; for (const b of all) b.hidden = false; const lines = [...new Set(all.map((b) => b.offsetTop))].sort((x, y) => x - y); for (const b of all) b.hidden = b.offsetTop > lines[1]; };
          body.append(title, box);
          fitted.observe(box);
        }
        node.classList.toggle('charted', chart);
        if (!chart) { node.classList.remove('vast'); node.querySelectorAll('.zoom').forEach((n) => n.remove()); }
        if (chart) return;
      }
      if (info && info.d) {
        const simple = info.s ? 'simple' : 'en';
        const a = make('a', 'source', info.s ? 'Simple English Wiktionary' : 'Wiktionary');
        a.href = `https://${simple}.wiktionary.org/wiki/${encodeURIComponent(key)}`;
        a.target = '_blank';
        a.rel = 'noopener';
        body.append(a);
      }
    };
    fill(null, new Map(), key || p.parts.length > 1 ? (p.k === 'form' ? '' : 'Loading…') : '');
    node.append(body);
    if (actions.length) {
      const foot = make('footer');
      for (const [label, run, cls] of actions) foot.append(button(label, run, cls));
      node.append(foot);
    }
    if (p.k === 'form' || p.k === 'unknown') return;
    const ids = [...new Set([key, ...p.parts, ...roots].filter((x) => x && !Morph.isForm(x)))];
    Promise.all(ids.map((id) => find(id).then((v) => [id, v]))).then((list) => {
      if (mine !== turn) return;
      const infos = new Map(list), info = key ? infos.get(key) : null;
      const known = info && (info.d || info.m);
      fill(info, infos, known || p.k === 'stem' ? '' : 'No definition yet.');
      moved();
    }).catch(() => { if (mine === turn) { fill(null, new Map(), 'The definition could not be loaded.'); moved(); } });
  }
  return { show, find, shrink: () => shrink() };
})();
