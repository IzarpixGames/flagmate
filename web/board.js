// Il campo: disegno, inquadratura, tocchi. Non sa niente di turni: chiama Board.onPick(casella).
const Board = {
  cv: document.getElementById('board'), g: null, w: 0, h: 0, cam: { x: 0, y: 0, z: 1 }, fitZ: 1,
  s: null, rot: 0, sel: -1, targets: [], danger: new Set(), last: null, hint: null, cursor: -1, peek: null,
  anim: null, fx: [], dirty: true, calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
  onPick() {}, insets: 10, touched: false,

  init() {
    this.g = this.cv.getContext('2d');
    new ResizeObserver(() => {
      const r = this.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 3);
      if (!r.width || !r.height) return;
      const keep = this.w && this.touched ? this.toCell(this.w / 2, this.h / 2) : null;
      this.w = r.width; this.h = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.d = d;
      if (keep) this.center(keep[0], keep[1], this.cam.z); else this.fit();
    }).observe(this.cv);
    this.input();
    const loop = t => { if (this.dirty || this.anim || this.fx.length) this.draw(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  },
  set(s, rot) {
    const fresh = !this.s || this.s.N !== s.N || this.rot !== rot;
    this.s = s; this.rot = rot; this.dirty = true;
    if (fresh) this.fit();
  },
  clear() { this.sel = -1; this.targets = []; this.danger.clear(); this.hint = null; this.peek = null; this.dirty = true; },

  // casella -> posizione sullo schermo ruotata (la tua base sta sempre in basso), e ritorno
  view(q) {
    const N = this.s.N, x = q % N, y = Math.floor(q / N);
    return [[x, y], [y, N - 1 - x], [N - 1 - x, N - 1 - y], [N - 1 - y, x]][this.rot];
  },
  square(vx, vy) {
    const N = this.s.N;
    if (vx < 0 || vy < 0 || vx >= N || vy >= N) return -1;
    const [x, y] = [[vx, vy], [N - 1 - vy, vx], [N - 1 - vx, N - 1 - vy], [vy, N - 1 - vx]][this.rot];
    return y * N + x;
  },
  toCell(px, py) { return [(px - this.cam.x) / this.cam.z, (py - this.cam.y) / this.cam.z]; },
  fit() {
    if (!this.s || !this.w) return;
    // se non c'è margine attorno al campo, lascia sotto una fascia per i pulsanti dello zoom
    this.room = (this.h - this.w) / 2 > 50 || (this.w - this.h) / 2 > 150 ? 0 : 50;
    this.fitZ = (Math.min(this.w, this.h - this.room) - this.insets * 2) / this.s.N;
    this.touched = false;
    this.center(this.s.N / 2, this.s.N / 2, this.fitZ);
  },
  center(cx, cy, z) {
    this.cam.z = Math.max(this.fitZ, Math.min(90, z));
    this.cam.x = this.w / 2 - cx * this.cam.z; this.cam.y = this.h / 2 - cy * this.cam.z; this.clamp();
  },
  zoomAt(px, py, k) {
    const [cx, cy] = this.toCell(px, py), z = Math.max(this.fitZ, Math.min(90, this.cam.z * k));
    this.cam = { z, x: px - cx * z, y: py - cy * z }; this.touched = z > this.fitZ * 1.01; this.clamp();
  },
  clamp() {
    const size = this.s.N * this.cam.z, m = 40;
    for (const [k, full] of [['x', this.w], ['y', this.h - (this.room || 0)]])
      this.cam[k] = size <= full ? (full - size) / 2 : Math.min(m, Math.max(full - size - m, this.cam[k]));
    this.dirty = true;
  },

  input() {
    const pts = new Map(); let moved = false, pinch = 0, pressed = null;
    const at = e => { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    this.cv.addEventListener('pointerdown', e => {
      try { this.cv.setPointerCapture(e.pointerId); } catch {}
      pts.set(e.pointerId, at(e));
      if (pts.size === 1) { moved = false; pressed = at(e); } else moved = true;
      pinch = 0;
    });
    this.cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !this.s) return;
      const old = pts.get(e.pointerId), now = at(e);
      pts.set(e.pointerId, now);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
        pinch = d;
        this.cam.x += (now[0] - old[0]) / 2; this.cam.y += (now[1] - old[1]) / 2; this.clamp();
      } else {
        if (!moved && Math.hypot(now[0] - pressed[0], now[1] - pressed[1]) < 9) return;
        if (!moved) { moved = true; this.cam.x += now[0] - pressed[0]; this.cam.y += now[1] - pressed[1]; }
        else { this.cam.x += now[0] - old[0]; this.cam.y += now[1] - old[1]; }
        this.clamp();
      }
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return;
      pinch = 0;
      if (e.type === 'pointercancel' || moved || pts.size || !this.s) return;
      const p = at(e), c = this.toCell(...p), q = this.square(Math.floor(c[0]), Math.floor(c[1]));
      if (q < 0) return;
      // Dito su caselle minuscole: il primo tocco avvicina, il secondo sceglie.
      if (e.pointerType === 'touch' && this.cam.z < 25) { this.touched = true; this.center(c[0], c[1], 36); return; }
      this.cursor = -1; this.onPick(q);
    };
    this.cv.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('wheel', e => { e.preventDefault(); if (this.s) this.zoomAt(...at(e), Math.exp(-e.deltaY * .002)); }, { passive: false });
    this.cv.addEventListener('keydown', e => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!this.s) return;
      if (k) {
        const N = this.s.N, v = this.cursor < 0 ? [N >> 1, N - 1] : this.view(this.cursor);
        const n = this.square(v[0] + k[0], v[1] + k[1]);
        if (this.cursor < 0 || n >= 0) this.cursor = this.cursor < 0 ? this.square(...v) : n;
        const [x, y] = this.view(this.cursor), px = (x + .5) * this.cam.z + this.cam.x, py = (y + .5) * this.cam.z + this.cam.y;
        if (px < 0 || py < 0 || px > this.w || py > this.h) this.center(x + .5, y + .5, this.cam.z);
      } else if ((e.key === 'Enter' || e.key === ' ') && this.cursor >= 0) this.onPick(this.cursor);
      else return;
      e.preventDefault(); this.dirty = true;
    });
    const mid = k => () => this.s && this.zoomAt(this.w / 2, this.h / 2, k);
    document.getElementById('zin').onclick = mid(1.5);
    document.getElementById('zout').onclick = mid(1 / 1.5);
    document.getElementById('zfit').onclick = () => this.fit();
  },

  // mostra una mossa già avvenuta: p è la pedina com'era prima
  play(from, to, p, hit, blocked, ms) {
    this.last = [from, to];
    this.anim = this.calm || ms <= 0 ? null : { from, to, p, hit, blocked, ms, t0: performance.now() };
    this.dirty = true;
  },
  pop(q, text, color) {
    const near = this.fx.filter(f => f.q === q).length;
    this.fx.push({ q, text, color, t0: performance.now() + near * 250 });
  },

  piece(p, x, y, a = 1) { // x,y in caselle dello schermo
    const g = this.g, z = this.cam.z, px = Math.max(8, Math.round(z * this.d));
    const X = x * z + this.cam.x, Y = y * z + this.cam.y;
    if (X < -z || Y < -z || X > this.w || Y > this.h) return;
    g.globalAlpha = a;
    g.drawImage(Art.sprite(p.t, p.o < 0 ? Art.DEAD : Art.COLORS[p.o], px), X, Y, z, z);
    if (p.sh) {
      g.strokeStyle = '#17323a'; g.lineWidth = Math.max(2.5, z * .1); g.beginPath(); g.roundRect(X + z * .05, Y + z * .05, z * .9, z * .9, z * .26); g.stroke();
      g.strokeStyle = '#ffc93c'; g.lineWidth = Math.max(1.3, z * .05); g.stroke();
    }
    if (p.lp) {
      g.fillStyle = '#17323a'; g.beginPath(); g.arc(X + z * .19, Y + z * .8, z * .17, 0, 7); g.fill();
      Art.icon(g, 'leap', X + z * .07, Y + z * .68, z * .24, '#ffc93c');
    }
    if (p.fl && p.fl.length) Art.flag(g, X + z * .56, Y - z * .12, z * .62);
    g.globalAlpha = 1;
  },

  draw(now) {
    const { g, s, d, cam: { x: ox, y: oy, z } } = this;
    this.dirty = false;
    if (!s || !this.w) return;
    const N = s.N, size = N * z;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    const cell = (q, inset = 0) => { const [x, y] = this.view(q); return [x * z + ox + inset, y * z + oy + inset, z - 2 * inset, z - 2 * inset]; };
    // piano del campo
    g.fillStyle = '#0f252c'; g.beginPath(); g.roundRect(ox - 6, oy - 4, size + 12, size + 16, 12); g.fill();
    g.fillStyle = '#eef2f4'; g.fillRect(ox, oy, size, size);
    g.fillStyle = '#d5dee3'; g.beginPath();
    for (let y = 0; y < N; y++) for (let x = (y + 1) % 2; x < N; x += 2) g.rect(x * z + ox, y * z + oy, z, z);
    g.fill();
    // basi
    s.players.forEach((p, i) => {
      g.fillStyle = p.alive ? Art.COLORS[i] : Art.DEAD; g.globalAlpha = p.alive ? .3 : .25;
      p.home.forEach(q => g.fillRect(...cell(q))); g.globalAlpha = 1;
      const v = p.home.map(q => this.view(q)), xs = v.map(a => a[0]), ys = v.map(a => a[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(1.5, z * .08);
      g.strokeRect(x0 * z + ox, y0 * z + oy, (Math.max(...xs) - x0 + 1) * z, (Math.max(...ys) - y0 + 1) * z);
    });
    // dove torna la bandiera
    s.flags.forEach(f => {
      const [x, y, w] = cell(f.home);
      g.fillStyle = '#ffe9ae'; g.fillRect(x, y, w, w);
      g.strokeStyle = '#e0a51f'; g.lineWidth = Math.max(1.5, z * .07); g.strokeRect(x + z * .1, y + z * .1, z * .8, z * .8);
    });
    if (this.last) { g.fillStyle = 'rgba(255,201,60,.5)'; this.last.forEach(q => g.fillRect(...cell(q))); }
    for (const q in s.tiles) { const [x, y] = cell(+q); Art.tile(g, s.tiles[q], x, y, z); }
    // rocce
    s.rocks.forEach((r, q) => {
      if (!r) return;
      const [x, y] = cell(q), e = z * .06, c = z * .2;
      g.fillStyle = '#48616a'; g.beginPath(); g.roundRect(x + e, y + e * 2, z - 2 * e, z - 3 * e, c); g.fill();
      g.fillStyle = '#759099'; g.beginPath(); g.roundRect(x + e, y + e, z - 2 * e, z * .68, c); g.fill();
      g.fillStyle = '#93abb3'; g.beginPath(); g.roundRect(x + z * .18, y + z * .16, z * .34, z * .13, z * .06); g.fill();
    });
    s.flags.forEach(f => { if (f.at >= 0) { const [x, y] = cell(f.at); Art.flag(g, x + z * .2, y + z * .08, z * .84); } });
    if (this.sel >= 0) { g.fillStyle = 'rgba(255,201,60,.85)'; g.fillRect(...cell(this.sel)); }
    if (this.hint) { g.strokeStyle = '#f2a900'; g.lineWidth = Math.max(3, z * .12); this.hint.forEach(q => g.strokeRect(...cell(q, z * .06))); }
    // pedine
    const a = this.anim, k = a ? Math.min(1, Math.max(0, (now - a.t0) / a.ms)) : 1, ease = 1 - (1 - k) ** 3;
    const still = a ? (a.blocked ? a.from : a.to) : -1;
    s.board.forEach((p, q) => { if (p && q !== still) this.piece(p, ...this.view(q)); });
    if (a) {
      const A = this.view(a.from), B = this.view(a.to), m = a.blocked ? Math.sin(k * Math.PI) * .7 : ease;
      if (a.hit && !a.blocked) this.piece(a.hit, ...B, 1 - k);
      this.piece(a.p, A[0] + (B[0] - A[0]) * m, A[1] + (B[1] - A[1]) * m);
      if (k >= 1) { this.anim = null; this.dirty = true; }
    }
    // mosse possibili: pallino = libera, cornice = si mangia, corallo = lì ti possono mangiare
    const dots = this.peek ? this.peek.list : this.targets;
    dots.forEach(q => {
      const [x, y] = cell(q), bad = !this.peek && this.danger.has(q), full = s.board[q];
      g.fillStyle = g.strokeStyle = this.peek ? this.peek.color : bad ? '#f04438' : '#17323a';
      if (full) { g.lineWidth = Math.max(2.5, z * .1); g.beginPath(); g.roundRect(x + z * .05, y + z * .05, z * .9, z * .9, z * .2); g.stroke(); }
      else {
        g.beginPath(); g.arc(x + z / 2, y + z / 2, z * .17, 0, 7); g.fill();
        if (s.tiles[q] || s.flags.some(f => f.at === q)) { g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, z * .05); g.stroke(); }
      }
    });
    if (this.cursor >= 0) { g.strokeStyle = '#e8384f'; g.lineWidth = 3; g.strokeRect(...cell(this.cursor, 1.5)); }
    // scritte che salgono
    this.fx = this.fx.filter(f => now - f.t0 < 1300);
    if (!this.fx.length) this.dirty = true;
    this.fx.forEach(f => {
      const t = (now - f.t0) / 1300; if (t < 0) return;
      const [x, y] = this.view(f.q), px = Math.max(14, Math.min(22, z * .5));
      g.font = `800 ${px}px Figtree,sans-serif`; g.textAlign = 'center'; g.globalAlpha = Math.min(1, (1 - t) * 3);
      const half = g.measureText(f.text).width / 2 + 10, X = Math.max(half, Math.min(this.w - half, (x + .5) * z + ox));
      const Y = Math.max(px + 8, y * z + oy - 6 - (this.calm ? 0 : t * 26));
      g.fillStyle = '#17323a'; g.beginPath(); g.roundRect(X - half, Y - px, half * 2, px * 1.45, 8); g.fill();
      g.fillStyle = f.color || '#ffc93c'; g.fillText(f.text, X, Y); g.globalAlpha = 1;
    });
  }
};
