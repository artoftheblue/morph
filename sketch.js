const COLOURS = {
  n: '#6BB858', v: '#AF5F63', a: '#CAB94C', r: '#8F5FAF', x: '#5FA2BC',
  prefix: '#BCA05F', suffix: '#74CED9', infix: '#74CED9', root: '#78CD63', stem: '#93A88E', form: '#D070A0', unknown: '#666666',
};
const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const HELP = ['Drag chips together to combine them', `Double ${TOUCH ? 'tap' : 'click'} a seam to split a word there`, `${TOUCH ? 'Hold' : 'Right click'} a chip to see what it means`, `Drag the board to move it, ${TOUCH ? 'pinch' : 'scroll'} to zoom`];
const SAVE_KEY = 'morpholizer-board', RECENT_KEY = 'morpholizer-recent', JOIN_KEY = 'morpholizer-join';
const TAP_MS = 350, HOLD_MS = 500, SLOP = 7, EDGE = 6, GAP = 7;
const UNIT = 32, LONGEST = 1300, ZOOM_LEAST = 0.2, ZOOM_MOST = 3, RECENT = 80;
const TABS = { ideas: '#8486b8', fits: '#8486b8', recent: '#8486b8', random: '#8486b8', words: COLOURS.n, prefixes: COLOURS.prefix, roots: COLOURS.root, suffixes: COLOURS.suffix, endings: COLOURS.form };

const el = (id) => document.getElementById(id);
const typed = el('typed'), maker = el('maker'), menu = el('menu'), status = el('status'), tabs = el('tabs'), list = el('list'), room = el('room'), tools = el('tools');

let chips = [], sparks = [], shelf = [], offered = [];
let panel = { x: 0, y: 0, w: 0, h: 0 }, board = { l: 0, t: 0, r: 0, b: 0 }, home = { x: 0, y: 0 }, lift = 0, base = 1, wide = true;
const view = { x: 0, y: 0, w: 0, h: 0, axis: 'y', at: 0, size: 20 }, flow = { next: 0, x: 0, y: 0, ends: [], long: 0 };
const cam = { x: 0, y: 0, z: 1 }, goal = { x: 0, y: 0, z: 1 };
let ready = false, menuChip = null, hover = null, seam = 0, lastTap = null, idle = 0, saveTimer = 0, growTimer = 0, moving = false, pinch = null;
let tab = 'ideas', chosen = false, aim = null, stirred = 0, settled = true, worst = 0, moves = 0, lastMove = 0;
let recent = [], lucky = [], loose = false, ink = 1;
const drags = new Map(), touching = new Set();
let ids = 0;

const audio = { ctx: null, out: null, clips: {}, last: 0 };
const SOUNDS = { collide: 'collide', remove: 'delete_word', merge: 'merge', menu: 'open_menu', pick: 'pick_up', put: 'put_down', split: 'split_word' };
const LEVEL = { collide: 0.07, remove: 0.13, merge: 0.5, menu: 0.14, pick: 0.07, put: 0.09, split: 0.2 };

function unlockAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio.ctx = new Ctx();
  audio.out = audio.ctx.createBiquadFilter();
  audio.out.type = 'lowpass';
  audio.out.frequency.value = 3200;
  audio.out.connect(audio.ctx.destination);
  for (const k in SOUNDS) {
    fetch(`sounds/${SOUNDS[k]}.mp3`).then((r) => r.arrayBuffer()).then((b) => audio.ctx.decodeAudioData(b)).then((b) => { audio.clips[k] = b; }).catch(() => {});
  }
}
function playSound(name) {
  const clip = audio.clips[name];
  if (!clip) return;
  const now = audio.ctx.currentTime;
  if (name === 'collide') {
    if (now - audio.last < 0.15) return;
    audio.last = now;
  }
  const source = audio.ctx.createBufferSource(), gain = audio.ctx.createGain();
  source.buffer = clip;
  source.playbackRate.value = 0.94 + Math.random() * 0.12;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(LEVEL[name], now + 0.006);
  source.connect(gain).connect(audio.out);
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
  const g = ctx2d(), note = Suggest.kind(p), n = Math.max(9, size * 0.34), side = size * 0.42, inner = size * 0.13;
  g.save();
  g.font = `600 ${n}px ${FONT}`;
  const least = g.measureText(note).width + n * 1.5;
  g.font = `${size}px ${FONT}`;
  let s = size, w = 0, parts = null;
  if (p.parts.length > 1) {
    const segs = Morph.segments(p).map((q) => ({ ...q })), ends = segs[segs.length - 1];
    if (p.k === 'stem' && p.t[0] === '-') segs[0].text = '-' + segs[0].text;
    if (p.k === 'stem' && p.t.endsWith('-')) ends.text = ends.text.replace(/-$/, '') + '-';
    parts = segs.map((q, i) => {
      const left = i ? inner : side, right = i < segs.length - 1 ? inner : side;
      const wide = q.text ? g.measureText(q.text).width + left + right : size * 0.5;
      const x = w;
      w += wide;
      return { x, w: wide, left, text: q.text, role: q.role, part: q.part };
    });
  } else w = g.measureText(p.t).width + side * 2;
  g.restore();
  if (w > limit) {
    const k = limit / w;
    s *= k; w = limit;
    if (parts) for (const q of parts) { q.x *= k; q.w *= k; q.left *= k; }
  }
  if (w < least) {
    const more = (least - w) / 2;
    if (parts) parts.forEach((q, i) => {
      if (i) q.x += more; else { q.left += more; q.w += more; }
      if (i === parts.length - 1) q.w += more;
    });
    w = least;
  }
  const face = s * 1.34;
  return { w, h: face + n * 1.36, s, n, face, note, parts };
}

const scaleNow = () => cam.z * base;
const toScreen = (x, y) => ({ x: (x - cam.x) * scaleNow() + home.x, y: (y - cam.y) * scaleNow() + home.y });
const toWorld = (x, y) => ({ x: (x - home.x) / scaleNow() + cam.x, y: (y - home.y) / scaleNow() + cam.y });
function inSight() {
  const a = toWorld(board.l + EDGE, board.t + EDGE), b = toWorld(board.r - EDGE, board.b - EDGE);
  return { l: a.x, t: a.y, r: b.x, b: b.y };
}
function zoomAt(x, y, by) {
  const k = goal.z * base, wx = (x - home.x) / k + goal.x, wy = (y - home.y) / k + goal.y;
  goal.z = clamp(goal.z * by, ZOOM_LEAST, ZOOM_MOST);
  goal.x = wx - (x - home.x) / (goal.z * base);
  goal.y = wy - (y - home.y) / (goal.z * base);
  moving = true;
  wake();
}
const zoomMiddle = (by) => zoomAt((board.l + board.r) / 2, (board.t + board.b) / 2, by);
function snapCamera() { Object.assign(cam, goal); moving = false; }
function showAll() {
  if (chips.length) {
    const at = chips.map((c) => ({ x: c.glide ? c.glide.x1 : c.x, y: c.glide ? c.glide.y1 : c.y, w: c.w / 2 + 14, h: c.h / 2 + 14 }));
    const l = Math.min(...at.map((c) => c.x - c.w)), r = Math.max(...at.map((c) => c.x + c.w)), t = Math.min(...at.map((c) => c.y - c.h)), b = Math.max(...at.map((c) => c.y + c.h));
    goal.z = clamp(Math.min((board.r - board.l) / (r - l), (board.b - board.t) / (b - t)) / base, ZOOM_LEAST, 1);
    goal.x = (l + r) / 2 - ((board.l + board.r) / 2 - home.x) / (goal.z * base);
    goal.y = (t + b) / 2 - ((board.t + board.b) / 2 - home.y) / (goal.z * base);
  } else Object.assign(goal, { x: 0, y: 0, z: 1 });
  moving = true;
  saveBoard();
  wake();
}
function reveal(boxes) {
  const s = inSight();
  const l = Math.min(...boxes.map((c) => c.x - c.w / 2)), r = Math.max(...boxes.map((c) => c.x + c.w / 2)), t = Math.min(...boxes.map((c) => c.y - c.h / 2)), b = Math.max(...boxes.map((c) => c.y + c.h / 2));
  const dx = l < s.l ? l - s.l : r > s.r ? Math.min(r - s.r, l - s.l) : 0, dy = t < s.t ? t - s.t : b > s.b ? Math.min(b - s.b, t - s.t) : 0;
  if (!dx && !dy) return;
  goal.x = cam.x + dx; goal.y = cam.y + dy; goal.z = cam.z;
  moving = true;
  wake();
}

function makeChip(p, x, y) {
  const c = { id: ++ids, p, x, y, pop: 1, flash: 0, held: false };
  sizeChip(c);
  chips.push(c);
  wake();
  return c;
}
const sizeChip = (c) => { Object.assign(c, measure(c.p, UNIT, LONGEST)); };
const removeChip = (c) => {
  chips = chips.filter((o) => o !== c);
  if (menuChip === c) closeMenu();
  if (hover === c) { hover = null; seam = 0; }
  if (aim === c) setAim(chips.filter((o) => !o.held).pop() || null);
};
function setAim(c) {
  if (aim === c && (!c || c.aimed === c.p)) return;
  aim = c;
  if (c) c.aimed = c.p;
  nameTabs();
  if (tab === 'fits' && !typed.value.trim()) refresh();
}
function nameTabs() {
  const text = typed.value.trim();
  for (const b of tabs.children) {
    const on = b.dataset.tab === tab && !text;
    const fresh = on && b.getAttribute('aria-selected') !== 'true';
    b.setAttribute('aria-selected', on);
    if (b.dataset.tab === 'fits') b.lastElementChild.textContent = aim ? aim.p.t : '';
    if (fresh) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  el('again').hidden = tab !== 'random' || !!text;
}

const samePiece = (a, b) => a.k === b.k && a.t === b.t && a.pos === b.pos;
function remember(p) {
  const { origin, whole, ...own } = p;
  const known = recent.some((o) => samePiece(o, own));
  recent = [own, ...recent.filter((o) => !samePiece(o, own))].slice(0, RECENT);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (_) {}
  if (tab === 'recent' && !known && !typed.value.trim()) refresh();
}

function layout() {
  const high = height - lift;
  wide = width >= 720;
  base = clamp(Math.min(width, height * 1.5) * 0.03, 21, 34) / UNIT;
  view.size = wide ? 20 : 19;
  view.axis = wide ? 'y' : 'x';
  const pad = 12, field = 44, row = view.size * 1.34 + Math.max(9, view.size * 0.34) * 1.36;
  maker.className = wide ? 'side' : 'foot';
  if (wide) {
    const w = clamp(width * 0.27, 264, 372);
    panel = { x: width - w, y: 0, w, h: high };
    Object.assign(view, { x: panel.x + pad, y: pad + field + 10, w: w - pad * 2 - 4, h: high - pad - field - 14 });
  } else {
    const lines = high >= 740 ? 4 : high >= 480 ? 3 : high >= 340 ? 2 : 1, h = lines * (row + GAP) + field + pad * 2 + 10;
    panel = { x: 0, y: high - h, w: width, h };
    Object.assign(view, { x: pad, y: panel.y + pad, w: width - pad * 2, h: lines * (row + GAP) + 4, lines, row });
  }
  Object.assign(maker.style, { left: panel.x + 'px', top: panel.y + 'px', width: panel.w + 'px', height: panel.h + 'px' });
  const edge = pad - 4;
  Object.assign(list.style, wide
    ? { left: edge + 'px', top: view.y - panel.y - 2 + 'px', width: panel.w - edge - 1 + 'px', height: view.h + 4 + 'px' }
    : { left: '0px', top: view.y - panel.y - 2 + 'px', width: panel.w + 'px', height: view.h + 'px' });
  const strip = wide ? tabs.offsetWidth : tabs.offsetHeight, bar = tools.offsetHeight + 12;
  board = wide ? { l: 0, t: 0, r: panel.x - strip, b: high - bar } : { l: 0, t: bar, r: width, b: panel.y - strip };
  const still = wide ? { x: board.r / 2, y: (height - bar) / 2 } : { x: width / 2, y: (bar + panel.y + lift - strip) / 2 };
  home = still;
  shelve();
}

function shelve() {
  clearTimeout(growTimer);
  shelf = [];
  Object.assign(flow, { next: 0, x: 0, y: 0, ends: new Array(view.lines || 1).fill(0), long: 0 });
  grow(view.axis === 'y' ? view.h * 2 : view.w * 2, 60);
  slide();
}
function grow(until, ms) {
  const stop = performance.now() + ms, g = ctx2d();
  while (flow.next < offered.length && flow.long < until && performance.now() < stop) {
    const entry = offered[flow.next++];
    if (entry.head) {
      if (view.axis === 'x') continue;
      if (flow.x) { flow.y += flow.tall + GAP; flow.x = 0; }
      if (flow.y) flow.y += 8;
      shelf.push({ head: entry.head, sx: 0, sy: flow.y, w: view.w, h: 20 });
      flow.y += 26;
      flow.long = flow.y;
      continue;
    }
    const p = typeof entry === 'function' ? entry() : entry;
    if (!p) continue;
    const c = { p, ...measure(p, view.size, view.w) };
    if (view.axis === 'y') {
      if (flow.x && flow.x + c.w > view.w) { flow.y += flow.tall + GAP; flow.x = 0; }
      c.sx = flow.x; c.sy = flow.y;
      flow.x += c.w + GAP; flow.tall = c.h;
      flow.long = flow.y + c.h;
    } else {
      const line = flow.ends.indexOf(Math.min(...flow.ends));
      c.sx = flow.ends[line]; c.sy = line * (view.row + GAP);
      flow.ends[line] += c.w + GAP;
      flow.long = Math.max(...flow.ends) - GAP;
    }
    shelf.push(c);
  }
  Object.assign(room.style, view.axis === 'y' ? { width: '1px', height: flow.long + 14 + 'px' } : { width: flow.long + 24 + 'px', height: '1px' });
  clearTimeout(growTimer);
  if (flow.next < offered.length && shelf.length < 700) growTimer = setTimeout(() => { grow(Infinity, 7); slide(); }, 40);
}
function slide() {
  view.at = view.axis === 'y' ? list.scrollTop : list.scrollLeft;
  for (const c of shelf) {
    c.x = view.x + c.sx + c.w / 2 - (view.axis === 'x' ? view.at : 0);
    c.y = view.y + c.sy + c.h / 2 - (view.axis === 'y' ? view.at : 0);
  }
  wake();
}

function refresh() {
  const text = typed.value.trim();
  offered = !ready ? [] : text ? Suggest.search(text) : tab === 'fits' ? (aim ? Suggest.fits(aim.p, loose) : [])
    : tab === 'recent' ? recent.map((p) => () => Suggest.ready() ? Morph.renew(p) : p) : tab === 'random' ? (lucky.length ? lucky : lucky = Suggest.random(60)) : Suggest.tab(tab);
  list.scrollTop = list.scrollLeft = 0;
  nameTabs();
  layout();
  wake();
}
function choose(name) {
  tab = name;
  chosen = true;
  typed.value = '';
  refresh();
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('stage');
  pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
  bindBoard(c.elt);
  bindList();
  layout();
  Promise.all([download('words.txt', 'text'), download('common.txt', 'text')]).then(([words, common]) => {
    Morph.load(words);
    Suggest.load(common);
    ready = true;
    status.hidden = true;
    restore();
    refresh();
    const work = () => {
      if (!Morph.index(12)) { setTimeout(work, 4); return; }
      Suggest.open();
      for (const c of chips) if (!c.join) { c.p = Morph.renew(c.p); sizeChip(c); }
      if (!aim && chips.length) aim = chips[chips.length - 1];
      if (!chosen && aim) tab = 'fits';
      if (tab === 'fits' && !typed.value.trim() && !drags.size) refresh(); else nameTabs();
      stir();
    };
    setTimeout(work, 50);
  }).catch(() => { status.textContent = 'The word list could not be loaded. Reload the page to try again.'; });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
  placeMenu();
  wake();
}

function wake() { idle = 0; if (!isLooping()) { loop(); } }

function draw() {
  const dt = Math.min(deltaTime || 16, 34) / 1000, g = ctx2d();
  step(dt);
  background(255);
  drawHelp();
  const s = scaleNow(), a = toWorld(0, 0), b = toWorld(width, height);
  const seen = (c) => c.join || Math.abs(c.x - (a.x + b.x) / 2) < (c.w + b.x - a.x) / 2 + 20 && Math.abs(c.y - (a.y + b.y) / 2) < (c.h + b.y - a.y) / 2 + 20;
  const onBoard = (paint) => { g.save(); g.translate(home.x, home.y); g.scale(s, s); g.translate(-cam.x, -cam.y); ink = s; paint(); ink = 1; g.restore(); };
  onBoard(() => { for (const c of chips) if (!c.held && seen(c)) drawPiece(c); });
  drawPanel();
  onBoard(() => { for (const c of chips) if (c.held) drawPiece(c); drawSparks(dt); });
  placeMenu();
  const busy = drags.size || sparks.length || !settled || moving || chips.some((c) => c.glide || c.join || c.pop < 1 || c.flash > 0 || c.glow > 0 || (c.open > 0.01 && c.open < 0.99));
  idle = busy ? 0 : idle + 1;
  if (idle > 40) noLoop();
}

function drawHelp() {
  if (!ready) return;
  const g = ctx2d();
  const most = board.r - board.l - 40;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e3e3ec';
  let s = clamp((board.r - board.l) * 0.04, 17, 44);
  g.font = `${s}px ${FONT}`;
  const widest = Math.max(...HELP.map((t) => g.measureText(t).width));
  if (widest > most) s *= most / widest;
  g.font = `${s}px ${FONT}`;
  HELP.forEach((t, i) => g.fillText(t, (board.l + board.r) / 2, home.y + (i - (HELP.length - 1) / 2) * s * 1.7));
  g.restore();
}

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);

function drawPiece(c) {
  if (c.join) { for (const q of c.join.pieces) drawChip(q.c, q.x, q.y, 1, q.w); return; }
  const k = c.pop < 1 ? 0.7 + 0.3 * ease(c.pop) : 1 + 0.05 * (c.flash || 0);
  drawChip(c, c.x, c.y, c.held ? 1.05 : k, c.glide ? c.glide.w : c.w);
}

function drawChip(c, x, y, scale, w) {
  const g = ctx2d(), p = c.p, s = c.s, h = c.h, face = c.face, base = colourOf(p) || '#8d8fa8';
  const rim = shade(p.k === 'stem' ? '#8d8fa8' : base, -0.36), r = rounded(p) ? h * 0.27 : s * 0.12;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.translate(-w / 2, -h / 2);
  if (c.glow > 0) {
    g.beginPath();
    g.roundRect(-5, -5, w + 10, h + 10, r + 5);
    g.lineWidth = 3;
    g.globalAlpha = c.glow;
    g.strokeStyle = '#6f72c8';
    g.stroke();
    g.globalAlpha = 1;
  }
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.fillStyle = rim;
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(0, 0, w, face, r);
  g.clip();
  const k = w / c.w, cells = c.parts || [{ x: 0, w: c.w, left: 0, text: p.t, role: '' }];
  for (const q of cells) {
    const tone = c.parts ? partColour(q.role) : base;
    const fill = g.createLinearGradient(0, 0, 0, face);
    fill.addColorStop(0, shade(tone, 0.09));
    fill.addColorStop(1, shade(tone, -0.09));
    g.fillStyle = fill;
    g.fillRect(q.x * k, 0, q.w * k + 1, face);
  }
  g.lineWidth = Math.max(1, s * 0.045);
  for (const q of cells.slice(1)) {
    g.strokeStyle = 'rgba(30,30,50,.34)';
    g.beginPath(); g.moveTo(q.x * k, 0); g.lineTo(q.x * k, face); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.beginPath(); g.moveTo(q.x * k + g.lineWidth, 0); g.lineTo(q.x * k + g.lineWidth, face); g.stroke();
  }
  g.save();
  inkFor(g, s);
  if (c.parts) {
    g.textAlign = 'left';
    for (const q of cells) if (q.text) g.fillText(q.text, (q.x + q.left) * k, face / 2 + s * 0.05);
  } else {
    g.textAlign = 'center';
    g.fillText(p.t, w / 2, face / 2 + s * 0.05);
  }
  g.restore();
  if (c.open > 0.02 && c.parts && c.parts[c.seam]) {
    const wide = s * 0.18 * c.open;
    g.fillStyle = '#fff';
    g.fillRect(c.parts[c.seam].x * k - wide / 2, 0, wide, face);
  }
  g.restore();
  g.save();
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.clip();
  g.font = `600 ${c.n}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.fillText(c.note, w / 2, face + (h - face) / 2);
  if (c.flash > 0) { g.fillStyle = `rgba(255,255,255,${0.55 * c.flash})`; g.fillRect(0, 0, w, h); }
  g.restore();
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.lineWidth = 1;
  g.strokeStyle = rim;
  if (p.k === 'stem') g.setLineDash([s * 0.2, s * 0.14]);
  g.stroke();
  g.restore();
}

function inkFor(g, s) {
  g.fillStyle = '#fff';
  g.font = `${s}px ${FONT}`;
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = s * 0.1 * ink;
  g.shadowOffsetY = s * 0.05 * ink * pixelDensity();
}

function seamAt(c, x, reach) {
  if (!c || !c.parts) return 0;
  const at = x - (c.x - c.w / 2);
  let best = 0, near = reach;
  c.parts.forEach((q, i) => { const d = Math.abs(q.x - at); if (i && d <= near) { near = d; best = i; } });
  return best;
}
const seamReach = (c, touch) => (touch ? 17 : Math.max(7, c.s * scaleNow() * 0.32)) / scaleNow();

function drawPanel() {
  const g = ctx2d(), across = view.axis === 'x';
  g.save();
  g.fillStyle = '#dcdde9';
  g.strokeStyle = '#a5a6c2';
  g.lineWidth = 1.5;
  g.beginPath();
  g.rect(panel.x, panel.y - (wide ? 4 : 0), panel.w + 4, panel.h + 8 + lift);
  g.fill();
  g.stroke();
  g.save();
  g.beginPath();
  if (across) g.rect(0, view.y - 4, width, view.h + 4); else g.rect(view.x - 4, view.y - 4, view.w + 8, view.h + 8);
  g.clip();
  for (const c of shelf) {
    if (across ? c.x + c.w / 2 < 0 || c.x - c.w / 2 > width : c.y + c.h / 2 < view.y - 4 || c.y - c.h / 2 > view.y + view.h + 4) continue;
    if (c.head) {
      g.font = `700 13px ${FONT}`;
      g.fillStyle = '#5b5d7e';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(fitted(g, c.head, view.w), c.x - c.w / 2, c.y);
    } else drawChip(c, c.x, c.y, 1, c.w);
  }
  if (typed.value.trim() && shelf[0]) {
    const c = shelf[0];
    g.beginPath();
    g.roundRect(c.x - c.w / 2 - 2.5, c.y - c.h / 2 - 2.5, c.w + 5, c.h + 5, rounded(c.p) ? c.h * 0.27 + 2.5 : 4);
    g.lineWidth = 2;
    g.strokeStyle = '#6f72c8';
    g.stroke();
  }
  g.restore();
  const empty = !ready || shelf.length || flow.next < offered.length ? '' : tab === 'fits' ? (!aim ? 'Pick a chip on the board' : !Suggest.ready() ? 'Loading…' : 'Nothing fits ' + aim.p.t) : tab === 'recent' ? 'Nothing here yet' : '';
  if (empty) {
    g.font = `15px ${FONT}`;
    g.fillStyle = '#6d6f8f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(fitted(g, empty, view.w), view.x + view.w / 2, view.y + (wide ? 34 : view.h / 2));
  }
  g.restore();
}
function fitted(g, text, most) {
  if (g.measureText(text).width <= most) return text;
  while (text.length > 1 && g.measureText(text + '…').width > most) text = text.slice(0, -1);
  return text + '…';
}

function seamBurst(x, y, h, colours) {
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, up = Math.random() * 2 - 1;
    sparks.push({ x, y: y + up * h * 0.45, vx: side * UNIT * (1.5 + Math.random() * 3), vy: up * UNIT * 5, life: 1, r: UNIT * (0.05 + Math.random() * 0.07), colour: colours[i % colours.length] });
  }
}
function drawSparks(dt) {
  const g = ctx2d();
  g.save();
  for (const s of sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.93; s.vy *= 0.93; s.life -= dt * 2.4;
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

function stir() {
  stirred = performance.now();
  settled = false;
  moves = 0;
  touching.clear();
  wake();
}

function step(dt) {
  for (const c of chips) {
    c.pop = Math.min(1, c.pop + dt * 6);
    c.flash = Math.max(0, c.flash - dt * 3.6);
    const target = hover === c && seam && !c.held && !c.glide && !c.join ? 1 : 0;
    if (target) c.seam = seam;
    c.open = (c.open || 0) + (target - (c.open || 0)) * Math.min(1, dt * 16);
    if (c.open < 0.01) c.open = 0;
    const lit = [...drags.values()].some((d) => d.match && d.match.o === c) ? 1 : 0;
    c.glow = clamp((c.glow || 0) + (lit ? 8 : -8) * dt, 0, 1);
    if (c.glide) stepGlide(c, dt);
    if (c.join) stepJoin(c, dt);
  }
  if (moving) {
    const t = 1 - Math.exp(-16 * dt), u = mix(1 / cam.z, 1 / goal.z, t);
    cam.x = mix(cam.x, goal.x, t); cam.y = mix(cam.y, goal.y, t); cam.z = 1 / u;
    const k = scaleNow();
    if (Math.abs(cam.z / goal.z - 1) < 0.002 && Math.hypot(cam.x - goal.x, cam.y - goal.y) * k < 0.4) snapCamera();
    for (const d of drags.values()) if (d.chip && d.moved) carry(d);
  }
  if (!settled) settle(dt);
}

function stepGlide(c, dt) {
  const g = c.glide;
  g.t = Math.min(1, g.t + dt / g.time);
  const e = ease(g.t);
  c.x = mix(g.x0, g.x1, e); c.y = mix(g.y0, g.y1, e); g.w = mix(g.w0, c.w, e);
  if (g.t >= 1) { c.glide = null; if (g.stir) stir(); }
}
function stepJoin(c, dt) {
  const j = c.join;
  j.t = Math.min(1, j.t + dt / j.time);
  const e = j.t * j.t * (3 - 2 * j.t);
  for (const q of j.pieces) { q.x = mix(q.x0, c.x + q.dx, e); q.y = mix(q.y0, c.y, e); q.w = mix(q.c.w, q.w1, e); }
  if (j.t >= 1) {
    c.join = null;
    c.flash = 1;
    burstAt(c, j.at);
    stir();
  }
}
function burstAt(c, seams) {
  for (const i of seams) {
    const q = c.parts[i];
    seamBurst(c.x - c.w / 2 + q.x, c.y - (c.h - c.face) / 2, c.face, [partColour(c.parts[i - 1].role), partColour(q.role)]);
  }
}
function finishMotion(c) {
  if (c.glide) { c.x = c.glide.x1; c.y = c.glide.y1; c.glide = null; }
  if (c.join) c.join = null;
}
function glideTo(c, x, y, time, from) {
  c.glide = { x0: c.x, y0: c.y, x1: x, y1: y, w0: from || c.w, w: from || c.w, t: 0, time, stir: true };
  wake();
}

function settle(dt) {
  const free = chips.filter((c) => !c.held && !c.glide && !c.join);
  const now = performance.now(), age = now - stirred;
  const pull = 1 - Math.exp(-18 * dt), least = 80 * dt;
  let crowded = null;
  worst = 0;
  for (let round = 0; round < 3; round++) for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
    const a = free[i], b = free[j];
    const ox = (a.w + b.w) / 2 + 2 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 2 - Math.abs(a.y - b.y);
    if (ox <= 0 || oy <= 0) continue;
    const axis = ox < oy ? 'x' : 'y', depth = Math.min(ox, oy);
    if (!round) {
      const key = a.id + ':' + b.id;
      if (depth > 3 && !touching.has(key)) { touching.add(key); if (age > 60) playSound('collide'); }
      if (depth > worst) { worst = depth; crowded = a.id > b.id ? a : b; }
    }
    const dir = Math.sign(b[axis] - a[axis]) || 1, move = Math.min(depth, Math.max(depth * pull, least)) / 2;
    a[axis] -= dir * move; b[axis] += dir * move;
  }
  if (worst < 0.6 && !chips.some((c) => c.glide || c.join)) { settled = true; saveBoard(); return; }
  if (age > 350 && worst > 2 && now - lastMove > 3500 / Math.max(50, chips.length) && moves < chips.length * 2) {
    const spot = freeSpot(crowded.w, crowded.h, crowded.x, crowded.y, [crowded], !visible(crowded));
    lastMove = now;
    moves++;
    glideTo(crowded, spot.x, spot.y, 0.24);
    crowded.glide.stir = false;
  }
  if (age > 3000) { spread(free); settled = true; saveBoard(); }
}

function spread(free) {
  const at = (c) => c.glide ? { x: c.glide.x1, y: c.glide.y1 } : c;
  free.forEach((c, i) => {
    const near = (o) => o !== c && Math.abs(at(o).x - c.x) < (o.w + c.w) / 2 && Math.abs(at(o).y - c.y) < (o.h + c.h) / 2;
    if (!free.slice(0, i).some(near)) return;
    const spot = freeSpot(c.w, c.h, c.x, c.y, [c], !visible(c));
    glideTo(c, spot.x, spot.y, 0.3);
    c.glide.stir = false;
  });
}

function freeSpot(w, h, x, y, skip, anywhere) {
  const solid = chips.filter((c) => !skip.includes(c) && !c.held).map((c) => ({ x: c.glide ? c.glide.x1 : c.x, y: c.glide ? c.glide.y1 : c.y, w: (c.w + w) / 2 + GAP, h: (c.h + h) / 2 + GAP }));
  const s = inSight(), low = { x: s.l + w / 2, y: s.t + h / 2 }, high = { x: s.r - w / 2, y: s.b - h / 2 };
  const look = (inside) => {
    const within = (px, py) => !inside || (px >= low.x - 0.01 && px <= high.x + 0.01 && py >= low.y - 0.01 && py <= high.y + 0.01);
    const cx = inside ? clamp(x, low.x, high.x) : x, cy = inside ? clamp(y, low.y, high.y) : y;
    const rows = [cy, ...solid.flatMap((o) => [o.y - o.h, o.y + o.h]), ...(inside ? [low.y, high.y] : [])].sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
    let best = null, near = Infinity;
    for (const py of rows) {
      const down = ((py - y) * 1.6) ** 2;
      if (down >= near) break;
      const blocks = solid.filter((o) => Math.abs(py - o.y) < o.h - 0.01);
      for (const px of [cx, ...blocks.flatMap((o) => [o.x - o.w, o.x + o.w])]) {
        const far = (px - x) ** 2 + down;
        if (far < near && within(px, py) && !blocks.some((o) => Math.abs(px - o.x) < o.w - 0.01)) { near = far; best = { x: px, y: py }; }
      }
    }
    return best;
  };
  return !anywhere && high.x >= low.x && high.y >= low.y && look(true) || look(false);
}
const visible = (c) => { const s = inSight(); return c.x > s.l && c.x < s.r && c.y > s.t && c.y < s.b; };

function matchFor(c) {
  const under = chips.filter((o) => o !== c && !o.held && !o.join).map((o) => ({
    o, area: Math.max(0, (o.w + c.w) / 2 - Math.abs(o.x - c.x)) * Math.max(0, (o.h + c.h) / 2 - Math.abs(o.y - c.y)),
  })).filter((h) => h.area > 0).sort((a, b) => b.area - a.area);
  const join = (o, free) => c.x <= o.x ? Morph.merge(c.p, o.p, free) : Morph.merge(o.p, c.p, free);
  for (const { o } of under) { const p = join(o, false); if (p) return { o, p }; }
  const top = under[0];
  return loose && top && top.area > 0.15 * Math.min(c.w * c.h, top.o.w * top.o.h) ? { o: top.o, p: join(top.o, true) } : null;
}

function spanOf(c, from, to) {
  const own = c.parts.filter((q) => q.part >= from && q.part < to);
  const a = Math.min(...own.map((q) => q.x)), b = Math.max(...own.map((q) => q.x + q.w));
  return { mid: (a + b) / 2 - c.w / 2, w: b - a, first: c.parts.indexOf(own[0]) };
}

function fuse(moved, o, p) {
  finishMotion(o);
  const left = moved.x <= o.x ? moved : o, right = left === moved ? o : moved;
  const core = (id) => id.replace(/^[\^?+-]|-$/g, ''), heads = (a) => a.p.parts.every((id, i) => core(p.parts[i]) === core(id));
  const first = heads(left) || !heads(right) ? left : right, second = first === left ? right : left;
  const c = makeChip(p, o.x, o.y), n = first.p.parts.length, total = p.parts.length;
  const spans = new Map([[first, spanOf(c, 0, n)], [second, spanOf(c, n, total)]]);
  c.x = o.x - spans.get(o).mid;
  chips = chips.filter((x) => x !== moved && x !== o);
  if (menuChip === moved || menuChip === o) closeMenu();
  hover = null; seam = 0;
  const at = Math.max(...[...spans.values()].map((s) => s.first));
  c.join = { t: 0, time: 0.17, at: at > 0 ? [at] : [], pieces: [o, moved].map((m) => ({ c: m, x0: m.x, y0: m.y, x: m.x, y: m.y, w: m.w, dx: spans.get(m).mid, w1: spans.get(m).w })) };
  playSound('merge');
  setAim(c);
  if (p.k === 'word') remember(p);
  saveBoard();
  return c;
}

function breakUp(c, pieces, spans) {
  finishMotion(c);
  burstAt(c, spans.map((s) => s.first).filter((i) => i > 0));
  const gap = UNIT * 0.34, sight = inSight(), limit = Math.max(sight.r - sight.l, c.w);
  chips = chips.filter((o) => o !== c);
  const made = pieces.map((p, i) => {
    const m = makeChip(p, c.x + spans[i].mid, c.y);
    m.flash = 0.6;
    return m;
  });
  const lines = [[]];
  let x = 0;
  for (const m of made) {
    if (x && x + m.w > limit) { lines.push([]); x = 0; }
    lines[lines.length - 1].push(m);
    x += m.w + gap;
  }
  const wide = (line) => line.reduce((sum, m) => sum + m.w + gap, -gap);
  const w = Math.max(...lines.map(wide)), h = lines.reduce((sum, l) => sum + l[0].h + gap, -gap);
  const spot = freeSpot(w, h, c.x, c.y, made, !visible(c));
  let y = spot.y - h / 2;
  for (const line of lines) {
    let left = spot.x - wide(line) / 2;
    for (const m of line) {
      const i = made.indexOf(m);
      glideTo(m, left + m.w / 2, y + m.h / 2, 0.26, spans[i].w);
      left += m.w + gap;
    }
    y += line[0].h + gap;
  }
  reveal([{ x: spot.x, y: spot.y, w, h }]);
  removeChip(c);
  playSound('split');
  setAim(made.find((m) => m.p.k === 'word') || made[0]);
  saveBoard();
}

function cutChip(c, at) {
  const pieces = Morph.cut(c.p, at), segs = c.parts;
  const edges = pieces.length > 2 ? [0, 1, at, segs.length] : [0, at, segs.length];
  breakUp(c, pieces, pieces.map((_, i) => {
    const a = segs[edges[i]].x, last = segs[edges[i + 1] - 1], b = last.x + last.w;
    return { mid: (a + b) / 2 - c.w / 2, w: b - a, first: edges[i] };
  }));
}
function splitChip(c) {
  const pieces = Morph.split(c.p);
  if (!pieces.length) return;
  breakUp(c, c.parts.map((q) => pieces[q.part]), c.parts.map((q, i) => ({ mid: q.x + q.w / 2 - c.w / 2, w: q.w, first: i })));
}

function deleteChip(c) { removeChip(c); playSound('remove'); saveBoard(); stir(); }

function endSearch() {
  if (!typed.value.trim()) return;
  typed.value = '';
  if (aim) tab = 'fits';
  refresh();
}

function dropChip(c, match, fresh, hidden) {
  c.held = false;
  if (match && !hidden && chips.includes(match.o)) { fuse(c, match.o, match.p); if (fresh) remember(c.p); return; }
  playSound('put');
  if (!fresh || c.p.k === 'word' || !aim) setAim(c);
  if (fresh) remember(c.p);
  const s = inSight(), x = clamp(c.x, s.l + c.w / 2, s.r - c.w / 2), y = clamp(c.y, s.t + c.h / 2, s.b - c.h / 2);
  if (hidden || Math.hypot(x - c.x, y - c.y) * scaleNow() > 1) { const spot = freeSpot(c.w, c.h, x, y, [c]); glideTo(c, spot.x, spot.y, 0.2); } else stir();
  saveBoard();
}

function addPiece(p, x, y, near) {
  const c = makeChip({ ...p }, x, y);
  const anchor = near && chips.includes(near) ? near : null, s = inSight();
  const want = anchor && visible(anchor) ? { x: anchor.x + (anchor.w + c.w) / 2 + 10, y: anchor.y } : { x: (s.l + s.r) / 2, y: s.t + (s.b - s.t) * 0.45 };
  const spot = freeSpot(c.w, c.h, want.x, want.y, [c]);
  glideTo(c, spot.x, spot.y, 0.3);
  reveal([{ x: spot.x, y: spot.y, w: c.w, h: c.h }]);
  if (!anchor && (p.k === 'word' || !aim)) setAim(c);
  remember(c.p);
  playSound('put');
  saveBoard();
  return c;
}

const boardAt = (sx, sy) => { const { x, y } = toWorld(sx, sy); for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; if (Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2) return c; } return null; };
const inPanel = (x, y) => x >= panel.x && y >= panel.y;
const shelfAt = (x, y) => shelf.find((c) => c.p && Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2);

function carry(d) {
  const at = toWorld(d.px, d.py);
  d.chip.x = at.x + d.ox; d.chip.y = at.y + d.oy;
  d.match = d.over ? null : matchFor(d.chip);
}
function dodge() {
  let under = false, low = false;
  for (const d of drags.values()) if (d.chip && d.moved) {
    const c = d.chip, a = toScreen(c.x - c.w / 2, c.y - c.h / 2), b = toScreen(c.x + c.w / 2, c.y + c.h / 2), over = (r) => a.x < r.right && b.x > r.left && a.y < r.bottom && b.y > r.top;
    under = under || over(tabs.getBoundingClientRect());
    low = low || over(tools.getBoundingClientRect());
  }
  tabs.classList.toggle('under', under);
  tools.classList.toggle('under', low);
}

function beginDrag(node, e, d) {
  drags.set(e.pointerId, Object.assign(d, { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, touch: e.pointerType !== 'mouse', moved: false, match: null, hold: 0 }));
  if (d.touch && (d.chip || d.source)) d.hold = setTimeout(() => {
    if (d.moved || !(d.source || chips.includes(d.chip)) || drags.get(e.pointerId) !== d) return;
    drags.delete(e.pointerId);
    lastTap = null;
    openMenu(d.chip || d.source);
  }, HOLD_MS);
  if (node) try { node.setPointerCapture(e.pointerId); } catch (_) {}
  wake();
}
function lead(node, e) {
  const d = drags.get(e.pointerId);
  if (!d) return;
  const x = e.clientX, y = e.clientY;
  if (pinch && (pinch.a === d || pinch.b === d)) { d.px = x; d.py = y; d.moved = true; stretch(); return; }
  if (!d.moved) {
    if (Math.hypot(x - d.x, y - d.y) < SLOP) return;
    if (d.source && d.touch && Math.abs(view.axis === 'x' ? x - d.x : y - d.y) > Math.abs(view.axis === 'x' ? y - d.y : x - d.x)) return;
    clearTimeout(d.hold);
    if (d.chip && !chips.includes(d.chip)) { drags.delete(e.pointerId); return; }
    d.moved = true;
    if (d.source || d.chip) {
      if (d.source) {
        const at = toWorld(d.x, d.y), k = UNIT / d.source.s;
        d.chip = makeChip({ ...d.source.p }, at.x + (d.source.x - d.x) * k, at.y + (d.source.y - d.y) * k);
        try { node.setPointerCapture(e.pointerId); } catch (_) {}
      }
      finishMotion(d.chip);
      d.chip.held = true;
      const at = toWorld(d.x, d.y);
      d.ox = d.chip.x - at.x; d.oy = d.chip.y - at.y;
      playSound('pick');
    }
    document.body.classList.add('dragging');
  }
  if (d.chip) {
    d.px = x; d.py = y;
    d.over = inPanel(x, y);
    carry(d);
    dodge();
  } else {
    const k = scaleNow();
    cam.x -= (x - d.px) / k; cam.y -= (y - d.py) / k;
    Object.assign(goal, cam);
    moving = false;
    d.px = x; d.py = y;
  }
  wake();
}
function endDrag(e) {
  const d = drags.get(e.pointerId);
  if (!d) return;
  clearTimeout(d.hold);
  drags.delete(e.pointerId);
  if (pinch && (pinch.a === d || pinch.b === d)) pinch = null;
  if (!drags.size) document.body.classList.remove('dragging');
  const lost = e.type !== 'pointerup';
  if (d.moved && d.chip) {
    dodge();
    lastTap = null;
    if (d.source && (d.over || lost)) removeChip(d.chip);
    else { dropChip(d.chip, lost ? null : d.match, !!d.source, d.over); if (d.source) endSearch(); }
  } else if (d.moved) saveBoard();
  else if (d.source && !lost) {
    const at = toWorld(d.source.x, d.source.y);
    addPiece(d.source.p, at.x, at.y, tab === 'fits' && !typed.value.trim() ? aim : null);
    endSearch();
  } else if (d.chip && !lost && chips.includes(d.chip)) {
    const c = d.chip, t = performance.now(), again = lastTap && lastTap.chip === c && t - lastTap.t < TAP_MS;
    setAim(c);
    lastTap = again ? null : { chip: c, t };
    if (again) { const at = seamAt(c, toWorld(e.clientX, 0).x, seamReach(c, d.touch)); if (at) cutChip(c, at); else splitChip(c); }
  }
  wake();
}
function stretch() {
  const { a, b } = pinch, k = clamp(Math.hypot(a.px - b.px, a.py - b.py) / pinch.far, ZOOM_LEAST * base, ZOOM_MOST * base);
  cam.z = k / base;
  cam.x = pinch.at.x - ((a.px + b.px) / 2 - home.x) / k;
  cam.y = pinch.at.y - ((a.py + b.py) / 2 - home.y) / k;
  Object.assign(goal, cam);
  moving = false;
  wake();
}
function touched() {
  unlockAudio();
  closeMenu();
  wake();
}

function bindBoard(node) {
  node.addEventListener('pointerdown', (e) => {
    touched();
    if (e.button > 1 || !ready || drags.has(e.pointerId)) return;
    if (document.activeElement === typed) typed.blur();
    e.preventDefault();
    if (inPanel(e.clientX, e.clientY)) return;
    const found = e.button ? null : boardAt(e.clientX, e.clientY);
    const other = e.pointerType === 'mouse' || pinch ? null : [...drags.values()].find((d) => d.touch && !d.source && !(d.chip && d.moved));
    if (other) {
      clearTimeout(other.hold);
      other.chip = null;
      const d = {};
      beginDrag(node, e, d);
      d.moved = other.moved = true;
      pinch = { a: other, b: d, at: toWorld((other.px + d.px) / 2, (other.py + d.py) / 2), far: Math.max(12, Math.hypot(other.px - d.px, other.py - d.py)) / scaleNow() };
      return;
    }
    beginDrag(node, e, { chip: found && !found.held ? found : null });
  });
  node.addEventListener('pointermove', (e) => {
    if (drags.has(e.pointerId)) { lead(node, e); return; }
    if (e.pointerType !== 'mouse') return;
    const was = hover, wasSeam = seam;
    hover = inPanel(e.clientX, e.clientY) ? null : boardAt(e.clientX, e.clientY);
    seam = hover ? seamAt(hover, toWorld(e.clientX, 0).x, seamReach(hover, false)) : 0;
    node.style.cursor = seam ? 'col-resize' : hover ? 'grab' : '';
    if (was !== hover || wasSeam !== seam) wake();
  });
  node.addEventListener('pointerleave', () => { if (hover) { hover = null; seam = 0; wake(); } });
  node.addEventListener('pointerup', endDrag);
  node.addEventListener('pointercancel', endDrag);
  node.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (inPanel(e.clientX, e.clientY)) return;
    zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 32 : 1), -240, 240) * (e.ctrlKey ? 0.01 : 0.0016)));
    saveBoard();
  }, { passive: false });
  node.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const c = ready && !menuChip && boardAt(e.clientX, e.clientY);
    if (c) openMenu(c);
  });
}
function bindList() {
  const under = (e) => shelfAt(e.clientX, e.clientY);
  list.addEventListener('pointerdown', (e) => {
    touched();
    const source = !e.button && ready && under(e);
    if (source) beginDrag(null, e, { source });
  });
  list.addEventListener('pointermove', (e) => {
    if (drags.has(e.pointerId)) lead(list, e);
    else if (e.pointerType === 'mouse') list.style.cursor = under(e) ? 'grab' : '';
  });
  list.addEventListener('pointerup', endDrag);
  list.addEventListener('pointercancel', endDrag);
  list.addEventListener('touchmove', (e) => { if ([...drags.values()].some((d) => d.source && d.moved) && e.cancelable) e.preventDefault(); }, { passive: false });
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const c = ready && !menuChip && under(e);
    if (c) openMenu(c);
  });
  list.addEventListener('scroll', () => {
    if (flow.next < offered.length) { const at = view.axis === 'y' ? list.scrollTop + view.h * 2 : list.scrollLeft + view.w * 2; if (flow.long < at) grow(at + 600, 30); }
    slide();
  });
  list.addEventListener('wheel', (e) => { if (view.axis === 'x' && !e.deltaX && e.deltaY) { e.preventDefault(); list.scrollLeft += e.deltaY * (e.deltaMode ? 32 : 1); } }, { passive: false });
}

function openMenu(c) {
  menuChip = c;
  const own = chips.includes(c), actions = [];
  if (own) {
    finishMotion(c);
    setAim(c);
    for (const p of Morph.others(c.p).slice(0, 4)) actions.push([p.t, () => { closeMenu(); c.p = p; sizeChip(c); c.flash = 1; setAim(c); stir(); saveBoard(); }]);
    if (c.p.parts.length > 1) actions.push(['Split', () => { closeMenu(); splitChip(c); }]);
    actions.push(['Delete', () => deleteChip(c), 'delete']);
  }
  Card.show(menu, c.p, actions, (word) => {
    const at = own ? c : toWorld(c.x, c.y);
    addPiece(Morph.read(word)[0], at.x, at.y, own ? c : null);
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
  if (!wide) { menu.style.left = (width - w) / 2 + 'px'; menu.style.top = height - lift - h - 8 + 'px'; return; }
  const own = chips.includes(c), k = own ? scaleNow() : 1, at = own ? toScreen(c.x, c.y) : c, half = c.w * k / 2, right = own ? board.r : width;
  let x = at.x + half + 12;
  if (x + w > right - 8) x = at.x - half - 12 - w;
  let y = at.y - h / 3;
  if (x < 8) { x = at.x - w / 2; y = at.y - c.h * k / 2 - 12 - h; if (y < 8) y = at.y + c.h * k / 2 + 12; }
  menu.style.left = clamp(x, 8, right - w - 8) + 'px';
  menu.style.top = clamp(y, 8, height - lift - h - 8) + 'px';
}
function closeMenu() { menuChip = null; menu.hidden = true; }

function saveBoard() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tidy = (n) => +n.toFixed(4);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ at: [goal.x, goal.y, goal.z].map(tidy), chips: chips.map((c) => ({ p: c.p, x: tidy(c.glide ? c.glide.x1 : c.x), y: tidy(c.glide ? c.glide.y1 : c.y) })) })); } catch (_) {}
  }, 300);
}
const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } };
const sound = (p) => p && p.t && Array.isArray(p.parts) && p.parts.length;
function restore() {
  const saved = stored(SAVE_KEY), old = Array.isArray(saved), rows = old ? saved : saved && Array.isArray(saved.chips) ? saved.chips : [];
  recent = (stored(RECENT_KEY) || []).filter(sound);
  if (!old && saved && Array.isArray(saved.at) && saved.at.every(Number.isFinite)) { [goal.x, goal.y, goal.z] = saved.at; goal.z = clamp(goal.z, ZOOM_LEAST, ZOOM_MOST); snapCamera(); }
  for (const { p, x, y } of rows) {
    if (!sound(p)) continue;
    const at = old ? toWorld(x * width, y * height) : { x, y };
    if (Number.isFinite(at.x + at.y)) makeChip(p.k === 'form' && Morph.FORMS[p.form] ? Morph.formPiece(p.form) : p, at.x, at.y);
  }
  if (chips.length && !chips.some(visible)) { showAll(); snapCamera(); }
  if (chips.length) stir();
}

for (const name in TABS) {
  const b = document.createElement('button'), label = document.createElement('span');
  b.type = 'button';
  b.dataset.tab = name;
  b.setAttribute('role', 'tab');
  b.style.setProperty('--tone', TABS[name]);
  label.textContent = name[0].toUpperCase() + name.slice(1);
  b.append(label);
  if (name === 'fits') b.append(document.createElement('b'));
  b.addEventListener('click', () => choose(name));
  tabs.append(b);
}
function setLoose(on) {
  loose = on;
  el('join').setAttribute('aria-checked', on);
  try { localStorage.setItem(JOIN_KEY, on ? '1' : ''); } catch (_) {}
  if (tab === 'fits' && ready) refresh();
}
setLoose(!!stored(JOIN_KEY));
el('join').addEventListener('click', () => setLoose(!loose));
el('again').addEventListener('click', () => { lucky = []; refresh(); });
el('nearer').addEventListener('click', () => { zoomMiddle(1.3); saveBoard(); });
el('farther').addEventListener('click', () => { zoomMiddle(1 / 1.3); saveBoard(); });
el('all').addEventListener('click', showAll);
typed.addEventListener('input', refresh);
typed.addEventListener('focus', unlockAudio);
maker.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!shelf.length || !typed.value.trim()) return;
  const at = toWorld(shelf[0].x, shelf[0].y);
  addPiece(shelf[0].p, at.x, at.y, null);
  endSearch();
});
el('clear').addEventListener('click', () => {
  if (!chips.length) return;
  chips = []; touching.clear(); closeMenu(); setAim(null); showAll(); playSound('remove'); saveBoard(); stir();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (menu.hidden && typed.value) { typed.value = ''; refresh(); } closeMenu(); wake(); }
  if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== typed && menu.hidden) typed.focus();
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
