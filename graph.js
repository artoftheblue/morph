const Graph = (() => {
  const KIN = 'cept ceive ceit capt cip/struct stroy strue/scribe script/duce duct/mit miss/cede ceed cess/vert verse/tain tin/tend tense/pose pone pound pon posit/fact fect fic fac/pel pulse/clude close/cur curr course/sist stat sta stit stitute/solve solut/grad gress gred/vis vid view/voc voke/vict vince/prehend prise/quire quest/rect reg/sequ secut sue/cern cret/fund found/flu flux/sent sens/tact tang/plic ply plicate ploy plex/mot move mote/vene ven vent/spire spir/cite cit/clare clear/clam claim/spond sponse/fin fine/flect flex/frag fract/lax lease/graph gram'.split('/').map((l) => l.split(' '));
  const core = (id) => id.replace(/^[\^?]/, ''), make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const svg = (tag, set) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in set) n.setAttribute(k, set[k]); return n; };
  const plain = (root) => (t) => Suggest.permits(t) && (root !== root.toLowerCase() || t === t.toLowerCase());
  const simple = (root, most) => words(root).slice(0, 60).filter((t) => !Morph.isForm(Morph.flat(t).slice(-1)[0])).map((t) => [Math.log2(Suggest.rankOf(t) + 60) + Morph.flat(t).length * 0.9, t]).sort((a, b) => a[0] - b[0]).slice(0, most).map((q) => q[1]);
  const words = (root) => Morph.kindred(root, plain(root)).map((t) => [Suggest.rankOf(t), t]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).map((r) => r[1]);

  function grow(root, list) {
    const nodes = new Map(), top = { id: root, root: true, to: [], from: [], rank: 0 }, whole = core(root);
    nodes.set(root, top);
    const visit = (t) => {
      if (t === whole) return top;
      if (nodes.has(t)) return nodes.get(t);
      const n = { id: t, to: [], from: [], rank: Suggest.rankOf(t) };
      nodes.set(t, n);
      for (const { t: up, part } of Morph.lineage(t, root, plain(root))) { const q = up === undefined ? top : visit(up); n.from.push({ q, part }); }
      n.depth = Math.max(...n.from.map((f) => f.q.depth || 0)) + 1;
      n.from[0].q.to.push(n);
      return n;
    };
    top.depth = 0;
    list.forEach(visit);
    return { top, nodes: [...nodes.values()] };
  }
  function rootsOf(p) { return [...new Set(p.parts.flatMap((id) => Morph.role(id) === 'root' ? [id] : []))].slice(0, 2); }
  function plan(p) {
    const roots = rootsOf(p), main = roots.map((r) => grow(r, [...(p.k === 'word' && !p.form ? [p.t] : p.form ? [p.base] : []), ...words(r)].filter((t, i, a) => a.indexOf(t) === i && (t === core(r) || Morph.flat(t).some((x) => core(x) === core(r))))));
    const group = roots.length === 1 ? KIN.find((g) => g.includes(core(roots[0]))) || [] : [], kin = [];
    for (const k of group) if (k !== core(roots[0])) { const id = Morph.rooty('^' + k) ? '^' + k : k, list = words(id); if (list.length) kin.push({ count: Morph.kindred(id, Suggest.permits).length, tree: grow(id, list) }); }
    return { main, kin: kin.sort((a, b) => b.count - a.count).map((k) => k.tree) };
  }

  function draw(p, add, small) {
    const { main, kin } = plan(p), trees = [...main, ...kin], row = small ? 33 : 36, tall = small ? 27 : 29, font = small ? 14 : 15, gap = small ? 28 : 42, g = document.createElement('canvas').getContext('2d'), box = make('div', 'graph'), lines = svg('svg', {}), labels = [], spots = new Map(), own = p.form ? p.base : p.t;
    const spell = (part) => part.split(' ').length > 2 ? '…' : part.split(' ').map((id) => Morph.isForm(id) ? Morph.FORMS[id.slice(1)].label : core(id)).join(' ');
    const measure = (text, weight, px) => { g.font = `${weight} ${px}px ${FONT}`; return Math.ceil(g.measureText(text).width); };
    const join = (d, cls, ...ends) => { const n = svg('path', { d, class: cls }); lines.append(n); for (const id of ends) spots.set(id, [...(spots.get(id) || []), n]); };
    const block = ({ top, nodes }, from) => {
      const done = new Set([top]), ready = (n) => { n.w = measure(core(n.id), 400, font) + 20; n.label = n.from.length ? spell(n.from[0].part) : ''; n.lw = n.label ? measure(n.label, 700, 12) : 0; };
      const place = (n, line, col) => {
        done.add(n);
        ready(n);
        n.col = col;
        col.wide[n.depth] = Math.max(col.wide[n.depth] || 0, n.w);
        col.room[n.depth] = Math.max(col.room[n.depth] || 0, n.lw);
        const under = n.to.filter((q) => !done.has(q)).sort((a, b) => a.rank - b.rank);
        if (!under.length) { n.row = line; return line + 1; }
        for (const q of under) line = place(q, line, col);
        n.row = (under[0].row + under[under.length - 1].row) / 2;
        return line;
      };
      const size = (n, seen = new Set()) => { seen.add(n); const under = n.to.filter((q) => !seen.has(q)); return under.length ? under.reduce((t, q) => t + size(q, seen), 0) : 1; };
      ready(top);
      const heads = [...top.to].sort((a, b) => a.rank - b.rank), sizes = heads.map((n) => size(n)), total = sizes.reduce((a, b) => a + b, 0), many = total > 24, count = many ? Math.max(2, Math.round(Math.sqrt(total * 0.19))) : 1, most = Math.ceil(total / count), cols = [];
      heads.forEach((n, i) => {
        let col = cols[cols.length - 1];
        if (!col || many && cols.length < count && col.lines + sizes[i] / 2 > most) cols.push(col = { wide: [], room: [], lines: 0, heads: [] });
        col.lines = place(n, col.lines, col);
        col.heads.push(n);
      });
      const first = heads[0], last = heads[heads.length - 1], drop = many ? 1.35 : 0;
      top.row = many || !first ? 0 : (first.row + last.row) / 2;
      top.x = 0;
      let right = top.w;
      cols.forEach((col, i) => {
        col.trunk = many ? i ? right + 34 : 24 : 0;
        const at = [];
        let edge = many ? col.trunk - 12 : top.w;
        for (let d = 1; d < col.wide.length; d++) { at[d] = edge + (col.room[d] || 0) + gap; edge = at[d] + (col.wide[d] || 0); }
        col.at = at;
        right = many && !i ? Math.max(edge, top.w) : edge;
      });
      const y = (n) => from + (n === top ? n.row : n.row + drop) * row + row / 2;
      for (const n of nodes) { n.y = y(n); if (n !== top) n.x = n.col.at[n.depth]; }
      const end = (n) => n.x - (n.label ? n.lw + 9 : 0);
      if (many) {
        const far = cols[cols.length - 1];
        if (cols.length > 1) join(`M${top.w} ${top.y}H${far.trunk - 8}`, '');
        for (const col of cols) { const low = col.heads[col.heads.length - 1].y - 8, x = col.trunk; join(col === cols[0] ? `M${x} ${top.y + tall / 2}V${low}` : `M${x - 8} ${top.y}Q${x} ${top.y} ${x} ${top.y + 8}V${low}`, ''); }
        for (const n of heads) join(`M${n.col.trunk} ${n.y - 8}Q${n.col.trunk} ${n.y} ${n.col.trunk + 8} ${n.y}H${end(n)}`, '', n, top);
      }
      for (const n of nodes) for (const [k, { q }] of n.from.entries()) {
        if (many && !k && q === top) continue;
        const x1 = q.x + q.w, room = n.col.room[n.depth], x2 = Math.min(end(n), n.x - (room ? room + 10 : 0)), bend = Math.max(10, Math.min(120, Math.abs(x2 - x1) * 0.55));
        join(`M${x1} ${q.y}C${x1 + bend} ${q.y} ${x2 - bend} ${n.y} ${x2} ${n.y}H${end(n)}`, k ? q.col === n.col ? 'also' : 'also far' : '', q, n);
      }
      return { wide: right, low: from + (many ? drop + Math.max(...cols.map((c) => c.lines)) : Math.max(1, cols.length ? cols[0].lines : 1)) * row };
    };
    let width = 0, height = 0, before = null;
    trees.forEach((tree, i) => {
      const made = block(tree, height + (i ? row * 0.45 : 0));
      width = Math.max(width, made.wide);
      height = made.low;
      if (i >= main.length) join(`M8 ${before.y + tall / 2}V${tree.top.y - tall / 2}`, 'kin', before, tree.top);
      before = tree.top;
      for (const n of tree.nodes) {
        const b = make('button', n.root && Morph.rooty(n.id) ? 'root' : '', core(n.id));
        b.type = 'button';
        Object.assign(b.style, { left: n.x + 'px', top: n.y - tall / 2 + 'px', width: n.w + 'px', height: tall + 'px', fontSize: font + 'px' });
        if (core(n.id) === own) { b.classList.add('own'); box.own = { x: n.x + n.w / 2, y: n.y }; }
        add(n.root && Morph.rooty(n.id) ? Morph.piece(n.id) : n.id, b);
        const light = (on) => () => { for (const s of spots.get(n) || []) s.classList.toggle('lit', on); };
        b.addEventListener('pointerenter', light(true));
        b.addEventListener('pointerleave', light(false));
        box.append(b);
        if (!n.label) continue;
        const t = svg('text', { x: n.x - 5, y: n.y + 4, 'text-anchor': 'end' });
        t.textContent = n.label;
        t.style.fill = shade(partColour(Morph.role(n.from[0].part.split(' ')[0])), look === THEMES.dark ? 0.42 : -0.34);
        labels.push(t);
      }
    });
    width = Math.ceil(width) + 4;
    height = Math.ceil(height);
    lines.setAttribute('width', width);
    lines.setAttribute('height', height);
    lines.append(...labels);
    box.prepend(lines);
    Object.assign(box.style, { width: width + 'px', height: height + 'px' });
    return { box, width, height, kin: kin.length > 0 };
  }
  function roam(map, made, told) {
    const PAD = 10, at = { x: PAD, y: PAD, k: 1 }, fingers = new Map(), { box, width, height } = made, span = () => [map.clientWidth, map.clientHeight];
    const whole = () => { const [w, h] = span(); return Math.min(1, (w - PAD * 2) / width, (h - PAD * 2) / height); }, least = () => Math.min(0.25, whole());
    const inside = (v, size, room) => { const far = room - size * at.k - PAD; return clamp(v, Math.min(PAD, far), Math.max(PAD, far)); };
    const settle = () => {
      const [w, h] = span();
      at.x = inside(at.x, width, w);
      at.y = inside(at.y, height, h);
      box.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.k})`;
      box.dataset.k = at.k;
      told(at.k);
    };
    const zoom = (k, x = map.clientWidth / 2, y = map.clientHeight / 2) => { k = clamp(k, least(), 2); at.x = x - (x - at.x) * k / at.k; at.y = y - (y - at.y) * k / at.k; at.k = k; settle(); };
    const face = (k) => { const [w, h] = span(), own = box.own || { x: 0, y: 0 }; at.k = k; at.x = own.x * k < w * 0.6 ? PAD : w / 2 - own.x * k; at.y = own.y * k < h * 0.6 ? PAD : h / 2 - own.y * k; settle(); };
    const here = (e) => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const release = (id) => { const d = drags.get(id); if (d) { clearTimeout(d.hold); drags.delete(id); } };
    map.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); zoom(at.k * Math.exp(-e.deltaY * (e.deltaMode ? 32 : 1) * (e.ctrlKey ? 0.01 : 0.0015)), ...here(e)); }, { passive: false });
    map.addEventListener('pointerdown', (e) => {
      const chip = e.target.closest('button');
      if (e.button || chip && e.pointerType === 'mouse') return;
      const [x, y] = here(e);
      fingers.set(e.pointerId, { x, y, going: false });
      if (!chip) map.setPointerCapture(e.pointerId);
      if (fingers.size < 2) return;
      e.stopPropagation();
      for (const [id, f] of fingers) { release(id); f.going = true; }
    }, true);
    map.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const [x, y] = here(e);
      if (!f.going && Math.hypot(x - f.x, y - f.y) < SLOP) return;
      e.stopPropagation();
      if (!f.going) { f.going = true; release(e.pointerId); map.classList.add('going'); }
      const other = [...fingers.values()].find((q) => q !== f);
      if (other) { const was = Math.hypot(f.x - other.x, f.y - other.y), now = Math.hypot(x - other.x, y - other.y); at.x += (x - f.x) / 2; at.y += (y - f.y) / 2; zoom(at.k * now / Math.max(20, was), (x + other.x) / 2, (y + other.y) / 2); } else { at.x += x - f.x; at.y += y - f.y; settle(); }
      f.x = x;
      f.y = y;
    }, true);
    const lift = (e) => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.going) e.stopPropagation(); if (!fingers.size) map.classList.remove('going'); };
    map.addEventListener('pointerup', lift, true);
    map.addEventListener('pointercancel', lift, true);
    return { zoom, settle, least, start: () => face(1), all: () => face(whole()), spread: () => face(Math.max(whole(), 0.6)) };
  }
  return { draw, roam, words, simple, plan };
})();
