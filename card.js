const download = (url, kind, tries = 4, wait = 600) => fetch(url)
  .then((r) => { if (!r.ok) throw new Error(r.status); return r[kind](); })
  .catch((e) => { if (tries < 2) throw e; return new Promise((go) => setTimeout(go, wait)).then(() => download(url, kind, tries - 1, wait * 2)); });

const Card = (() => {
  const ROLE = { prefix: 'prefix', suffix: 'suffix', infix: 'link', root: 'root', form: 'ending', unknown: 'unknown' };
  const FORM = {
    pl: ['plural', 'More than one.', 'cat → cats, child → children'],
    s3: ['he/she form', 'What he, she or it does.', 'go → goes, try → tries'],
    ing: ['-ing form', 'An action that is going on, or the activity itself.', 'run → running, make → making'],
    ed: ['past', 'An action that is finished.', 'walk → walked, go → went'],
    en: ['past participle', 'Used after “have” or “be”, or to describe something.', 'break → broken, write → written'],
    er: ['comparative', 'Compares two things.', 'big → bigger, beautiful → more beautiful'],
    est: ['superlative', 'Ahead of all the others.', 'big → biggest, good → best'],
    "'s": ['possessive', 'Belongs to someone or something.', 'teacher → teacher’s, teachers → teachers’'],
  };
  const OF = { pl: 'plural of', s3: 'he/she form of', ing: '-ing form of', ed: 'past of', en: 'past participle of', er: 'comparative of', est: 'superlative of', "'s": 'possessive of' };
  const files = new Map();
  let index = null, turn = 0;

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

  function say(word) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-GB';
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

  function soundLine(info) {
    const line = make('p', 'sound');
    if (info.uk) line.append(make('span', '', 'UK'), ' ' + info.uk + ' ');
    if (info.us) line.append(make('span', '', 'US'), ' ' + info.us);
    if (info.p) line.append(info.p);
    return line;
  }

  function jobRow(jobs) {
    const row = make('div', 'jobs');
    for (const { p, on, run } of jobs) { const b = button(p.base ? `${OF[p.form]} ${p.base}` : p.form === 'pl' ? 'plural ending' : p.form === 's3' ? 'verb ending' : p.k === 'prefix' ? p.t : Suggest.kind(p), run); b.setAttribute('aria-pressed', on); row.append(b); }
    if (jobs[0].p.k === 'prefix') { row.classList.add('grid'); row.classList.toggle('odd', jobs.length > 5 && jobs.length % 2 > 0); row.style.setProperty('--across', jobs.length < 6 ? jobs.length : Math.ceil(jobs.length / 2)); }
    else if (jobs.length > 4 || [...row.children].reduce((n, b) => n + b.textContent.length, 0) > 34) row.classList.add('many');
    return row;
  }

  function show(node, p, actions, add, moved, jobs = []) {
    const mine = ++turn;
    node.textContent = '';
    const body = make('div', 'body');
    const head = make('header');
    head.append(make('h2', '', p.t));
    const speaks = p.k === 'word' && 'speechSynthesis' in window;
    if (speaks) {
      const b = button('', () => say(p.t), 'say');
      b.setAttribute('aria-label', 'Listen');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      head.append(b);
    }
    body.append(head);
    if (jobs.length) body.append(jobRow(jobs));
    const top = body.childNodes.length;
    const base = p.k === 'word' ? lemma(p) : null;
    const key = base ? base.t : p.parts.length === 1 ? p.parts[0] : null;
    const roots = [...new Set((base || p).parts.filter((x) => Morph.role(x) === 'root'))].slice(0, 2);
    const fill = (info, infos, state) => {
      while (body.childNodes.length > top) body.lastChild.remove();
      if (info && p.k === 'word' && !p.form) body.append(soundLine(info));
      if (p.k === 'word' && p.form) body.append(make('p', 'note', `${OF[p.form]} ${p.base}`));
      if (p.parts.length > 1) body.append(partRows(p, infos));
      if (p.k === 'form') for (const f of p.t === '-s' && !p.origin ? ['pl', 's3'] : [p.form]) body.append(make('h3', '', FORM[f][0]), make('p', '', FORM[f][1]), make('q', '', FORM[f][2]));
      else if (p.k === 'unknown') body.append(make('p', 'note', 'Not in the word list.'));
      else if (state) body.append(make('p', 'note', state));
      if (info && info.m && p.parts.length === 1) body.append(make('p', 'note', jobs.length ? info.m.replace(/ \(also [^)]*\)$/, '') : info.m));
      if (info) body.append(...definitions(info, p.k === 'word' && !p.form ? Suggest.kind(p) : ''));
      if (base) body.append(...formTable(base.t));
      if (info && info.y) body.append(make('h3', '', 'similar words'), make('p', '', info.y.join(', ')));
      const family = [];
      const lists = roots.map((r) => (infos.get(r) || {}).f || []);
      for (let i = 0; i < 14 && family.length < 12; i++) for (const l of lists) if (l[i] && l[i] !== p.t && l[i] !== key && !family.includes(l[i])) family.push(l[i]);
      if (family.length) {
        const box = make('div', 'family');
        for (const w of family) { const b = button(w, null); add(w, b); box.append(b); }
        body.append(make('h3', '', 'word family'), box);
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
  return { show, find };
})();
