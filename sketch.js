const COLOURS = {
  n: '#6BB858', v: '#AF5F63', a: '#CAB94C', r: '#8F5FAF', x: '#5FA2BC',
  prefix: '#BCA05F', suffix: '#74CED9', infix: '#74CED9', root: '#78CD63', stem: '#93A88E', form: '#D070A0', unknown: '#666666',
};
const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const SAVE_KEY = 'morpholizer-board', RECENT_KEY = 'morpholizer-recent', JOIN_KEY = 'morpholizer-join', BAR_KEY = 'morpholizer-toolbar', DEAL_KEY = 'morpholizer-random', SOUND_KEY = 'morpholizer-sounds', HINT_KEY = 'morpholizer-hints', SIEVE_KEY = 'morpholizer-filter', TUNE_KEY = 'morpholizer-options', OPEN_KEY = 'morpholizer-settings-open';
const TAP_MS = 350, HOLD_MS = 500, SLOP = 7, EDGE = 6, GAP = 7;
const UNIT = 32, LONGEST = 1300, ZOOM_LEAST = 0.2, ZOOM_MOST = 3, RECENT = 80;
const TABS = { menu: '#55577a', boards: '#55577a', fits: '#8486b8', recent: '#8486b8', random: '#8486b8', words: COLOURS.n, prefixes: COLOURS.prefix, roots: COLOURS.root, suffixes: COLOURS.suffix, endings: COLOURS.form };

const el = (id) => document.getElementById(id);
const typed = el('typed'), maker = el('maker'), menu = el('menu'), status = el('status'), tabs = el('tabs'), list = el('list'), room = el('room'), bar = el('bar'), dealer = el('dealer');
const PAGES = { menu: el('controls'), boards: el('boards') };

let easel = null;
const sheet = { node: document.createElement('canvas'), stamp: 0, key: '' };
let chips = [], sparks = [], ghosts = [], shelf = [], offered = [];
let panel = { x: 0, y: 0, w: 0, h: 0 }, board = { l: 0, t: 0, r: 0, b: 0 }, home = { x: 0, y: 0 }, lift = 0, base = 1, wide = true;
const view = { x: 0, y: 0, w: 0, h: 0, axis: 'y', at: 0, size: 20 }, flow = { next: 0, x: 0, y: 0, ends: [], long: 0 };
const cam = { x: 0, y: 0, z: 1 }, goal = { x: 0, y: 0, z: 1 };
let ready = false, menuChip = null, hover = null, seam = 0, lastTap = null, idle = 0, saveTimer = 0, growTimer = 0, moving = false, pinch = null;
let tab = 'words', chosen = false, aim = null, stirred = 0, settled = true, worst = 0, moves = 0, lastMove = 0;
let recent = [], lucky = [], loose = false, ink = 1, added = 0, hint = null, barDrag = null, barMoved = 0, snapping = false, picking = false, area = { l: 0, t: 0, r: 0, b: 0 }, latest = null, latestChip = null, peeked = 0, barRoom = { r: 0, b: 0 };
const barSpots = { wide: { side: 'left', at: 0.5 }, foot: { side: 'bottom', at: 0.5 } };
const picked = new Set(), deal = { count: 5, show: 'parts', lay: 'loose' };
const drags = new Map(), touching = new Set();
let ids = 0;

const audio = { ctx: null, out: null, clips: {}, last: 0, hum: null };
const SOUNDS = { collide: 'collide', remove: 'delete_word', merge: 'merge', menu: 'open_menu', pick: 'pick_up', put: 'put_down', split: 'split_word', dock: 'collide' };
const SOUND_SETS = {
  soft: { path: (f) => `sounds/${f}.${f === 'pull' ? 'wav' : 'mp3'}`, tone: 3200, files: { ...SOUNDS, arc: 'pull' }, bend: 0.24, level: { arc: 0.026, dock: 0.045, collide: 0.07, remove: 0.13, merge: 0.5, menu: 0.14, pick: 0.07, put: 0.09, split: 0.2 } },
  electric: { path: (f) => `sounds/electric/${f}.wav`, tone: 6000, files: { ...SOUNDS, arc: 'arc' }, bend: 0, level: { dock: 0.07, collide: 0.06, remove: 0.019, merge: 0.045, menu: 0.022, pick: 0.09, put: 0.08, split: 0.055, arc: 0.024 } },
};
let soundSet = 'soft';
const tune = { volume: 50, pull: 40, reach: 35, sparks: 'on' };

function unlockAudio() {
  openAudio();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
}
function openAudio() {
  if (audio.ctx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio.ctx = new Ctx();
  audio.out = audio.ctx.createBiquadFilter();
  audio.out.type = 'lowpass';
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = loudness();
  audio.out.connect(audio.master).connect(audio.ctx.destination);
  loadSounds();
}
const loudness = () => (tune.volume / 50) ** 1.6;
function loadSounds() {
  const set = SOUND_SETS[soundSet], had = audio.clips[soundSet];
  audio.out.frequency.value = set.tone;
  if (had) return Promise.resolve();
  const clips = audio.clips[soundSet] = {};
  return Promise.all(Object.keys(set.files).map((k) => fetch(set.path(set.files[k])).then((r) => r.arrayBuffer()).then((b) => audio.ctx.decodeAudioData(b)).then((b) => { clips[k] = b; }).catch(() => {})));
}
function pickSounds(name, heard) {
  if (!SOUND_SETS[name]) return;
  soundSet = name;
  crackle(0);
  try { localStorage.setItem(SOUND_KEY, name); } catch (_) {}
  for (const b of document.querySelectorAll('[data-sound]')) b.setAttribute('aria-pressed', b.dataset.sound === name);
  if (!heard) return;
  unlockAudio();
  if (audio.ctx) loadSounds().then(() => { if (soundSet === name) playSound('merge'); });
}
function playSound(name) {
  const clip = (audio.clips[soundSet] || {})[name];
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
  gain.gain.linearRampToValueAtTime(SOUND_SETS[soundSet].level[name], now + 0.006);
  source.connect(gain).connect(audio.out);
  source.start();
}
function crackle(power) {
  const clip = (audio.clips[soundSet] || {}).arc, h = audio.hum;
  if (h && (!power || !clip)) {
    h.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.03);
    h.source.stop(audio.ctx.currentTime + 0.2);
    audio.hum = null;
    return;
  }
  if (!power || !clip) return;
  if (!h) {
    const source = audio.ctx.createBufferSource(), gain = audio.ctx.createGain();
    source.buffer = clip;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(audio.out);
    source.start(0, Math.random() * clip.duration);
    audio.hum = { source, gain };
  }
  audio.hum.gain.gain.setTargetAtTime(SOUND_SETS[soundSet].level.arc * power, audio.ctx.currentTime, 0.05);
  audio.hum.source.playbackRate.setTargetAtTime(1 + SOUND_SETS[soundSet].bend * (power - 0.5), audio.ctx.currentTime, 0.06);
}

const ctx2d = () => easel || drawingContext;
const clamp = (v, lo, hi) => hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
const colourOf = (p) => COLOURS[p.k === 'word' ? p.pos : p.k];
const partColour = (role) => COLOURS[role] || COLOURS.root;
const rounded = (p) => p.k === 'word' || p.k === 'unknown';
function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by));
  return `rgb(${c})`;
}

function measure(p, size, limit, many) {
  const g = ctx2d(), note = Suggest.kind(p) + (many ? ' ▾' : ''), n = Math.max(9, size * 0.34), side = size * 0.42, inner = size * 0.13;
  g.save();
  g.textRendering = 'geometricPrecision';
  g.font = `600 ${n}px ${FONT}`;
  const least = g.measureText(note).width + n * 1.5;
  g.font = `${size}px ${FONT}`;
  let s = size, w = 0, parts = null;
  if (p.parts.length > 1) {
    const segs = Morph.segments(p).map((q) => ({ ...q })), ends = segs[segs.length - 1];
    if (p.k === 'stem' && p.t[0] === '-') segs[0].text = '-' + segs[0].text;
    if (p.k === 'stem' && p.t.endsWith('-')) ends.text = ends.text.replace(/-$/, '') + '-';
    segs.forEach((q, i) => {
      if (!i) return;
      const before = /[\s-]+$/.exec(segs[i - 1].text), after = /^[\s-]+/.exec(q.text), mark = (before || after || [''])[0];
      if (!mark || before && before.index === 0 || after && after[0] === q.text) return;
      if (before) segs[i - 1].text = segs[i - 1].text.slice(0, before.index);
      if (after) q.text = q.text.slice(after[0].length);
      q.mark = mark.trim() || ' ';
    });
    const room = (q) => q && q.mark ? Math.max(g.measureText(q.mark).width, size * 0.24) / 2 : 0;
    parts = segs.map((q, i) => {
      const left = i ? inner + room(q) : side, right = i < segs.length - 1 ? inner + room(segs[i + 1]) : side;
      const wide = q.text ? g.measureText(q.text).width + left + right : size * 0.5;
      const x = w;
      w += wide;
      return { x, w: wide, left, text: q.text, role: q.role, part: q.part, mark: q.mark };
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
function inArea() {
  const a = toWorld(area.l + EDGE, area.t + EDGE), b = toWorld(area.r - EDGE, area.b - EDGE);
  return { l: a.x, t: a.y, r: b.x, b: b.y };
}
const covers = () => [bar, tabs].map((n) => {
  const r = n.getBoundingClientRect(), a = toWorld(r.left - EDGE, r.top - EDGE), b = toWorld(r.right + EDGE, r.bottom + EDGE);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y };
});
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
  const c = { id: ++ids, p, x, y, pop: 1, bump: 0, held: false };
  sizeChip(c);
  chips.push(c);
  wake();
  return c;
}
const sizeChip = (c) => { c.jobs = Morph.senses(c.p); Object.assign(c, measure(c.p, UNIT, LONGEST, new Set(c.jobs.map(jobOf)).size > 1)); };
const jobOf = (p) => p.k === 'word' ? p.pos : p.k;
const sameJob = (a, b) => jobOf(a) === jobOf(b) && (a.form || '') === (b.form || '') && (!a.form || a.base === b.base);
const removeChip = (c) => {
  picked.delete(c);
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
  if (ready) el('double').disabled = !subjects().length;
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
  const was = wide;
  wide = width >= 720;
  if (was !== wide) showDeal();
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
  Object.assign(el('bin').style, { left: panel.x + 'px', top: panel.y + 'px', width: panel.w + 'px', height: panel.h + 'px' });
  dealer.hidden = !(tab === 'random' && !typed.value.trim());
  dealer.classList.toggle('tall', wide);
  if (!dealer.hidden) {
    Object.assign(dealer.style, { left: panel.x + pad + 'px', top: view.y + 'px', width: panel.w - pad * 2 + 'px' });
    const taken = dealer.offsetHeight + (wide ? 12 : 8);
    view.y += taken; view.h -= taken;
    if (!wide) { view.lines = Math.max(1, Math.floor((view.h + GAP - 4) / (row + GAP))); view.h = view.lines * (row + GAP) + 4; }
  }
  Object.assign(maker.style, { left: panel.x + 'px', top: panel.y + 'px', width: panel.w + 'px', height: panel.h + 'px' });
  const edge = pad - 4;
  Object.assign(list.style, wide
    ? { left: edge + 'px', top: view.y - panel.y - 2 + 'px', width: panel.w - edge - 1 + 'px', height: view.h + 4 + 'px' }
    : { left: '0px', top: view.y - panel.y - 2 + 'px', width: panel.w + 'px', height: view.h + 'px' });
  for (const name in PAGES) Object.assign(PAGES[name].style, { left: panel.x + 'px', top: view.y - 2 + 'px', width: panel.w + 'px', height: view.h + 4 + 'px' });
  const strip = wide ? tabs.offsetWidth : tabs.offsetHeight;
  board = wide ? { l: 0, t: 0, r: panel.x - strip, b: high } : { l: 0, t: 0, r: width, b: panel.y - strip };
  area = { l: 0, t: 0, r: wide ? panel.x : width, b: wide ? high : panel.y };
  home = { x: (board.l + board.r) / 2, y: (board.t + board.b + lift) / 2 };
  el('floor').classList.toggle('slim', board.r - board.l < 760);
  placeBar();
  for (const n of [el('welcome'), status]) Object.assign(n.style, { left: (board.l + board.r) / 2 + 'px', top: (board.t + board.b + lift) / 2 + 'px' });
  shelve();
}

const barGap = () => wide && height >= 480 ? 12 : 6;
function turnBar(side) {
  bar.dataset.side = side;
  bar.classList.toggle('across', side === 'top' || side === 'bottom');
}
function packBar() {
  const room = barGap() * 2;
  for (const size of [!wide || height < 660 ? 1 : 0, 1, 2]) {
    bar.classList.toggle('tight', size > 0);
    bar.classList.toggle('snug', size > 1);
    if (bar.classList.contains('across') ? bar.offsetWidth + room <= barRoom.r : bar.offsetHeight + room <= barRoom.b) return true;
  }
  return false;
}
function placeBar() {
  const gap = barGap(), spot = barSpots[wide ? 'wide' : 'foot'];
  barRoom = { r: board.r, b: board.b };
  if (!barDrag) turnBar(spot.side);
  if (!packBar() && !barDrag && !bar.classList.contains('across')) { turnBar('bottom'); packBar(); }
  const side = bar.dataset.side, w = bar.offsetWidth, h = bar.offsetHeight, along = (room, size) => gap + clamp(spot.at, 0, 1) * Math.max(0, room - size - gap * 2);
  if (!barDrag) Object.assign(bar.style, {
    left: (side === 'left' ? gap : side === 'right' ? board.r - w - gap : along(board.r, w)) + 'px',
    top: (side === 'top' ? gap : side === 'bottom' ? board.b - h - gap : along(board.b, h)) + 'px',
  });
  if (side === 'left') board.l = w + gap; else if (side === 'right') board.r -= w + gap; else if (side === 'top') board.t = h + gap; else board.b -= h + gap;
}
function parkBar(side, at) {
  barSpots[wide ? 'wide' : 'foot'] = { side, at: Math.abs(at - 0.5) < 0.07 ? 0.5 : clamp(at, 0, 1) };
  try { localStorage.setItem(BAR_KEY, JSON.stringify(barSpots)); } catch (_) {}
  bar.classList.add('snap');
  setTimeout(() => bar.classList.remove('snap'), 260);
  layout();
}
function dragBar(e) {
  const d = barDrag;
  if (!d || d.id !== e.pointerId) return;
  if (!d.moved) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < SLOP) return;
    d.moved = true;
    askClear(false);
    bar.classList.add('moving');
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}
  }
  const { r, b } = barRoom, x = clamp(e.clientX, 0, r), y = clamp(e.clientY, 0, b), far = { left: x, right: r - x, top: y, bottom: b - y };
  const side = Object.keys(far).reduce((m, k) => far[k] < far[m] - (m === bar.dataset.side ? 12 : 0) ? k : m, bar.dataset.side);
  if (side !== bar.dataset.side) { turnBar(side); packBar(); }
  const across = bar.classList.contains('across'), w = bar.offsetWidth, h = bar.offsetHeight;
  bar.style.left = clamp(x - w * (across ? d.grab : 0.5), 0, Math.max(0, r - w)) + 'px';
  bar.style.top = clamp(y - h * (across ? 0.5 : d.grab), 0, Math.max(0, b - h)) + 'px';
}
function dropBar(e) {
  const d = barDrag;
  if (!d || d.id !== e.pointerId) return;
  barDrag = null;
  if (!d.moved) return;
  barMoved = performance.now();
  bar.classList.remove('moving');
  const gap = barGap(), across = bar.classList.contains('across'), size = across ? bar.offsetWidth : bar.offsetHeight, room = (across ? barRoom.r : barRoom.b) - size - gap * 2;
  if (e.type === 'pointerup') parkBar(bar.dataset.side, room > 0 ? (parseFloat(across ? bar.style.left : bar.style.top) - gap) / room : 0.5);
  else layout();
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
  if (flow.next < offered.length && shelf.length < 700) growTimer = setTimeout(() => { const from = flow.long; grow(Infinity, 9); slide(from > view.at + (view.axis === 'y' ? view.h : view.w) + 300); }, 12);
}
function slide(unseen) {
  view.at = view.axis === 'y' ? list.scrollTop : list.scrollLeft;
  for (const c of shelf) {
    c.x = view.x + c.sx + c.w / 2 - (view.axis === 'x' ? view.at : 0);
    c.y = view.y + c.sy + c.h / 2 - (view.axis === 'y' ? view.at : 0);
  }
  if (!unseen) { sheet.stamp++; wake(); }
}

function refresh() {
  const text = typed.value.trim();
  const page = !text && PAGES[tab];
  Snap.look(null);
  for (const name in PAGES) PAGES[name].hidden = PAGES[name] !== page;
  list.hidden = !!page;
  if (tab === 'boards' && page) Boards.show();
  offered = !ready || page ? [] : text ? Suggest.search(text) : tab === 'fits' ? (aim ? Suggest.fits(aim.p, loose) : [])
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

const unpacked = (url) => typeof DecompressionStream === 'undefined' ? null : download(url, 'blob').then((file) => new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).catch(() => null);
const soon = (() => {
  const line = new MessageChannel(), jobs = [];
  line.port1.onmessage = () => jobs.shift()();
  return (run) => { jobs.push(run); line.port2.postMessage(0); };
})();
function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('stage');
  pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
  bindBoard(c.elt);
  bindList();
  layout();
  setTimeout(openAudio, 0);
  const pause = () => new Promise(soon), until = (step) => new Promise((go) => { const some = () => step() ? go() : soon(some); some(); });
  Promise.all([download('words.txt', 'text'), download('common.txt', 'text'), unpacked('index.gz')]).then(async ([words, common, index]) => {
    Morph.load(words, true);
    await pause();
    const quick = Morph.adopt(index);
    if (!quick) await until(() => Morph.scan(12));
    await pause();
    Suggest.load(common);
    setSieve({});
    if (quick) Suggest.open();
    ready = true;
    status.hidden = true;
    restore();
    hint = null;
    if (!aim && chips.length) aim = chips[chips.length - 1];
    if (!chosen && aim) tab = 'fits';
    refresh();
    Sky.start();
    if (quick) return;
    await until(() => Morph.index(9));
    Suggest.open();
    for (const c of chips) if (!c.join) { c.p = Morph.renew(c.p); sizeChip(c); }
    if (tab === 'fits' && !typed.value.trim() && !drags.size) refresh(); else nameTabs();
    stir();
  }).catch(() => { status.textContent = 'The word list could not be loaded. Reload the page to try again.'; });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
  placeMenu();
  wake();
}

function wake() { idle = 0; if (window.isLooping && !isLooping()) loop(); }

function draw() {
  const dt = Math.min(deltaTime || 16, 34) / 1000, g = ctx2d();
  g.textRendering = 'geometricPrecision';
  step(dt);
  clear();
  const corner = toWorld(0, 0);
  Sky.paint({ k: scaleNow(), x: corner.x, y: corner.y, w: width, h: height, area });
  drawHelp(dt);
  const s = scaleNow(), a = toWorld(0, 0), b = toWorld(width, height);
  const seen = (c) => c.join || Math.abs(c.x - (a.x + b.x) / 2) < (c.w + b.x - a.x) / 2 + 20 && Math.abs(c.y - (a.y + b.y) / 2) < (c.h + b.y - a.y) / 2 + 20;
  const onBoard = (paint) => { g.save(); g.translate(home.x, home.y); g.scale(s, s); g.translate(-cam.x, -cam.y); ink = s; paint(); ink = 1; g.restore(); };
  onBoard(() => { for (const c of chips) if (!c.held && seen(c)) drawPiece(c); });
  drawPanel();
  onBoard(() => { for (const c of chips) if (c.held) drawPiece(c); Snap.draw(); drawGhosts(dt); drawSparks(dt); drawBox(); });
  placeMenu();
  el('double').disabled = !picked.size && !(aim && chips.includes(aim));
  const busy = snapping || (hint > 0 && hint < 1) || drags.size || sparks.length || ghosts.length || !settled || moving || chips.some((c) => c.glide || c.join || c.pop < 1 || c.bump > 0 || c.glow > 0 || (c.open > 0.01 && c.open < 0.99));
  idle = busy ? 0 : idle + 1;
  if (idle > 40) noLoop();
}

function drawHelp(dt) {
  if (!ready) return;
  if (!chips.length) added = 0;
  else if (chips.length > 2 && chips.filter((c) => !c.held).length > 2) added = 3;
  const to = added > 2 ? 0 : 1;
  hint = hint === null ? to : clamp(hint + Math.sign(to - hint) * dt * 1.6, 0, 1);
  const floor = el('floor');
  el('quick').style.visibility = chips.length ? 'hidden' : '';
  el('welcome').hidden = !hint && chips.length > 0;
  floor.hidden = !hint;
  floor.style.opacity = hint;
}

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);

function drawBox() {
  const g = ctx2d(), k = scaleNow();
  for (const d of drags.values()) if (d.box && d.moved) {
    const b = toWorld(d.px, d.py);
    g.save();
    g.beginPath();
    g.rect(Math.min(d.box.x, b.x), Math.min(d.box.y, b.y), Math.abs(b.x - d.box.x), Math.abs(b.y - d.box.y));
    g.fillStyle = 'rgba(90,92,150,.09)';
    g.fill();
    g.lineWidth = 1.5 / k;
    g.setLineDash([6 / k, 5 / k]);
    g.strokeStyle = '#6d6f9c';
    g.stroke();
    g.restore();
  }
}
function drawPiece(c) {
  if (c.join) { for (const q of c.join.pieces) drawChip(q.c, q.x, q.y, 1, q.w); return; }
  const k = c.pop < 1 ? 0.7 + 0.3 * ease(c.pop) : 1 + 0.06 * c.bump, w = c.glide ? c.glide.w : c.w;
  const g = ctx2d(), at = c.glide || moving || pinch ? { x: c.x + (c.tx || 0), y: c.y + (c.ty || 0) } : onPixel(c.x + (c.tx || 0), c.y + (c.ty || 0), w, c.h);
  g.save();
  g.globalAlpha = 1 - 0.6 * (c.dim || 0);
  if (c.held) lifted(g, c, at, w);
  drawChip(c, at.x, at.y, c.held ? 1 : k, w);
  g.restore();
}
function onPixel(x, y, w, h) {
  const k = scaleNow(), d = pixelDensity(), fix = (v, half, from, to) => (Math.round((((v - half) - from) * k + to) * d) / d - to) / k + from + half;
  return { x: fix(x, w / 2, cam.x, home.x), y: fix(y, h / 2, cam.y, home.y) };
}
function lifted(g, c, at, w) {
  g.save();
  g.shadowColor = 'rgba(30,30,70,.42)';
  g.shadowBlur = 16 * pixelDensity();
  g.shadowOffsetY = 6 * pixelDensity();
  g.beginPath();
  g.roundRect(at.x - w / 2, at.y - c.h / 2, w, c.h, c.h * 0.2);
  g.fill();
  g.restore();
}
function drawGhosts(dt) {
  const g = ctx2d();
  for (const q of ghosts) {
    q.t += dt / 0.24;
    if (q.t >= 1) continue;
    g.save();
    g.globalAlpha = (1 - q.t) ** 1.4;
    drawChip(q.c, q.x, q.y, 1 - 0.55 * q.t * q.t, q.c.w);
    g.restore();
  }
  ghosts = ghosts.filter((q) => q.t < 1);
}
function vanish(list) {
  const seen = list.length > 40 ? list.filter(visible) : list, each = Math.max(2, Math.min(12, Math.round(160 / Math.max(1, seen.length))));
  for (const c of seen) {
    const x = c.x + (c.tx || 0), y = c.y + (c.ty || 0), cells = c.parts || [{ x: 0, w: c.w, role: '' }];
    ghosts.push({ c: { ...c, fit: 0, glow: 0, dim: 0, open: 0 }, x, y, t: 0 });
    for (let i = 0; i < each; i++) {
      const q = cells[i % cells.length], a = Math.random() * TWO_PI, v = UNIT * (2.5 + Math.random() * 4.5);
      sparks.push({ x: x - c.w / 2 + q.x + Math.random() * q.w, y: y + (Math.random() - 0.5) * c.h * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.3, r: UNIT * (0.07 + Math.random() * 0.08), colour: c.parts ? partColour(q.role) : colourOf(c.p) || '#8d8fa8' });
    }
  }
  wake();
}

function drawChip(c, x, y, scale, w) {
  const g = ctx2d(), p = c.p, s = c.s, h = c.h, face = c.face, base = colourOf(p) || '#8d8fa8';
  const rim = shade(p.k === 'stem' ? '#8d8fa8' : base, -0.36), r = rounded(p) ? h * 0.27 : s * 0.12;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.translate(-w / 2, -h / 2);
  Snap.halo(g, c, w, r, g.globalAlpha);
  if (picked.has(c)) {
    g.beginPath();
    g.roundRect(-5, -5, w + 10, h + 10, r + 5);
    g.lineWidth = 2.6;
    g.setLineDash([8, 5]);
    g.strokeStyle = '#3c3e5c';
    g.stroke();
    g.setLineDash([]);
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
  for (const [i, q] of cells.entries()) if (q.mark && q.mark !== ' ') {
    g.save();
    inkFor(g, s);
    g.textAlign = 'center';
    if (c.open > 0.02 && c.seam === i) { g.fillStyle = '#6d6f8f'; g.shadowColor = 'transparent'; }
    g.fillText(q.mark, q.x * k, face / 2 + s * 0.05);
    g.restore();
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
  const d = pixelDensity(), l = Math.max(0, Math.floor(panel.x - 2)), t = Math.max(0, Math.floor(panel.y - 6));
  const w = width - l, h = Math.max(1, Math.ceil(height - t)), key = [sheet.stamp, d, l, t, w, h, panel.x, panel.y, panel.w, panel.h, lift, wide, ready, tab, typed.value.trim(), shelf.length > 0, flow.next < offered.length, Suggest.ready(), aim ? aim.p.t : ''].join('|');
  if (w < 1) return;
  if (key !== sheet.key) {
    if (sheet.node.width !== Math.round(w * d) || sheet.node.height !== Math.round(h * d)) Object.assign(sheet.node, { width: Math.round(w * d), height: Math.round(h * d) });
    const g = sheet.node.getContext('2d');
    g.setTransform(d, 0, 0, d, -l * d, -t * d);
    g.clearRect(l, t, w, h);
    g.textRendering = 'geometricPrecision';
    easel = g;
    try { paintPanel(); } finally { easel = null; }
    sheet.key = key;
  }
  drawingContext.drawImage(sheet.node, l, t, sheet.node.width / d, sheet.node.height / d);
}
function paintPanel() {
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
    c.bump = Math.max(0, c.bump - dt * 5);
    const target = hover === c && seam && !c.held && !c.glide && !c.join ? 1 : 0;
    if (target) c.seam = seam;
    c.open = (c.open || 0) + (target - (c.open || 0)) * Math.min(1, dt * 16);
    if (c.open < 0.01) c.open = 0;
    const lit = [...drags.values()].some((d) => d.match && (d.match.o === c || d.chip === c)) ? 1 : 0;
    c.glow = clamp((c.glow || 0) + (lit ? 8 : -8) * dt, 0, 1);
    if (c.glide) stepGlide(c, dt);
    if (c.join) stepJoin(c, dt);
  }
  snapping = Snap.step(dt);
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
    c.bump = 1;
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
  if (!anywhere) solid.push(...covers().map((o) => ({ x: o.x, y: o.y, w: (o.w + w) / 2, h: (o.h + h) / 2 })));
  const s = inArea(), low = { x: s.l + w / 2, y: s.t + h / 2 }, high = { x: s.r - w / 2, y: s.b - h / 2 };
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
const visible = (c) => { const s = inArea(); return c.x > s.l && c.x < s.r && c.y > s.t && c.y < s.b; };

function spanOf(c, from, to) {
  const own = c.parts.filter((q) => q.part >= from && q.part < to);
  const a = Math.min(...own.map((q) => q.x)), b = Math.max(...own.map((q) => q.x + q.w));
  return { mid: (a + b) / 2 - c.w / 2, w: b - a, first: c.parts.indexOf(own[0]) };
}

function fuse(moved, o, p, before) {
  finishMotion(o);
  const left = before ? moved : o, right = left === moved ? o : moved;
  const core = (id) => id.replace(/^[\^?+-]|-$/g, ''), solid = (parts) => parts.filter((id) => !Morph.isForm(id)), own = solid(p.parts), heads = (a) => solid(a.p.parts).every((id, i) => own[i] !== undefined && core(own[i]) === core(id));
  const first = heads(left) || !heads(right) ? left : right, second = first === left ? right : left;
  const c = makeChip(p, o.x, o.y), total = p.parts.length, plain = first.p.parts.length + second.p.parts.length === total;
  let n = first.p.parts.length, m = n;
  if (!plain) {
    const count = solid(first.p.parts).length, at = p.parts.map((id, i) => Morph.isForm(id) ? -1 : i).filter((i) => i >= 0);
    m = count < at.length ? at[count] : total - 1;
    n = Math.max(1, Math.min(m, (at[count - 1] ?? 0) + 1));
  }
  const spans = new Map([[first, spanOf(c, 0, n)], [second, spanOf(c, m, total)]]);
  c.x = o.x - spans.get(o).mid;
  chips = chips.filter((x) => x !== moved && x !== o);
  if (menuChip === moved || menuChip === o) closeMenu();
  hover = null; seam = 0;
  const at = Math.max(...[...spans.values()].map((s) => s.first));
  c.join = { t: 0, time: 0.14 - 0.08 * Snap.pull, at: at > 0 ? [at] : [], pieces: [o, moved].map((m) => ({ c: m, x0: m.x, y0: m.y, x: m.x, y: m.y, w: m.w, dx: spans.get(m).mid, w1: spans.get(m).w })) };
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

function deleteChip(c) { deleteChips([c]); }
function deleteChips(list) {
  vanish(list);
  for (const c of list) { removeChip(c); remember(c.p); }
  playSound('remove');
  saveBoard();
  stir();
}

function endSearch() {
  if (!typed.value.trim()) return;
  typed.value = '';
  if (aim) tab = 'fits';
  refresh();
}

function dropChip(c, match, fresh, hidden) {
  c.held = false;
  if (fresh) { added++; latest = c.p; latestChip = c; }
  if (match && !hidden && chips.includes(match.o)) { c.x += c.tx || 0; c.y += c.ty || 0; fuse(c, match.o, match.p, match.left); if (fresh) remember(c.p); return; }
  playSound('put');
  if (!fresh || c.p.k === 'word' || !aim) setAim(c);
  if (fresh) remember(c.p);
  const s = inArea(), x = clamp(c.x, s.l + c.w / 2, s.r - c.w / 2), y = clamp(c.y, s.t + c.h / 2, s.b - c.h / 2), under = covers().some((o) => Math.abs(o.x - x) < (o.w + c.w) / 2 && Math.abs(o.y - y) < (o.h + c.h) / 2);
  if (hidden || under || Math.hypot(x - c.x, y - c.y) * scaleNow() > 1) { const spot = freeSpot(c.w, c.h, x, y, [c]); glideTo(c, spot.x, spot.y, 0.2); } else stir();
  saveBoard();
}

function dropGroup(list) {
  const s = inArea(), l = Math.min(...list.map((c) => c.x - c.w / 2)), r = Math.max(...list.map((c) => c.x + c.w / 2)), t = Math.min(...list.map((c) => c.y - c.h / 2)), b = Math.max(...list.map((c) => c.y + c.h / 2));
  const dx = l < s.l ? s.l - l : r > s.r ? Math.max(s.r - r, s.l - l) : 0, dy = t < s.t ? s.t - t : b > s.b ? Math.max(s.b - b, s.t - t) : 0;
  if (dx || dy) for (const c of list) glideTo(c, c.x + dx, c.y + dy, 0.2);
  playSound('put');
  stir();
  saveBoard();
}

function addPiece(p, x, y, near) {
  const c = makeChip({ ...p }, x, y);
  added++;
  latest = p;
  latestChip = c;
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
function addAgain() {
  const p = latest || recent[0];
  if (!ready || !p) return;
  const near = latestChip && chips.includes(latestChip) && visible(latestChip) ? latestChip : null, from = near || toWorld(home.x, home.y);
  addPiece(p, from.x, from.y, near);
}
const subjects = () => picked.size ? [...picked] : hover && chips.includes(hover) ? [hover] : aim && chips.includes(aim) ? [aim] : [];
function duplicate(list) {
  if (!ready || !list.length) return;
  list.forEach(finishMotion);
  const l = Math.min(...list.map((c) => c.x - c.w / 2)), r = Math.max(...list.map((c) => c.x + c.w / 2)), t = Math.min(...list.map((c) => c.y - c.h / 2)), b = Math.max(...list.map((c) => c.y + c.h / 2)), x = (l + r) / 2, y = (t + b) / 2;
  const spot = freeSpot(r - l, b - t, r + 10 + (r - l) / 2, y, []), made = list.map((c) => makeChip({ ...c.p }, c.x, c.y));
  made.forEach((m, i) => glideTo(m, spot.x + list[i].x - x, spot.y + list[i].y - y, 0.22));
  if (list.length > 1) { picked.clear(); for (const m of made) picked.add(m); } else setAim(made[0]);
  reveal([{ x: spot.x, y: spot.y, w: r - l, h: b - t }]);
  playSound('put');
  saveBoard();
}

function reword(c, p) {
  c.p = p;
  sizeChip(c);
  c.bump = 0.7;
  setAim(c);
  saveBoard();
  stir();
}
const onStrip = (c, sy, touch) => c && c.note.endsWith('▾') && !c.join && toWorld(0, sy).y > c.y - c.h / 2 + c.face - (touch ? 5 : 0) / scaleNow();
function nextJob(c) {
  const at = c.jobs.findIndex((q) => sameJob(q, c.p)), kinds = [...new Set(c.jobs.map(jobOf))], next = kinds[(kinds.indexOf(jobOf(c.p)) + 1) % kinds.length];
  reword(c, [...c.jobs.slice(at + 1), ...c.jobs].find((q) => jobOf(q) === next));
  playSound('put');
}

const boardAt = (sx, sy) => { const { x, y } = toWorld(sx, sy); for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; if (Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2) return c; } return null; };
const inPanel = (x, y) => x >= panel.x && y >= panel.y;
const inCard = (x, y) => { const r = menu.getBoundingClientRect(); return !menu.hidden && x > r.left && x < r.right && y > r.top && y < r.bottom; };
const shelfAt = (x, y) => shelf.find((c) => c.p && Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2);

function carry(d) {
  const at = toWorld(d.px, d.py);
  if (d.group) for (const q of d.group) { q.c.x = at.x + q.ox; q.c.y = at.y + q.oy; }
  d.chip.x = at.x + d.ox; d.chip.y = at.y + d.oy;
  d.match = d.over || d.group ? null : Snap.match(d);
}
function dodge() {
  let under = false, low = false, card = false;
  for (const d of drags.values()) if (d.chip && d.moved) {
    const c = d.chip, a = toScreen(c.x - c.w / 2, c.y - c.h / 2), b = toScreen(c.x + c.w / 2, c.y + c.h / 2), over = (r) => a.x < r.right && b.x > r.left && a.y < r.bottom && b.y > r.top;
    under = under || over(tabs.getBoundingClientRect());
    low = low || over(bar.getBoundingClientRect());
    card = card || !menu.hidden && over(menu.getBoundingClientRect());
  }
  menu.classList.toggle('under', card);
  tabs.classList.toggle('under', under);
  bar.classList.toggle('under', low);
}

function beginDrag(node, e, d) {
  drags.set(e.pointerId, Object.assign(d, { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, touch: e.pointerType !== 'mouse', moved: false, match: null, hold: 0, down: e.timeStamp }));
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
    if (d.source && !d.source.card && d.touch && Math.abs(view.axis === 'x' ? x - d.x : y - d.y) > Math.abs(view.axis === 'x' ? y - d.y : x - d.x)) return;
    clearTimeout(d.hold);
    if (d.chip && !chips.includes(d.chip)) { drags.delete(e.pointerId); return; }
    d.moved = true;
    Snap.look(null);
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
      if (!d.source && picked.has(d.chip) && picked.size > 1) d.group = [...picked].filter((c) => chips.includes(c)).map((c) => { finishMotion(c); c.held = true; return { c, ox: c.x - at.x, oy: c.y - at.y }; });
      else if (picked.size) picked.clear();
      if (e.altKey && !d.source) {
        const own = d.group ? d.group.map((q) => q.c) : [d.chip];
        const top = chips.filter((c) => own.includes(c));
        for (const c of own) makeChip({ ...c.p }, c.x, c.y);
        chips = [...chips.filter((c) => !top.includes(c)), ...top];
      }
      playSound('pick');
    }
    document.body.classList.add('dragging');
  }
  if (d.chip) {
    d.px = x; d.py = y;
    d.over = inPanel(x, y);
    el('bin').hidden = !(d.over && !d.source);
    carry(d);
    dodge();
  } else if (d.box) {
    d.px = x; d.py = y;
    const a = d.box, b = toWorld(x, y), l = Math.min(a.x, b.x), r = Math.max(a.x, b.x), t = Math.min(a.y, b.y), w = Math.max(a.y, b.y);
    picked.clear();
    for (const c of chips) if (!c.join && (d.kept.has(c) || c.x + c.w / 2 > l && c.x - c.w / 2 < r && c.y + c.h / 2 > t && c.y - c.h / 2 < w)) picked.add(c);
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
  el('bin').hidden = true;
  if (d.box) { if (!d.moved && !e.shiftKey) picked.clear(); wake(); return; }
  if (d.moved && d.group) {
    dodge();
    const list = d.group.map((q) => q.c).filter((c) => chips.includes(c));
    for (const c of list) c.held = false;
    if (d.over && !lost) deleteChips(list); else dropGroup(list);
    wake();
    return;
  }
  if (!d.moved && !lost && (picking || e.shiftKey) && d.chip && chips.includes(d.chip)) {
    if (picked.has(d.chip)) picked.delete(d.chip); else picked.add(d.chip);
    playSound('pick');
    wake();
    return;
  }
  if (d.moved && d.chip) {
    dodge();
    lastTap = null;
    if (d.over && !d.source && !lost) { deleteChip(d.chip); wake(); return; }
    if (d.source && d.source.card && !d.over && !lost && inCard(e.clientX, e.clientY)) closeMenu();
    if (d.source && (d.over || lost)) removeChip(d.chip);
    else { dropChip(d.chip, lost ? null : d.match, !!d.source, d.over); if (d.source && !d.source.card) endSearch(); }
  } else if (d.moved) saveBoard();
  else if (d.source && !lost) {
    const at = toWorld(d.source.x, d.source.y);
    addPiece(d.source.p, at.x, at.y, d.source.card ? d.source.near : tab === 'fits' && !typed.value.trim() ? aim : null);
    if (!d.source.card) endSearch();
  } else if (d.chip && !lost && chips.includes(d.chip)) {
    const c = d.chip;
    if (onStrip(c, e.clientY, d.touch)) { lastTap = null; nextJob(c); wake(); return; }
    const again = lastTap && lastTap.chip === c && d.down - lastTap.t < TAP_MS;
    setAim(c);
    lastTap = again ? null : { chip: c, t: e.timeStamp };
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
  askClear(false);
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
      other.box = null;
      const d = {};
      beginDrag(node, e, d);
      d.moved = other.moved = true;
      pinch = { a: other, b: d, at: toWorld((other.px + d.px) / 2, (other.py + d.py) / 2), far: Math.max(12, Math.hypot(other.px - d.px, other.py - d.py)) / scaleNow() };
      return;
    }
    const box = !found && !e.button && (picking || e.shiftKey);
    beginDrag(node, e, box ? { chip: null, box: toWorld(e.clientX, e.clientY), kept: new Set(e.shiftKey ? picked : []) } : { chip: found && !found.held ? found : null });
  });
  node.addEventListener('pointermove', (e) => {
    if (drags.has(e.pointerId)) { lead(node, e); return; }
    if (e.pointerType !== 'mouse') return;
    const was = hover, wasSeam = seam;
    hover = inPanel(e.clientX, e.clientY) ? null : boardAt(e.clientX, e.clientY);
    const strip = onStrip(hover, e.clientY, false);
    seam = hover && !strip ? seamAt(hover, toWorld(e.clientX, 0).x, seamReach(hover, false)) : 0;
    node.style.cursor = picking ? hover ? 'pointer' : 'crosshair' : strip ? 'pointer' : seam ? 'col-resize' : hover ? 'grab' : '';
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
    else if (e.pointerType === 'mouse') { const c = under(e); list.style.cursor = c ? 'grab' : ''; Snap.look(c ? c.p : null); }
  });
  list.addEventListener('pointerleave', () => Snap.look(null));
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
  const own = chips.includes(c), actions = [], jobs = own && c.jobs.length > 1 ? c.jobs.map((q) => ({ p: q, on: sameJob(q, c.p), run: () => { reword(c, q); openMenu(c); } })) : [];
  if (own) {
    finishMotion(c);
    setAim(c);
    for (const p of Morph.others(c.p).slice(0, 4)) actions.push([p.t, () => { closeMenu(); reword(c, p); }]);
    if (c.p.parts.length > 1) actions.push(['Split', () => { closeMenu(); splitChip(c); }]);
    actions.push(['Duplicate', () => { closeMenu(); duplicate([c]); }]);
    actions.push(['Delete', () => deleteChip(c), 'delete']);
  }
  const family = (word, b) => {
    const p = Morph.read(word)[0], near = own ? c : null;
    b.style.setProperty('--tone', shade(colourOf(p), -0.18));
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const r = b.getBoundingClientRect();
      beginDrag(b, e, { source: { p, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, s: 16, card: true, near } });
    });
    b.addEventListener('pointermove', (e) => { if (drags.has(e.pointerId)) lead(b, e); else if (e.pointerType === 'mouse') Snap.look(p); });
    b.addEventListener('pointerleave', () => Snap.look(null));
    b.addEventListener('pointerup', endDrag);
    b.addEventListener('pointercancel', endDrag);
    b.addEventListener('click', (e) => { if (!e.detail) { const at = toWorld(home.x, home.y); addPiece(p, at.x, at.y, near); } });
  };
  Card.show(menu, c.p, actions, family, placeMenu, jobs);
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
function closeMenu() { menuChip = null; menu.hidden = true; menu.classList.remove('under'); Snap.look(null); }

function snapshot() {
  const tidy = (n) => +n.toFixed(4);
  return { at: [goal.x, goal.y, goal.z].map(tidy), chips: chips.map((c) => ({ p: c.p, x: tidy(c.glide ? c.glide.x1 : c.x), y: tidy(c.glide ? c.glide.y1 : c.y) })) };
}
function tally() {
  Boards.tally();
  el('clear').disabled = !chips.length;
  el('repeat').disabled = !latest && !recent.length;
}
function pickMode(on) {
  picking = on;
  if (!on) picked.clear();
  el('select').setAttribute('aria-checked', on);
  wake();
}
function askClear(on) {
  el('sure').hidden = !on;
  el('clear').setAttribute('aria-expanded', on);
  bar.classList.toggle('asking', on);
}
function saveBoard() {
  tally();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (_) {} }, 300);
}
const CLIP = 'application/x-morpholizer';
let pointer = null;
function copyChips(e, cut) {
  const field = document.activeElement, marked = getSelection();
  if (field && field.tagName === 'INPUT' && field.selectionStart !== field.selectionEnd || marked && !marked.isCollapsed) return;
  const list = chips.includes(menuChip) ? [menuChip] : subjects();
  if (!list.length || !e.clipboardData) return;
  e.preventDefault();
  const rows = [...list].sort((a, b) => Math.abs(a.y - b.y) > UNIT ? a.y - b.y : a.x - b.x);
  e.clipboardData.setData('text/plain', rows.map((c) => c.p.t).join(' '));
  e.clipboardData.setData(CLIP, JSON.stringify(list.map((c) => { const { origin, whole, ...p } = c.p; return { p, x: c.x, y: c.y }; })));
  if (cut) deleteChips(list);
  else { for (const c of list) c.bump = 0.7; playSound('pick'); wake(); }
}
function pasteChips(e) {
  const field = document.activeElement, data = e.clipboardData && e.clipboardData.getData(CLIP);
  if (!data || !ready || field && field.tagName === 'INPUT' && (field !== typed || field.value)) return;
  let rows = [];
  try { rows = JSON.parse(data).filter((q) => sound(q.p) && Number.isFinite(q.x + q.y)); } catch (_) {}
  if (!rows.length) return;
  e.preventDefault();
  const made = rows.map((q) => makeChip(Morph.renew(q.p), q.x, q.y)), l = Math.min(...made.map((c) => c.x - c.w / 2)), r = Math.max(...made.map((c) => c.x + c.w / 2)), t = Math.min(...made.map((c) => c.y - c.h / 2)), b = Math.max(...made.map((c) => c.y + c.h / 2));
  const on = pointer && !inPanel(pointer.x, pointer.y) && pointer.x > board.l && pointer.y > board.t && pointer.y < board.b, want = on ? toWorld(pointer.x, pointer.y) : toWorld(home.x, home.y), spot = freeSpot(r - l, b - t, want.x, want.y, made);
  for (const c of made) { const x = spot.x + c.x - (l + r) / 2, y = spot.y + c.y - (t + b) / 2; Object.assign(c, { x: want.x + (c.x - (l + r) / 2) * 0.6, y: want.y + (c.y - (t + b) / 2) * 0.6 }); glideTo(c, x, y, 0.22); }
  picked.clear();
  if (made.length > 1) for (const c of made) picked.add(c); else setAim(made[0]);
  reveal([{ x: spot.x, y: spot.y, w: r - l, h: b - t }]);
  playSound('put');
  saveBoard();
}
document.addEventListener('copy', (e) => copyChips(e, false));
document.addEventListener('cut', (e) => copyChips(e, true));
document.addEventListener('paste', pasteChips);
document.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });
const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } };
const sound = (p) => p && p.t && Array.isArray(p.parts) && p.parts.length;
function placeChips(rows, old) {
  for (const { p, x, y } of rows) {
    if (!sound(p)) continue;
    const at = old ? toWorld(x * width, y * height) : { x, y };
    if (Number.isFinite(at.x + at.y)) makeChip(p.k === 'form' && Morph.FORMS[p.form] ? Morph.formPiece(p.form) : Suggest.ready() ? Morph.renew(p) : p, at.x, at.y);
  }
}
function lookAt(at) {
  if (Array.isArray(at) && at.length === 3 && at.every(Number.isFinite)) { [goal.x, goal.y, goal.z] = at; goal.z = clamp(goal.z, ZOOM_LEAST, ZOOM_MOST); snapCamera(); }
  if (chips.length && !chips.some(visible)) { showAll(); snapCamera(); }
}
function wipeBoard() {
  chips = [];
  picked.clear();
  touching.clear();
  closeMenu();
  hover = null; seam = 0;
  setAim(null);
}
function restore() {
  const saved = stored(SAVE_KEY), old = Array.isArray(saved), rows = old ? saved : saved && Array.isArray(saved.chips) ? saved.chips : [];
  recent = (stored(RECENT_KEY) || []).filter(sound);
  if (!old && saved) lookAt(saved.at);
  placeChips(rows, old);
  lookAt(null);
  tally();
  if (chips.length) stir();
}

for (const name in TABS) {
  const b = document.createElement('button'), label = document.createElement('span');
  b.type = 'button';
  b.dataset.tab = name;
  b.setAttribute('role', 'tab');
  b.style.setProperty('--tone', TABS[name]);
  label.textContent = label.dataset.text = name === 'fits' ? 'Explore' : name[0].toUpperCase() + name.slice(1);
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
  if (!typed.value.trim()) { addAgain(); return; }
  if (!shelf.length) return;
  const at = toWorld(shelf[0].x, shelf[0].y);
  addPiece(shelf[0].p, at.x, at.y, null);
  endSearch();
});
el('clear').addEventListener('click', () => { if (chips.length) { askClear(el('sure').hidden); if (!el('sure').hidden) el('yes').focus({ focusVisible: false }); } });
el('no').addEventListener('click', () => askClear(false));
el('yes').addEventListener('click', () => {
  askClear(false);
  if (!chips.length) return;
  Boards.keep(); Boards.forget(); vanish(chips); wipeBoard(); showAll(); playSound('remove'); saveBoard(); stir();
});
el('scatter').addEventListener('click', () => { if (ready) Boards.scatter(deal); });
el('select').addEventListener('click', () => pickMode(!picking));
el('double').addEventListener('click', () => duplicate(subjects()));
el('repeat').addEventListener('click', addAgain);
const press = (box, key, value) => { for (const b of box.querySelectorAll(`[data-${key}]`)) b.setAttribute('aria-pressed', b.dataset[key] === String(value)); };
function setHints(on) {
  Snap.set(on);
  press(el('hints'), 'hints', on ? 'on' : 'off');
  el('settings').classList.toggle('plain', !on);
  try { localStorage.setItem(HINT_KEY, JSON.stringify(on)); } catch (_) {}
}
el('hints').addEventListener('click', (e) => { const b = e.target.closest('[data-hints]'); if (b) setHints(b.dataset.hints === 'on'); });
const sieve = { level: 'all', pairs: 'off', child: 'off' };
function setSieve(change) {
  Object.assign(sieve, change);
  Morph.spaced = sieve.pairs === 'on';
  Suggest.sieve(sieve.level, sieve.child === 'on');
  for (const k in sieve) press(el('sieve'), k, sieve[k]);
  try { localStorage.setItem(SIEVE_KEY, JSON.stringify(sieve)); } catch (_) {}
  lucky = [];
  if (ready) refresh();
}
el('sieve').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setSieve({ ...b.dataset }); });
function setTune(change) {
  Object.assign(tune, change);
  for (const k of ['volume', 'pull', 'reach']) {
    tune[k] = clamp(Math.round(tune[k]) || 0, 0, 100);
    const [bar, box] = el(k).querySelectorAll('input');
    bar.value = tune[k];
    bar.style.setProperty('--full', tune[k] / 100);
    if (document.activeElement !== box) box.value = tune[k];
  }
  press(el('sparks'), 'sparks', tune.sparks);
  Snap.tune(tune);
  if (audio.master) audio.master.gain.value = loudness();
  try { localStorage.setItem(TUNE_KEY, JSON.stringify(tune)); } catch (_) {}
}
for (const k of ['volume', 'pull', 'reach']) {
  const [bar, box] = el(k).querySelectorAll('input');
  bar.addEventListener('input', () => setTune({ [k]: +bar.value }));
  box.addEventListener('input', () => { if (box.value !== '') setTune({ [k]: +box.value }); });
  box.addEventListener('focus', () => box.select());
  box.addEventListener('blur', () => { box.value = tune[k]; });
  if (k === 'volume') for (const n of [bar, box]) n.addEventListener('change', () => playSound('put'));
}
el('sparks').addEventListener('click', (e) => { const b = e.target.closest('[data-sparks]'); if (b) setTune({ sparks: b.dataset.sparks }); });
{
  const kept = stored(TUNE_KEY) || {};
  for (const k in tune) if (typeof kept[k] === typeof tune[k]) tune[k] = kept[k];
}
el('settings').open = !!stored(OPEN_KEY);
el('settings').addEventListener('toggle', () => { try { localStorage.setItem(OPEN_KEY, JSON.stringify(el('settings').open)); } catch (_) {} });
el('quick').addEventListener('click', () => { if (ready) { touched(); Boards.scatter({ count: 10, show: 'parts', lay: 'loose' }); } });
new ResizeObserver(() => { if (window.height && !barDrag) { layout(); wake(); } }).observe(bar);
Object.assign(deal, stored(DEAL_KEY) || {});
function showDeal() {
  deal.count = clamp(Math.round(deal.count) || 5, 1, 30);
  el('many').value = deal.count;
  el('many').style.setProperty('--full', (deal.count - 1) / 29);
  if (document.activeElement !== el('deal') || +el('deal').value > 30) el('deal').value = deal.count;
  for (const b of dealer.querySelectorAll('.pick button')) b.setAttribute('aria-pressed', b.dataset.show ? b.dataset.show === deal.show : b.dataset.lay === deal.lay);
  try { localStorage.setItem(DEAL_KEY, JSON.stringify(deal)); } catch (_) {}
}
dealer.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.id === 'scatter') return;
  if (b.dataset.show) deal.show = b.dataset.show;
  if (b.dataset.lay) deal.lay = b.dataset.lay;
  showDeal();
});
dealer.addEventListener('pointerdown', touched);
el('many').addEventListener('input', () => { deal.count = +el('many').value; showDeal(); });
el('deal').addEventListener('input', () => { if (+el('deal').value >= 1) { deal.count = +el('deal').value; showDeal(); } });
el('deal').addEventListener('blur', () => { el('deal').value = deal.count; });
el('deal').addEventListener('focus', () => el('deal').select());
el('deal').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el('scatter').click(); } });
{
  const kept = stored(SIEVE_KEY) || {};
  for (const k in sieve) if ([...el('sieve').querySelectorAll(`[data-${k}]`)].some((b) => b.dataset[k] === kept[k])) sieve[k] = kept[k];
}
el('sounds').addEventListener('click', (e) => { const b = e.target.closest('[data-sound]'); if (b) pickSounds(b.dataset.sound, true); });
pickSounds(stored(SOUND_KEY) || 'soft');
showDeal();
el('background').addEventListener('click', () => { Sky.set(!Sky.on); el('background').setAttribute('aria-checked', Sky.on); });
el('background').setAttribute('aria-checked', Sky.on);
for (const name in PAGES) PAGES[name].addEventListener('pointerdown', touched);
{
  const saved = stored(BAR_KEY) || {};
  for (const k in barSpots) if (saved[k] && /^(left|right|top|bottom)$/.test(saved[k].side) && saved[k].at >= 0 && saved[k].at <= 1) barSpots[k] = { side: saved[k].side, at: saved[k].at };
}
bar.addEventListener('pointerdown', (e) => {
  unlockAudio();
  closeMenu();
  if (!e.target.closest('#clear, #sure')) askClear(false);
  if (e.button || barDrag || e.target.closest('#sure')) return;
  const r = bar.getBoundingClientRect();
  barDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, grab: bar.classList.contains('across') ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height };
});
window.addEventListener('pointermove', dragBar);
window.addEventListener('pointerup', dropBar);
window.addEventListener('pointercancel', dropBar);
bar.addEventListener('click', (e) => { if (performance.now() - barMoved < 300) { e.stopPropagation(); e.preventDefault(); } }, true);
el('grip').addEventListener('keydown', (e) => {
  const side = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' }[e.key];
  if (side) { e.preventDefault(); parkBar(side, 0.5); }
});
tabs.addEventListener('pointerdown', () => { askClear(false); });
document.addEventListener('keydown', (e) => {
  const writing = document.activeElement && document.activeElement.tagName === 'INPUT';
  if (e.key === 'Escape') { askClear(false); if (picking || picked.size) pickMode(false); if (menu.hidden && typed.value) { typed.value = ''; refresh(); } closeMenu(); wake(); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'd' && !writing) { e.preventDefault(); duplicate(chips.includes(menuChip) ? [menuChip] : subjects()); return; }
  if (e.key === 'Enter' && !e.repeat && menu.hidden && (!document.activeElement || document.activeElement === document.body)) { e.preventDefault(); addAgain(); return; }
  if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !writing && menu.hidden) typed.focus();
  if ((e.key === 'Delete' || e.key === 'Backspace') && !writing && picked.size) { e.preventDefault(); deleteChips([...picked]); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && !writing && (chips.includes(menuChip) || hover)) { e.preventDefault(); deleteChip(chips.includes(menuChip) ? menuChip : hover); }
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
