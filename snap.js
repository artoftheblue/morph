const Snap = (() => {
  const REACH = UNIT * 6.5, CORE = '#fff3a3', GLOW = '#ffdc3c';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const across = (a, b) => Math.abs(a.x - b.x) - (a.w + b.w) / 2, down = (a, b) => Math.abs(a.y - b.y) - (a.h + b.h) / 2;
  const apart = (a, b) => Math.hypot(Math.max(0, across(a, b)), Math.max(0, down(a, b)));
  const beside = (a, b) => across(a, b) >= down(a, b);
  const near = (a, b, far) => beside(a, b) ? across(a, b) < far && down(a, b) < -0.2 * Math.min(a.h, b.h) : down(a, b) < far * 0.5 && across(a, b) < -0.35 * Math.min(a.w, b.w);
  const pace = (a, b) => beside(a, b) ? across(a, b) : 1e4 + down(a, b);
  const span = (c) => c.look ? c.look.w : c.w;
  const drawn = (c) => ({ x: c.x + (c.tx || 0), y: c.y + (c.ty || 0), w: span(c), h: c.h });
  const active = () => [...drags.values()].filter((d) => d.chip && !d.group && d.moved && d.chip.held && !d.over);
  const open = (d) => chips.filter((o) => o !== d.chip && !o.held && !o.join);
  let on = true, looked = null, grip = UNIT, pull = 0.4, lit = true;

  function fits(d, o) {
    if (!d.fits) d.fits = new Map();
    const c = d.chip, known = d.fits.get(o);
    if (known && known.p === o.p && known.own === c.p) return known;
    const found = { p: o.p, own: c.p, left: Morph.merge(c.p, o.p, false), right: Morph.merge(o.p, c.p, false) };
    found.real = !!(found.left || found.right);
    found.sides = [found.left && Suggest.allows(found.left) ? [c.p, o.p, found.left] : null, found.right && Suggest.allows(found.right) ? [o.p, c.p, found.right] : null].filter(Boolean).map((m) => Morph.seats(...m).first === c.p ? -1 : 1);
    found.lean = found.sides.length && found.sides.every((s) => s === found.sides[0]) ? found.sides[0] : 0;
    found.looks = [null, null];
    found.any = !!(found.left && Suggest.allows(found.left) || found.right && Suggest.allows(found.right));
    d.fits.set(o, found);
    return found;
  }
  function looks(d, o, p, left) {
    const f = fits(d, o), n = left ? 0 : 1;
    if (f.looks[n] && f.looks[n].p === p) return f.looks[n];
    const [a, b] = Morph.guises(left ? d.chip.p : o.p, left ? o.p : d.chip.p, p);
    return f.looks[n] = { p, held: left ? a : b, other: left ? b : a };
  }
  function wanted(d) {
    if (d.match) return d.match;
    if (!d.fits) return null;
    const c = d.chip, close = open(d).filter((o) => d.fits.has(o) && d.fits.get(o).any).map((o) => ({ o, far: apart(c, o) })).filter((h) => h.far < REACH * 0.7).sort((p, q) => p.far - q.far)[0];
    return close ? joined(d, close.o) : null;
  }
  function joined(d, o) {
    const f = fits(d, o), left = d.chip.x <= o.x;
    if (!f.real) return null;
    const first = left ? f.left : f.right;
    return { o, p: first || (left ? f.right : f.left), left: first ? left : !left };
  }
  function match(d) {
    const c = d.chip, others = open(d);
    if (!d.asleep) d.asleep = new Set(others.filter((o) => near(c, o, grip)));
    for (const o of d.asleep) if (apart(c, o) > Math.max(grip * 1.1, 4)) d.asleep.delete(o);
    const under = others.map((o) => ({ o, area: Math.max(0, -across(c, o)) * Math.max(0, -down(c, o)) })).filter((h) => h.area > 0).sort((a, b) => b.area - a.area);
    for (const { o } of under) { const m = joined(d, o); if (m) return m; }
    const top = under[0];
    if (loose && top && top.area > 0.15 * Math.min(c.w * c.h, top.o.w * top.o.h)) {
      const left = c.x <= top.o.x;
      return { o: top.o, p: left ? Morph.merge(c.p, top.o.p, true) : Morph.merge(top.o.p, c.p, true), left };
    }
    if (top || !on) return null;
    const close = others.filter((o) => !d.asleep.has(o) && near(c, o, d.match && d.match.o === o ? grip * 1.3 : grip)).sort((a, b) => pace(c, a) - pace(c, b));
    for (const o of close) if (fits(d, o).any) return joined(d, o);
    return null;
  }
  function look(p) {
    if (looked && looked.p === p || !looked && !p) return;
    looked = p ? { p, chip: { p }, fits: new Map() } : null;
    wake();
  }

  function spring(c, axis, to, dt) {
    const at = 't' + axis, speed = 'v' + axis;
    for (let i = 0; i < 3; i++) {
      c[speed] = (c[speed] || 0) + ((to - (c[at] || 0)) * (500 + 2100 * pull) - (c[speed] || 0) * (36 + 26 * pull)) * dt / 3;
      c[at] = (c[at] || 0) + c[speed] * dt / 3;
    }
  }
  function step(dt) {
    const live = on ? active() : [], stop = performance.now() + 5, to = new Map(), rate = (k) => Math.min(1, dt * k), hint = on && !live.length && !drags.size && Suggest.ready() ? looked : null;
    for (const d of live) for (const o of open(d)) {
      if (performance.now() > stop) break;
      if (Suggest.ready()) fits(d, o);
    }
    if (hint) for (const o of chips) {
      if (performance.now() > stop) break;
      if (!o.join) fits(hint, o);
    }
    const veils = new Map();
    for (const d of live) {
      const w = wanted(d);
      if (!w || !w.p || w.p.k !== 'word') continue;
      const q = looks(d, w.o, w.p, w.left);
      veils.set(d.chip, q.held);
      veils.set(w.o, q.other);
    }
    for (const c of chips) if (veils.has(c) ? veils.get(c) !== c.veiled : c.veiled) veil(c, veils.get(c) || null);
    for (const d of live) {
      const now = d.match ? d.match.o : null;
      if (now && now !== d.docked) playSound('dock');
      d.docked = now;
      if (!now) continue;
      const c = d.chip, o = now, flat = beside(c, o), side = flat ? (c.x <= o.x ? -1 : 1) : 0, rise = flat ? 0 : c.y <= o.y ? -1 : 1, close = clamp(1 - apart(c, o) / Math.max(1, flat ? grip : grip * 0.5), 0, 1), hold = pull ** 0.8 * (0.8 + 0.18 * close), shake = still.matches ? 0 : UNIT * 0.06 * pull, tilt = UNIT * 0.16 * pull;
      to.set(c, { x: (flat ? o.x + side * (span(o) + span(c)) / 2 - c.x : 0) * hold + (Math.random() - 0.5) * shake, y: (flat ? o.y - c.y : o.y + rise * (o.h + c.h) / 2 - c.y) * hold + (Math.random() - 0.5) * shake });
      to.set(o, { x: side * tilt + (Math.random() - 0.5) * shake, y: rise * tilt + (Math.random() - 0.5) * shake });
    }
    crackle(Math.max(0, ...live.map((d) => d.match ? 1 : Math.max(0, ...open(d).filter((o) => d.fits && d.fits.has(o) && d.fits.get(o).any).map((o) => (1 - apart(d.chip, o) / REACH) * 0.7)))));
    let busy = false;
    for (const c of chips) {
      const suits = live.some((d) => d.chip !== c && d.fits && d.fits.has(c) && d.fits.get(c).any) || !!hint && hint.fits.has(c) && hint.fits.get(c).any, choosy = !c.held && !suits && live.some((d) => d.fits && [...d.fits.values()].some((f) => f.any)), t = to.get(c) || { x: 0, y: 0 };
      const told = suits ? live.find((d) => d.chip !== c && d.fits && d.fits.has(c) && d.fits.get(c).any) : null, source = told ? told.fits.get(c) : hint && suits ? hint.fits.get(c) : null, mine = live.find((d) => d.chip === c), goal = mine && mine.match ? fits(mine, mine.match.o) : null;
      if (source) c.slot = told && told.match && told.match.o === c ? null : source.own;
      if (source) c.lean = source.lean; else if (goal) c.lean = -goal.lean; else if (!c.fit && !c.glow) c.lean = 0;
      c.fit = (c.fit || 0) + ((suits ? 1 : 0) - (c.fit || 0)) * rate(16);
      c.dim = (c.dim || 0) + ((choosy ? 1 : 0) - (c.dim || 0)) * rate(16);
      if (to.has(c) || c.tx || c.ty) { spring(c, 'x', t.x, dt); spring(c, 'y', t.y, dt); }
      if (!suits && c.fit < 0.01) c.fit = 0;
      if (!choosy && c.dim < 0.01) c.dim = 0;
      if (!to.has(c) && Math.hypot(c.tx || 0, c.ty || 0) < 0.15 && Math.hypot(c.vx || 0, c.vy || 0) < 8) c.tx = c.ty = c.vx = c.vy = 0;
      busy = busy || c.fit > 0 || c.dim > 0 || !!c.tx || !!c.ty;
    }
    return busy || !!hint && hint.fits.size < chips.length;
  }

  const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function bolt(g, a, b, next, wide, power) {
    let line = [a, b];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    for (let sway = Math.min(long * 0.24, UNIT * 0.8), k = long > UNIT * 2 ? 4 : 3; k; k--, sway *= 0.52) {
      const out = [line[0]];
      for (let i = 1; i < line.length; i++) {
        const p = line[i - 1], q = line[i], push = (next() - 0.5) * 2 * sway, n = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        out.push({ x: (p.x + q.x) / 2 - (q.y - p.y) / n * push, y: (p.y + q.y) / 2 + (q.x - p.x) / n * push }, q);
      }
      line = out;
    }
    g.beginPath();
    line.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
    const firm = Math.min(1, 0.35 + 0.65 * power);
    for (const [tone, alpha, size] of [[GLOW, 0.2 * power, 6], [GLOW, 0.75 * firm, 2.1], [CORE, firm, 1.15]]) {
      g.strokeStyle = tone;
      g.globalAlpha = alpha;
      g.lineWidth = wide * size;
      g.stroke();
    }
  }
  function ends(a, b, next) {
    const mix2 = (lo, hi, t) => lo + (hi - lo) * t, spread = next();
    if (beside(a, b)) {
      const s = a.x < b.x ? 1 : -1, y = (r, v) => clamp(v, r.y - r.h * 0.4, r.y + r.h * 0.4), mid = mix2(Math.max(a.y - a.h / 2, b.y - b.h / 2), Math.min(a.y + a.h / 2, b.y + b.h / 2), spread);
      return [{ x: a.x + s * a.w / 2, y: y(a, mid) }, { x: b.x - s * b.w / 2, y: y(b, mid + (next() - 0.5) * UNIT * 0.9) }];
    }
    const s = a.y < b.y ? 1 : -1, x = (r, v) => clamp(v, r.x - r.w * 0.45, r.x + r.w * 0.45), mid = mix2(Math.max(a.x - a.w / 2, b.x - b.w / 2), Math.min(a.x + a.w / 2, b.x + b.w / 2), spread);
    return [{ x: x(a, mid), y: a.y + s * a.h / 2 }, { x: x(b, mid + (next() - 0.5) * UNIT), y: b.y - s * b.h / 2 }];
  }
  function draw() {
    if (!on || !lit) return;
    const g = ctx2d(), tick = still.matches ? 1 : Math.floor(performance.now() / 50), wide = Math.max(UNIT * 0.06, 1.5 / scaleNow());
    g.save();
    g.lineCap = g.lineJoin = 'round';
    for (const d of active()) {
      if (!d.fits) continue;
      const a = drawn(d.chip), close = open(d).filter((o) => d.fits.has(o) && d.fits.get(o).any || d.match && d.match.o === o).map((o) => ({ o, far: apart(a, drawn(o)) })).filter((h) => h.far < REACH).sort((p, q) => p.far - q.far).slice(0, 3);
      for (const { o, far } of close) {
        const b = drawn(o), sure = d.match && d.match.o === o, power = sure ? 1 : (1 - far / REACH) ** 1.4 * (d.match ? 0.35 : 0.9), next = dice(tick * 977 + o.id * 131);
        if (sure) for (let i = 0; i < 4; i++) {
          const flat = beside(a, b), s = i % 2 ? 1 : -1, reach = 0.25 + next() * 0.35, wrap = (r, q) => flat ? { x: r.x + Math.sign(q.x - r.x) * r.w * (0.5 - reach * 0.4), y: r.y + s * (r.h / 2 + UNIT * 0.06) } : { x: r.x + s * (r.w / 2 + UNIT * 0.06), y: r.y + Math.sign(q.y - r.y) * r.h * (0.5 - reach * 0.4) };
          bolt(g, wrap(a, b), wrap(b, a), next, wide * 1.1, 0.9);
        }
        if (sure && beside(a, b) && across(a, b) < UNIT * 0.35) {
          const x = (a.x < b.x ? a.x + a.w / 2 + b.x - b.w / 2 : a.x - a.w / 2 + b.x + b.w / 2) / 2, top = Math.max(a.y - a.h / 2, b.y - b.h / 2) - UNIT * 0.3, low = Math.min(a.y + a.h / 2, b.y + b.h / 2) + UNIT * 0.3;
          for (let i = 0; i < 2; i++) bolt(g, { x: x + (next() - 0.5) * UNIT * 0.3, y: top }, { x: x + (next() - 0.5) * UNIT * 0.3, y: low }, next, wide * 1.4, 1);
          continue;
        }
        const n = sure ? 3 : power > 0.35 ? 2 : 1, lean = d.fits.has(o) ? d.fits.get(o).lean : 0, astray = lean && beside(a, b) && Math.sign(a.x - b.x) !== lean;
        for (let i = 0; i < n; i++) { const luck = next(), [p, q] = ends(a, b, next);
          if (astray) Object.assign(q, { x: b.x + lean * b.w * (0.36 + next() * 0.12), y: b.y + (i % 2 ? 1 : -1) * b.h / 2 });
          if (still.matches || luck < 0.4 + power) bolt(g, p, q, next, wide * (0.65 + 0.6 * power), power); }
      }
    }
    g.restore();
  }
  function halo(g, c, w, r, alpha) {
    const beat = still.matches ? 1 : 0.85 + 0.15 * Math.sin(performance.now() / 170), lit = Math.max((c.fit || 0) * 0.85 * beat, on ? c.glow || 0 : 0);
    if (lit <= 0) return;
    const lean = c.lean || 0;
    if (lean && c.slot && !c.held) {
      const wide = c.h * 0.6, gap = 10, tone = shade(colourOf(c.slot) || '#888888', document.documentElement.dataset.theme === 'dark' ? 0.3 : 0);
      g.beginPath();
      g.roundRect(lean < 0 ? -gap - wide : w + gap, c.h * 0.06, wide, c.h * 0.88, rounded(c.slot) ? c.h * 0.22 : c.h * 0.08);
      g.fillStyle = tone;
      g.globalAlpha = alpha * lit * 0.3;
      g.fill();
      g.lineWidth = 2.6;
      g.setLineDash([7, 5]);
      g.strokeStyle = tone;
      g.globalAlpha = alpha * lit;
      g.stroke();
      g.setLineDash([]);
    }
    for (const [out, wide, part, tone] of [[6, 10, 0.26, GLOW], [3.6, 4.6, 0.9, GLOW], [3.6, 2.4, 1, CORE]]) {
      g.beginPath();
      g.roundRect(-out, -out, w + out * 2, c.h + out * 2, r + out);
      g.lineWidth = wide;
      g.strokeStyle = tone;
      g.globalAlpha = alpha * lit * part;
      g.stroke();
    }
    g.globalAlpha = alpha;
  }
  return { match, step, draw, halo, look, set: (v) => { on = v; if (!v) crackle(0); wake(); },
    tune: ({ pull: p, reach, sparks }) => { pull = p / 100; grip = UNIT * 3 * reach / 100; lit = sparks === 'on'; }, get pull() { return pull; }, get grip() { return grip; }, get on() { return on; }, get looked() { return looked; } };
})();
setHints(stored(HINT_KEY) !== false);
setTune({});
