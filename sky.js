const Sky = (() => {
  const KEY = 'morpholizer-background', UNIT_CELL = 150, NEAR = 680, FAR = 62, STEP_MS = 50, REST_MS = 120000;
  const TONES = ['#6BB858', '#AF5F63', '#CAB94C', '#8F5FAF', '#5FA2BC', '#BCA05F', '#74CED9', '#D070A0'];
  const canvas = document.getElementById('sky'), g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const shapes = new Map();
  let on = false, last = 0, active = 0, view = null;

  function noise(x, y, l) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(l + 57, 2147483647 - 58);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0;
      h = Math.imul(h ^ (h >>> 13), 3266489917);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
  }
  function shapeAt(x, y, l) {
    const key = x + ',' + y + ',' + l;
    let s = shapes.get(key);
    if (s !== undefined) return s;
    const r = noise(x, y, l);
    r(); r();
    if (r() > 0.72) s = null;
    else {
      const count = 4 + Math.floor(r() * 4), turn = r() * 6.28;
      const dots = Array.from({ length: count }, (_, i) => ({ a: turn + (i + r() * 0.7) * 6.28 / count, r: 0.12 + r() * 0.2, p: r() * 6.28, q: r() * 6.28, w: 0.6 + r() * 0.8, tone: TONES[Math.floor(r() * TONES.length)], size: 1 + r() * 1 }));
      const links = dots.slice(1).map((_, i) => [Math.floor(r() * (i + 1)), i + 1, -1]);
      for (let i = 0; i < count - 2; i++) { const a = Math.floor(r() * count), b = Math.floor(r() * count); if (a !== b) links.push([a, b, r() * 6.28]); }
      s = { x: 0.32 + r() * 0.36, y: 0.32 + r() * 0.36, dots, links };
    }
    if (shapes.size > 4000) shapes.clear();
    shapes.set(key, s);
    return s;
  }
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  function fit(w, h) {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width === Math.round(w * d) && canvas.height === Math.round(h * d)) return;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  }
  function paint(next) {
    if (next) view = next;
    if (!on || !view) return;
    const { k, x, y, w, h } = view, now = performance.now(), t = still.matches ? 0 : now / 1000, z = Math.log2(k);
    last = now;
    fit(w, h);
    const d = canvas.width / w;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineWidth = 1;
    for (let l = Math.ceil(Math.log2(FAR / UNIT_CELL / k)); UNIT_CELL * 2 ** l * k < NEAR; l++) {
      const size = UNIT_CELL * 2 ** l, px = size * k, ink = smooth(FAR, FAR * 2.1, px) * (1 - smooth(NEAR * 0.45, NEAR, px));
      if (ink < 0.02) continue;
      const x0 = Math.floor(x / size), x1 = Math.floor((x + w / k) / size), y0 = Math.floor(y / size), y1 = Math.floor((y + h / k) / size);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const s = shapeAt(cx, cy, l);
        if (!s) continue;
        const mx = ((cx + s.x) * size - x) * k, my = ((cy + s.y) * size - y) * k;
        const at = s.dots.map((n) => {
          const a = n.a + 0.6 * Math.sin(z * 1.4 + n.p) + 0.16 * Math.sin(t * 0.32 * n.w + n.q);
          const r = n.r * px * (1 + 0.38 * Math.sin(z * 2 + n.q) + 0.09 * Math.sin(t * 0.41 * n.w + n.p));
          return [mx + Math.cos(a) * r, my + Math.sin(a) * r];
        });
        g.strokeStyle = '#8d90bd';
        for (const [a, b, p] of s.links) {
          const part = p < 0 ? 1 : 0.5 + 0.5 * Math.sin(z * 2.6 + p + t * 0.2);
          if (part < 0.05) continue;
          g.globalAlpha = 0.3 * ink * part;
          g.beginPath(); g.moveTo(...at[a]); g.lineTo(...at[b]); g.stroke();
        }
        g.globalAlpha = 0.5 * ink;
        s.dots.forEach((n, i) => { g.fillStyle = n.tone; g.beginPath(); g.arc(at[i][0], at[i][1], n.size, 0, 6.2832); g.fill(); });
      }
    }
    g.globalAlpha = 1;
  }
  function drift() {
    if (on && !document.hidden && !still.matches) {
      const now = performance.now();
      if (now - last >= STEP_MS && now - active < REST_MS) requestAnimationFrame(() => paint());
    }
    setTimeout(drift, STEP_MS);
  }
  for (const name of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(name, () => { active = performance.now(); }, { passive: true, capture: true });

  function set(value) {
    on = value;
    canvas.hidden = !on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
    paint();
  }
  let kept = null;
  try { kept = localStorage.getItem(KEY); } catch (_) {}
  set(kept !== '0');
  drift();
  return { paint, set, get on() { return on; }, get painted() { return last; } };
})();
