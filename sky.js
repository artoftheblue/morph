const Sky = (() => {
  const KEY = 'morpholizer-background', CELL = 128, NEAR = 330, FAR = 80, STEP_MS = 50, REST_MS = 120000, EACH = 4;
  const TONES = ['#6BB858', '#AF5F63', '#CAB94C', '#8F5FAF', '#5FA2BC', '#BCA05F', '#74CED9', '#D070A0'], parts = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const canvas = document.getElementById('sky'), LINE = [138, 141, 187].map((v) => v / 255), PAINT = TONES.map(parts);
  let thread = '#8a8dbb';
  let gl = null, g = null, data = new Float32Array(9 * 6 * 4000), used = 0, pen = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const cells = new Map();
  let on = false, last = 0, active = 0, view = null, awake = false;

  function noise(x, y, l) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(l + 57, 2147483647 - 58);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0;
      h = Math.imul(h ^ (h >>> 13), 3266489917);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
  }
  function cellAt(x, y, l) {
    const key = x + ',' + y + ',' + l;
    let s = cells.get(key);
    if (s) return s;
    const r = noise(x, y, l);
    r(); r();
    s = Array.from({ length: EACH }, () => ({ x: r(), y: r(), rare: r(), a: 0.35 + r() * 0.5, b: 0.35 + r() * 0.5, u: 0.1 + r() * 0.16, v: 0.1 + r() * 0.16, p: r() * 6.28, q: r() * 6.28, tone: Math.floor(r() * TONES.length), size: 1 + r() * 1.1 }));
    if (cells.size > 6000) cells.clear();
    cells.set(key, s);
    return s;
  }
  const SHAPE = 'attribute vec2 p;attribute vec3 e;attribute vec4 c;uniform vec2 s;varying vec3 v;varying vec4 k;void main(){v=e;k=c;gl_Position=vec4(p.x/s.x*2.-1.,1.-p.y/s.y*2.,0.,1.);}';
  const FILL = 'precision mediump float;varying vec3 v;varying vec4 k;void main(){float d=v.z-length(v.xy);float a=k.a*clamp(d+.5,0.,1.);gl_FragColor=vec4(k.rgb*a,a);}';
  function open() {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) { g = canvas.getContext('2d'); return; }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pen = null; });
    canvas.addEventListener('webglcontextrestored', () => { last = 0; view = null; wake(); });
  }
  function ready() {
    const make = (type, text) => { const q = gl.createShader(type); gl.shaderSource(q, text); gl.compileShader(q); return q; }, own = gl.createProgram();
    gl.attachShader(own, make(gl.VERTEX_SHADER, SHAPE));
    gl.attachShader(own, make(gl.FRAGMENT_SHADER, FILL));
    gl.linkProgram(own);
    gl.useProgram(own);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    ['p', 'e', 'c'].forEach((name, i) => { const at = gl.getAttribLocation(own, name); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, [2, 3, 4][i], gl.FLOAT, false, 36, [0, 8, 20][i]); });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pen = gl.getUniformLocation(own, 's');
  }
  function put(x, y, u, v, half, tone, alpha) {
    data[used] = x; data[used + 1] = y; data[used + 2] = u; data[used + 3] = v; data[used + 4] = half;
    data[used + 5] = tone[0]; data[used + 6] = tone[1]; data[used + 7] = tone[2]; data[used + 8] = alpha;
    used += 9;
  }
  function room() { if (used + 54 > data.length) { const more = new Float32Array(data.length * 2); more.set(data); data = more; } }
  function stroke(p, q, far, alpha, d) {
    if (!gl) { g.globalAlpha = alpha; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); return; }
    room();
    const w = d * 0.5 + 1, nx = (q[1] - p[1]) / far * w / d, ny = (p[0] - q[0]) / far * w / d, h = d * 0.5;
    put(p[0] + nx, p[1] + ny, w, 0, h, LINE, alpha); put(p[0] - nx, p[1] - ny, -w, 0, h, LINE, alpha); put(q[0] + nx, q[1] + ny, w, 0, h, LINE, alpha);
    put(q[0] + nx, q[1] + ny, w, 0, h, LINE, alpha); put(p[0] - nx, p[1] - ny, -w, 0, h, LINE, alpha); put(q[0] - nx, q[1] - ny, -w, 0, h, LINE, alpha);
  }
  function dot(p, size, tone, alpha, d) {
    if (!gl) { g.fillStyle = TONES[tone]; g.globalAlpha = alpha; g.beginPath(); g.arc(p[0], p[1], size, 0, 6.2832); g.fill(); return; }
    room();
    const w = size * d + 1, o = w / d, h = size * d, c = PAINT[tone], x = p[0], y = p[1];
    put(x - o, y - o, -w, -w, h, c, alpha); put(x + o, y - o, w, -w, h, c, alpha); put(x - o, y + o, -w, w, h, c, alpha);
    put(x - o, y + o, -w, w, h, c, alpha); put(x + o, y - o, w, -w, h, c, alpha); put(x + o, y + o, w, w, h, c, alpha);
  }
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  function fit(w, h) {
    const dense = Math.min(window.devicePixelRatio || 1, 2), d = w * h * dense * dense < 2.2e6 ? dense : 1;
    if (canvas.width === Math.round(w * d) && canvas.height === Math.round(h * d)) return;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  }
  function paint(next) {
    const same = next && view && !['k', 'x', 'y', 'w', 'h'].some((q) => next[q] !== view[q]);
    if (next) view = next;
    if (!on || !view || !awake || same && performance.now() - last < STEP_MS) return;
    if (!gl && !g) open();
    const { k, x, y, w, h, area } = view, now = performance.now(), t = still.matches ? 0 : (now - awake) / 1000, z = Math.log2(k);
    last = now;
    fit(w, h);
    const d = canvas.width / w, mx = (area.l + area.r) / 2, my = (area.t + area.b) / 2, rx = (area.r - area.l) / 2, ry = (area.b - area.t) / 2;
    const edge = (px, py) => Math.max(Math.abs(px - mx) / rx, Math.abs(py - my) / ry);
    used = 0;
    if (g) { g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.lineWidth = 1; g.strokeStyle = thread; }
    for (let l = Math.ceil(Math.log2(FAR / CELL / k)); CELL * 2 ** l * k < NEAR; l++) {
      const size = CELL * 2 ** l, px = size * k, ink = smooth(FAR, FAR * 1.6, px) * (1 - smooth(NEAR * 0.55, NEAR, px)), reach = px * 1.08;
      if (ink < 0.03) continue;
      const x0 = Math.floor((x - size) / size), x1 = Math.floor((Math.min(x + w / k, x + area.r / k) + size) / size), y0 = Math.floor((y - size) / size), y1 = Math.floor((Math.min(y + h / k, y + area.b / k) + size) / size), wide = x1 - x0 + 1;
      const grid = [];
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const row = [], bx = (cx * size - x) * k, by = (cy * size - y) * k, slack = px * 0.85;
        if (Math.max(Math.abs(bx - slack - mx), Math.abs(bx + px + slack - mx)) < rx * 0.5 && Math.max(Math.abs(by - slack - my), Math.abs(by + px + slack - my)) < ry * 0.5 || bx - slack > w || by - slack > h || bx + px + slack < 0 || by + px + slack < 0) { grid.push(row); continue; }
        for (const n of cellAt(cx, cy, l)) {
          const sx = ((cx + n.x + n.a * Math.sin(t * n.u + n.p + z * 0.9)) * size - x) * k, sy = ((cy + n.y + n.b * Math.sin(t * n.v + n.q + z * 0.7)) * size - y) * k;
          const seen = smooth(n.rare * 0.9 - 0.06, n.rare * 0.9 + 0.16, smooth(0.52, 0.98, edge(sx, sy)) * 1.08 + 0.02);
          if (seen > 0.02) row.push([sx, sy, seen, n]);
        }
        grid.push(row);
      }
      const link = (p, q) => {
        const dx = p[0] - q[0], dy = p[1] - q[1], gap = dx * dx + dy * dy;
        if (gap >= reach * reach) return;
        const far = Math.sqrt(gap), power = Math.min(1, (1 - far / reach) * 1.7) * Math.min(p[2], q[2]);
        if (power > 0.05) stroke(p, q, far || 1, (0.05 + 0.44 * power) * ink, d);
      };
      grid.forEach((row, i) => {
        const col = i % wide;
        row.forEach((p, a) => {
          for (let b = a + 1; b < row.length; b++) link(p, row[b]);
          for (const [dx, dy] of [[1, 0], [-1, 1], [0, 1], [1, 1]]) if (col + dx >= 0 && col + dx < wide) for (const q of grid[i + dx + dy * wide] || []) link(p, q);
        });
      });
      for (const row of grid) for (const p of row) dot(p, p[3].size, p[3].tone, (p[2] > 0.55 ? 0.62 : 0.3) * ink, d);
    }
    if (!gl) { g.globalAlpha = 1; return; }
    if (!pen) ready();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(pen, w, h);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, used), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, used / 9);
  }
  function drift() {
    if (on && awake && !document.hidden && document.hasFocus() && !still.matches) {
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
  function dress(line, tones) {
    line.forEach((v, i) => { LINE[i] = v / 255; });
    thread = `rgb(${line.join()})`;
    TONES.forEach((_, i) => { TONES[i] = tones[i % tones.length]; PAINT[i] = parts(TONES[i]); });
    paint();
  }
  let kept = null;
  try { kept = localStorage.getItem(KEY); } catch (_) {}
  set(kept !== '0');
  drift();
  return { paint, set, dress, start: () => { awake = awake || performance.now(); setTimeout(() => { paint(); canvas.classList.add('on'); }, 60); }, get on() { return on; }, get painted() { return last; } };
})();
