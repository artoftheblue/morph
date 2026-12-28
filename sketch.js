const COLOURS = {
  n: '#6BB858', v: '#AF5F63', a: '#CAB94C', r: '#8F5FAF', x: '#5FA2BC',
  prefix: '#BCA05F', suffix: '#74CED9', infix: '#74CED9', root: '#78CD63', stem: '#93A88E', form: '#D070A0', unknown: '#666666',
};
const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const HELP = ['Drag chips together to combine them', `Double ${TOUCH ? 'tap' : 'click'} a seam to split a word there`, `${TOUCH ? 'Hold' : 'Right click'} a chip to see what it means`];
const SAVE_KEY = 'morpholizer-board';
const TAP_MS = 350, HOLD_MS = 500, IMMUNE_MS = 500, SLOP = 7;

const el = (id) => document.getElementById(id);
const typed = el('typed'), maker = el('maker'), menu = el('menu'), status = el('status');

let chips = [], sparks = [], shelf = [], readings = [];
let U = 32, panel = { x: 0, y: 0, w: 0, h: 0 }, lift = 0;
let ready = false, menuChip = null, hover = null, seam = 0, lastTap = null, family = 0, idle = 0, saveTimer = 0;
const drags = new Map(), touching = new Set();
let ids = 0, jam = 0;

const audio = { ctx: null, clips: {}, last: 0 };
const SOUNDS = { collide: 'collide', remove: 'delete_word', merge: 'merge', menu: 'open_menu', pick: 'pick_up', put: 'put_down', split: 'split_word' };

function unlockAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio.ctx = new Ctx();
  for (const k in SOUNDS) {
    fetch(`sounds/${SOUNDS[k]}.mp3`).then((r) => r.arrayBuffer()).then((b) => audio.ctx.decodeAudioData(b)).then((b) => { audio.clips[k] = b; }).catch(() => {});
  }
}
function playSound(name, volume = 1) {
  const clip = audio.clips[name];
  if (!clip) return;
  if (name === 'collide') {
    if (performance.now() - audio.last < 70) return;
    audio.last = performance.now();
  }
  const source = audio.ctx.createBufferSource(), gain = audio.ctx.createGain();
  source.buffer = clip;
  source.playbackRate.value = 0.8 + Math.random() * 0.4;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.ctx.destination);
  source.start();
}

const ctx2d = () => drawingContext;
const clamp = (v, lo, hi) => hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
const colourOf = (p) => COLOURS[p.k === 'word' ? p.pos : p.k];
const partColour = (role) => COLOURS[role] || COLOURS.root;
const rounded = (p) => p.k === 'word' || p.k === 'unknown';
function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by));
  return `rgb(${c})`;
}

function measure(p, size, limit) {
  const g = ctx2d();
  g.save();
  g.font = `${size}px ${FONT}`;
  const segs = p.parts.length > 1 ? Morph.segments(p) : null;
  let w, s = size, parts = null;
  if (segs) {
    w = 0;
    parts = segs.map((q, i) => {
      const left = i ? 0.2 : 0.8, right = i < segs.length - 1 ? 0.2 : 0.8;
      const wide = q.text ? g.measureText(q.text).width + (left + right) * size : size * 0.75;
      const x = w;
      w += wide;
      return { x, w: wide, left: left * size, text: q.text, role: q.role };
    });
  } else w = g.measureText(p.t).width + size * 1.6;
  g.restore();
  if (w > limit) {
    const k = limit / w;
    s = size * k; w = limit;
    if (parts) for (const q of parts) { q.x *= k; q.w *= k; q.left *= k; }
  }
  return { w: Math.max(w, s * 1.95), h: s * 1.95, s, parts };
}

function makeChip(p, x, y) {
  const c = { id: ++ids, p, x, y, vx: 0, vy: 0, born: performance.now(), pop: 0, fam: 0, held: false };
  sizeChip(c);
  chips.push(c);
  wake();
  return c;
}
const sizeChip = (c) => { const m = measure(c.p, U, width - 24); c.w = m.w; c.h = m.h; c.s = m.s; c.parts = m.parts; };
const removeChip = (c) => {
  chips = chips.filter((o) => o !== c);
  if (menuChip === c) closeMenu();
  if (hover === c) { hover = null; seam = 0; }
};

function layout() {
  U = clamp(Math.min(width, height * 1.5) * 0.03, 21, 34);
  const wide = width >= 640;
  const pw = wide ? Math.min(500, width * 0.46) : width;
  const pad = 12, gap = 8, inner = pw - pad * 2;
  shelf = [];
  const rows = (items, size) => {
    const out = [[]];
    let x = 0;
    for (const p of items) {
      const m = measure(p, size, inner);
      if (x && x + m.w > inner) { out.push([]); x = 0; }
      out[out.length - 1].push({ p, ...m });
      x += m.w + gap;
    }
    return out;
  };
  const formRows = rows(Object.keys(Morph.FORMS).map(Morph.formPiece), U * (wide ? 0.56 : 0.62));
  const wordRows = readings.length ? rows(readings, readings.length > 3 ? U * 0.8 : U) : [[]];
  let y = pad;
  const place = (list, low) => {
    for (const row of list) {
      const w = row.reduce((a, c) => a + c.w + gap, -gap), h = Math.max(low, ...row.map((c) => c.h));
      let x = (pw - w) / 2;
      for (const c of row) { shelf.push({ ...c, x: x + c.w / 2, y: y + h / 2 }); x += c.w + gap; }
      y += h + gap;
    }
  };
  place(formRows, 0);
  y += 4;
  place(wordRows, U * 1.95);
  y += 4;
  const inputY = y;
  y += 44 + pad;
  panel = { x: width - pw, y: height - y, w: pw, h: y };
  for (const c of shelf) { c.x += panel.x; c.y += panel.y; }
  maker.style.left = panel.x + pad + 'px';
  maker.style.width = inner + 'px';
  maker.style.top = panel.y + inputY - lift + 'px';
}

function refresh() {
  const text = typed.value.trim();
  readings = ready ? Morph.read(text || 'word') : [];
  layout();
  wake();
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('stage');
  pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
  bindPointer(c.elt);
  layout();
  download('words.txt', 'text').then((t) => {
    Morph.load(t);
    ready = true;
    status.hidden = true;
    restore();
    refresh();
    const work = () => { if (Morph.index(12)) refresh(); else setTimeout(work, 4); };
    setTimeout(work, 50);
  }).catch(() => { status.textContent = 'The word list could not be loaded. Reload the page to try again.'; });
}

function windowResized() {
  const fx = windowWidth / width, fy = windowHeight / height;
  resizeCanvas(windowWidth, windowHeight);
  layout();
  for (const c of chips) { c.x *= fx; c.y *= fy; sizeChip(c); }
  placeMenu();
  wake();
}

function wake() { idle = 0; if (!isLooping()) { loop(); } }

function draw() {
  const dt = Math.min(deltaTime || 16, 34) / 1000;
  step(dt);
  background(255);
  drawHelp();
  for (const c of chips) if (!c.held) drawChip(c, c.x, c.y, c.w, c.h, c.s, c.pop);
  drawPanel();
  for (const c of chips) if (c.held) drawChip(c, c.x, c.y, c.w, c.h, c.s, 1.1);
  drawSparks(dt);
  placeMenu();
  const busy = drags.size || sparks.length || jam > 1.5 || chips.some((c) => c.pop < 1 || Math.hypot(c.vx, c.vy) > 2);
  idle = busy ? 0 : idle + 1;
  if (idle > 40) noLoop();
}

function drawHelp() {
  if (!ready) return;
  const g = ctx2d();
  const room = width >= 640 ? width * 0.8 : width - 32;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e3e3ec';
  let s = clamp(width * 0.034, 18, 54);
  g.font = `${s}px ${FONT}`;
  const widest = Math.max(...HELP.map((t) => g.measureText(t).width));
  if (widest > room) s *= room / widest;
  g.font = `${s}px ${FONT}`;
  const mid = (width >= 640 ? height * 0.9 : panel.y) / 2;
  HELP.forEach((t, i) => g.fillText(t, width / 2, mid + (i - 1) * s * 1.7));
  g.restore();
}

function drawChip(c, x, y, w, h, s, scale) {
  const g = ctx2d(), p = c.p, base = colourOf(p);
  const depth = s * 0.16, r = rounded(p) ? h * 0.42 : s * 0.12;
  g.save();
  g.translate(x, y);
  const k = scale < 1 ? 0.6 + 0.4 * (1 - Math.pow(1 - scale, 3)) : scale;
  g.scale(k, k);
  g.translate(-w / 2, -h / 2);
  const box = (dy, hh) => { g.beginPath(); g.roundRect(0, dy, w, hh, r); };
  if (c.parts) { drawParts(g, c, w, h, s, depth, box); g.restore(); return; }
  box(depth, h - depth);
  g.fillStyle = shade(base, -0.38);
  g.fill();
  box(0, h - depth);
  const fill = g.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, shade(base, 0.1));
  fill.addColorStop(1, shade(base, -0.08));
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = Math.max(1, s * 0.04);
  g.strokeStyle = shade(base, -0.22);
  g.stroke();
  inkFor(g, s);
  g.textAlign = 'center';
  g.fillText(p.t, w / 2, (h - depth) / 2 + s * 0.04);
  g.restore();
}

function inkFor(g, s) {
  g.fillStyle = '#fff';
  g.font = `${s}px ${FONT}`;
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = s * 0.1;
  g.shadowOffsetY = s * 0.05 * pixelDensity();
}

function drawParts(g, c, w, h, s, depth, box) {
  const p = c.p, face = h - depth, open = c.open || 0;
  const rim = p.k === 'word' ? shade(colourOf(p), -0.3) : '#6d6f86';
  g.save();
  box(depth, face);
  g.fillStyle = rim;
  g.fill();
  box(0, face);
  g.clip();
  for (const q of c.parts) {
    const base = partColour(q.role);
    const fill = g.createLinearGradient(0, 0, 0, face);
    fill.addColorStop(0, shade(base, 0.08));
    fill.addColorStop(1, shade(base, -0.1));
    g.fillStyle = fill;
    g.fillRect(q.x, 0, q.w + 1, face);
  }
  g.lineWidth = Math.max(1, s * 0.045);
  for (const q of c.parts.slice(1)) {
    g.strokeStyle = 'rgba(30,30,50,.34)';
    g.beginPath(); g.moveTo(q.x, 0); g.lineTo(q.x, face); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.beginPath(); g.moveTo(q.x + g.lineWidth, 0); g.lineTo(q.x + g.lineWidth, face); g.stroke();
  }
  g.restore();
  box(0, face);
  g.lineWidth = Math.max(1, s * 0.04);
  g.strokeStyle = rim;
  if (p.k === 'stem') g.setLineDash([s * 0.2, s * 0.14]);
  g.stroke();
  g.setLineDash([]);
  g.save();
  inkFor(g, s);
  g.textAlign = 'left';
  for (const q of c.parts) if (q.text) g.fillText(q.text, q.x + q.left, face / 2 + s * 0.04);
  g.restore();
  if (open > 0.02 && c.parts[c.seam]) {
    const wide = s * 0.16 * open;
    g.fillStyle = '#fff';
    g.fillRect(c.parts[c.seam].x - wide / 2, -2, wide, h + 4);
  }
}

function seamAt(c, x, reach) {
  if (!c || !c.parts) return 0;
  const at = x - (c.x - c.w / 2);
  let best = 0, near = reach;
  c.parts.forEach((q, i) => { const d = Math.abs(q.x - at); if (i && d <= near) { near = d; best = i; } });
  return best;
}
const seamReach = (c, touch) => touch ? 17 : Math.max(7, c.s * 0.32);

function drawPanel() {
  const g = ctx2d();
  g.save();
  g.translate(0, -lift);
  g.fillStyle = '#dcdde9';
  g.strokeStyle = '#a5a6c2';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(panel.x, panel.y, panel.w + 4, panel.h + 4 + lift, [8, 0, 0, 0]);
  g.fill();
  g.stroke();
  for (const c of shelf) drawChip(c, c.x, c.y, c.w, c.h, c.s, 1);
  g.restore();
}

function burst(x, y, colour) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * TWO_PI, v = U * (3 + Math.random() * 6);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, r: U * (0.06 + Math.random() * 0.12), colour });
  }
}
function drawSparks(dt) {
  const g = ctx2d();
  g.save();
  for (const s of sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.95; s.vy *= 0.95; s.life -= dt * 1.9;
    if (s.life <= 0) continue;
    g.globalAlpha = s.life;
    g.fillStyle = s.colour;
    g.beginPath();
    g.arc(s.x, s.y, s.r * (0.4 + s.life), 0, TWO_PI);
    g.fill();
  }
  g.restore();
  sparks = sparks.filter((s) => s.life > 0);
}

function step(dt) {
  const damp = Math.exp(-1.7 * dt);
  for (const c of chips) {
    c.pop = Math.min(1, c.pop + dt * 5);
    const target = hover === c && seam && !c.held ? 1 : 0;
    if (target) c.seam = seam;
    c.open = (c.open || 0) + (target - (c.open || 0)) * Math.min(1, dt * 16);
    if (c.held) continue;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.vx *= damp; c.vy *= damp;
    contain(c);
  }
  const now = new Set();
  jam = 0;
  for (let round = 0; round < 4; round++) settle(now, round);
  touching.clear();
  for (const k of now) touching.add(k);
}

function settle(now, round) {
  const list = chips.slice();
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.held || b.held || a.gone || b.gone) continue;
    const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
    if (ox <= 0 || oy <= 0) continue;
    const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
    const fresh = !touching.has(key) && !now.has(key);
    if (fresh && tryFuse(a, b)) continue;
    now.add(key);
    shove(a, b, ox, oy, fresh);
    if (round === 3) {
      const depth = Math.min(ox, oy), axis = Math.random() < 0.8 === ox < oy ? 'x' : 'y', dir = Math.sign(b[axis] - a[axis]) || 1;
      jam = Math.max(jam, depth);
      if (depth > 3) { a['v' + axis] -= dir * depth * 2; b['v' + axis] += dir * depth * 2; }
    }
  }
  for (const c of chips) if (!c.held) contain(c);
}

function contain(c) {
  const hw = c.w / 2, hh = c.h / 2, e = 4;
  const bounce = (axis) => { c['v' + axis] *= -0.5; };
  const ox = c.x + hw - (panel.x - e), oy = c.y + hh - (panel.y - e);
  if (ox > 0 && oy > 0) {
    if (panel.x - e >= c.w + e * 2 && ox < oy) { c.x -= ox; if (c.vx > 0) bounce('x'); } else { c.y -= oy; if (c.vy > 0) bounce('y'); }
  }
  if (c.x < hw + e) { c.x = hw + e; if (c.vx < 0) bounce('x'); }
  if (c.x > width - hw - e) { c.x = Math.max(hw + e, width - hw - e); if (c.vx > 0) bounce('x'); }
  if (c.y < hh + e) { c.y = hh + e; if (c.vy < 0) bounce('y'); }
  if (c.y > height - hh - e) { c.y = height - hh - e; if (c.vy > 0) bounce('y'); }
}

function shove(a, b, ox, oy, fresh) {
  const axis = ox < oy ? 'x' : 'y', depth = Math.min(ox, oy);
  const dir = Math.sign(b[axis] - a[axis]) || (Math.random() < 0.5 ? -1 : 1);
  const move = Math.min(depth, U * 0.35) / 2;
  a[axis] -= dir * move; b[axis] += dir * move;
  const v = 'v' + axis, rel = (b[v] - a[v]) * dir;
  if (rel < 0) { const j = rel * 0.72 * dir; a[v] += j; b[v] -= j; }
  if (fresh) {
    if (rel > -20) { a[v] -= dir * U * 0.9; b[v] += dir * U * 0.9; }
    playSound('collide', clamp(Math.abs(rel) / 500, 0.25, 0.9));
  }
}

function tryFuse(a, b) {
  const t = performance.now();
  if (a.fam && a.fam === b.fam) return false;
  if (t - a.born < IMMUNE_MS || t - b.born < IMMUNE_MS) return false;
  const [l, r] = a.x <= b.x ? [a, b] : [b, a];
  const p = Morph.merge(l.p, r.p);
  if (!p) return false;
  a.gone = b.gone = true;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  removeChip(a); removeChip(b);
  const c = makeChip(p, x, y);
  contain(c);
  const angle = Math.random() * TWO_PI;
  c.vx = Math.cos(angle) * U; c.vy = Math.sin(angle) * U;
  burst(c.x, c.y, colourOf(p));
  playSound('merge');
  saveBoard();
  return true;
}

function cutChip(c, at) {
  const x = c.x - c.w / 2 + c.parts[at].x;
  const pieces = Morph.cut(c.p, at);
  if (pieces.length > 2) { scatter(c, pieces); return; }
  const fam = ++family, gap = U * 0.25;
  removeChip(c);
  const [l, r] = pieces.map((p) => makeChip(p, c.x, c.y));
  l.x = x - gap - l.w / 2;
  r.x = x + gap + r.w / 2;
  if (l.x < l.w / 2 + 4) { const d = l.w / 2 + 4 - l.x; l.x += d; r.x += d; }
  if (r.x > width - r.w / 2 - 4) { const d = r.x - (width - r.w / 2 - 4); l.x -= d; r.x -= d; }
  l.vx = -U * 3.2; r.vx = U * 3.2;
  for (const m of [l, r]) { m.fam = fam; m.pop = 0.6; contain(m); }
  playSound('split');
  saveBoard();
}

const splitChip = (c) => scatter(c, Morph.split(c.p));

function scatter(c, parts) {
  if (!parts.length) return;
  const fam = ++family, gap = U * 0.3;
  removeChip(c);
  const made = parts.map((p) => makeChip(p, c.x, c.y));
  const total = made.reduce((s, m) => s + m.w + gap, -gap);
  let x = clamp(c.x - total / 2, 4, width - total - 4);
  made.forEach((m, i) => {
    m.fam = fam;
    m.x = clamp(x + m.w / 2, m.w / 2 + 4, width - m.w / 2 - 4);
    x += m.w + gap;
    const f = made.length > 1 ? i / (made.length - 1) * 2 - 1 : 0;
    m.vx = f * U * 4;
    m.vy = (i % 2 ? 1 : -1) * U * 2.2;
    contain(m);
  });
  playSound('split');
  saveBoard();
}

function deleteChip(c) { removeChip(c); playSound('remove'); saveBoard(); wake(); }

function dropChip(c) {
  c.held = false;
  c.vx = c.vy = 0;
  c.born = -1e9;
  contain(c);
  playSound('put');
  const under = chips.filter((o) => o !== c && !o.held).map((o) => ({
    o, area: Math.max(0, (o.w + c.w) / 2 - Math.abs(o.x - c.x)) * Math.max(0, (o.h + c.h) / 2 - Math.abs(o.y - c.y)),
  })).filter((h) => h.area > 0).sort((a, b) => b.area - a.area);
  for (const { o } of under) { o.born = -1e9; if (tryFuse(c, o)) return; }
  saveBoard();
}

const boardAt = (x, y) => { for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; if (Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2) return c; } return null; };
const inPanel = (x, y) => x >= panel.x && y >= panel.y - lift;
const shelfAt = (x, y) => shelf.find((c) => Math.abs(x - c.x) <= c.w / 2 && Math.abs(y + lift - c.y) <= c.h / 2);

function bindPointer(node) {
  node.addEventListener('pointerdown', (e) => {
    unlockAudio();
    closeMenu();
    wake();
    if (e.button || !ready) return;
    if (document.activeElement === typed && !inPanel(e.clientX, e.clientY)) typed.blur();
    const x = e.clientX, y = e.clientY;
    const d = { x, y, px: x, py: y, moved: false, chip: null, source: null, hold: 0 };
    if (inPanel(x, y)) d.source = shelfAt(x, y);
    else d.chip = boardAt(x, y);
    if (!d.chip && !d.source) return;
    if (d.chip && d.chip.held) return;
    e.preventDefault();
    try { node.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType !== 'mouse') d.hold = setTimeout(() => { if (!d.moved && (d.source || chips.includes(d.chip))) { drags.delete(e.pointerId); lastTap = null; openMenu(d.chip || d.source); } }, HOLD_MS);
    drags.set(e.pointerId, d);
  });
  node.addEventListener('pointermove', (e) => {
    const x = e.clientX, y = e.clientY, d = drags.get(e.pointerId);
    if (!d) {
      if (e.pointerType === 'mouse') {
        const was = hover, wasSeam = seam;
        hover = inPanel(x, y) ? null : boardAt(x, y);
        seam = hover ? seamAt(hover, x, seamReach(hover, false)) : 0;
        node.style.cursor = seam ? 'col-resize' : hover || (inPanel(x, y) && shelfAt(x, y)) ? 'grab' : '';
        if (was !== hover || wasSeam !== seam) wake();
      }
      return;
    }
    if (!d.moved) {
      if (Math.hypot(x - d.x, y - d.y) < SLOP) return;
      if (d.chip && !chips.includes(d.chip)) { clearTimeout(d.hold); drags.delete(e.pointerId); return; }
      d.moved = true;
      clearTimeout(d.hold);
      if (d.source) { d.chip = makeChip({ ...d.source.p }, d.source.x, d.source.y - lift); d.chip.pop = 1; }
      d.chip.held = true;
      d.chip.fam = 0;
      node.style.cursor = 'grabbing';
      playSound('pick');
    }
    d.chip.x = clamp(d.chip.x + x - d.px, 0, width);
    d.chip.y = clamp(d.chip.y + y - d.py, 0, height);
    d.px = x; d.py = y;
    wake();
  });
  const finish = (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    clearTimeout(d.hold);
    drags.delete(e.pointerId);
    node.style.cursor = '';
    if (d.moved) { dropChip(d.chip); lastTap = null; } else if (d.chip && e.type === 'pointerup') {
      const t = performance.now();
      if (lastTap && lastTap.chip === d.chip && t - lastTap.t < TAP_MS) { lastTap = null; if (chips.includes(d.chip)) { const at = seamAt(d.chip, e.clientX, seamReach(d.chip, e.pointerType !== 'mouse')); if (at) cutChip(d.chip, at); else splitChip(d.chip); } } else lastTap = { chip: d.chip, t };
    }
    wake();
  };
  node.addEventListener('pointerup', finish);
  node.addEventListener('pointercancel', finish);
  node.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!ready || menuChip) return;
    const c = inPanel(e.clientX, e.clientY) ? shelfAt(e.clientX, e.clientY) : boardAt(e.clientX, e.clientY);
    if (c) openMenu(c);
  });
}

function openMenu(c) {
  menuChip = c;
  c.vx = c.vy = 0;
  const own = chips.includes(c), actions = [];
  if (own) {
    for (const p of Morph.others(c.p).slice(0, 4)) actions.push([p.t, () => { closeMenu(); c.p = p; sizeChip(c); contain(c); c.pop = 0; saveBoard(); wake(); }]);
    if (c.p.parts.length > 1) actions.push(['Split', () => { closeMenu(); splitChip(c); }]);
    actions.push(['Delete', () => deleteChip(c), 'delete']);
  }
  Card.show(menu, c.p, actions, (word) => {
    const p = Morph.read(word)[0];
    const n = makeChip(p, clamp(c.x, 60, width - 60), c.y - U * 2.4 - lift);
    n.vx = (Math.random() - 0.5) * U * 12; n.vy = -U * 5;
    contain(n);
    playSound('put');
    saveBoard();
  }, placeMenu);
  menu.hidden = false;
  menu.scrollTop = 0;
  placeMenu();
  playSound('menu');
  wake();
}
function placeMenu() {
  if (!menuChip) return;
  const w = menu.offsetWidth, h = menu.offsetHeight, c = menuChip;
  if (width < 640) { menu.style.left = (width - w) / 2 + 'px'; menu.style.top = height - lift - h - 8 + 'px'; return; }
  const top = c.y - (chips.includes(c) ? 0 : lift);
  let x = c.x + c.w / 2 + 12;
  if (x + w > width - 8) x = c.x - c.w / 2 - 12 - w;
  let y = top - h / 3;
  if (x < 8) { x = c.x - w / 2; y = top - c.h / 2 - 12 - h; if (y < 8) y = top + c.h / 2 + 12; }
  menu.style.left = clamp(x, 8, width - w - 8) + 'px';
  menu.style.top = clamp(y, 8, height - h - 8) + 'px';
}
function closeMenu() { menuChip = null; menu.hidden = true; }

function saveBoard() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(chips.map((c) => ({ p: c.p, x: +(c.x / width).toFixed(4), y: +(c.y / height).toFixed(4) })))); } catch (_) {}
  }, 300);
}
function restore() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(SAVE_KEY)) || []; } catch (_) {}
  const fam = ++family;
  for (const s of list) {
    if (!s.p || !s.p.t || !Array.isArray(s.p.parts)) continue;
    const c = makeChip(s.p, s.x * width, s.y * height);
    c.fam = fam;
    c.pop = 1;
    contain(c);
  }
}

typed.addEventListener('input', refresh);
typed.addEventListener('focus', unlockAudio);
maker.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!readings.length || !typed.value.trim()) return;
  const source = shelf.find((s) => s.p === readings[0]);
  const c = makeChip({ ...readings[0] }, source.x, panel.y - U * 2);
  c.vx = -U * (2 + Math.random() * 5);
  c.vy = -U * (5 + Math.random() * 4);
  contain(c);
  playSound('put');
  saveBoard();
  typed.select();
});
el('clear').addEventListener('click', () => {
  if (!chips.length) return;
  chips = []; touching.clear(); closeMenu(); playSound('remove'); saveBoard(); wake();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeMenu(); wake(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && document.activeElement !== typed && (chips.includes(menuChip) || hover)) { e.preventDefault(); deleteChip(chips.includes(menuChip) ? menuChip : hover); }
});
if (window.visualViewport) {
  const follow = () => {
    const v = window.visualViewport;
    const next = v.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop));
    if (next !== lift) { lift = next; layout(); wake(); }
  };
  visualViewport.addEventListener('resize', follow);
  visualViewport.addEventListener('scroll', follow);
}
