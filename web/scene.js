// La scena del menu: due eserciti su una scacchiera che arriva all'orizzonte, e in fondo la bandiera.
const Scene = {
  cv: document.getElementById('scene'), on: false, calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
  // [tipo, colore, lato, profondità, fase del dondolio]
  ARMY: [
    ['N', 0, -1.55, 2.5, 0], ['K', 1, 1.6, 2.6, 1.7], ['P', 0, -.62, 3.1, 2.2], ['P', 1, .8, 3.3, .6],
    ['R', 5, -2.9, 3.7, 1.1], ['Q', 3, 3, 3.9, 2.9], ['B', 4, -1.75, 4.6, .4], ['N', 2, 1.75, 4.8, 2],
    ['Q', 6, -4.4, 5.8, 1.4], ['R', 8, 4.5, 6, .2], ['P', 4, -2.6, 6.2, 2.6], ['P', 2, 2.7, 6.4, 1], ['K', 7, -3.7, 8.2, .8], ['B', 9, 3.7, 8.4, 1.9]
  ],
  init() {
    new ResizeObserver(() => {
      const r = this.cv.getBoundingClientRect(); if (!r.width) return;
      this.d = Math.min(devicePixelRatio || 1, 2); this.w = r.width; this.h = r.height;
      this.cv.width = this.w * this.d; this.cv.height = this.h * this.d; this.draw(performance.now());
    }).observe(this.cv);
    const loop = t => { if (this.on && !this.calm && this.w && t - (this.t || 0) > 32) { this.t = t; this.draw(t); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  },
  draw(now) {
    const g = this.cv.getContext('2d'), { w, h, d } = this, t = this.calm ? 1 : now / 1000, wide = w > h;
    const cx = w * (wide && w > 820 ? .68 : .5), f = Math.min(w * (wide ? .3 : .52), h * .5), H = 1.15;
    const hor = wide ? h * .42 : Math.max(h * .34, f * .52 + 168); // il sole resta sotto il titolo
    const at = (x, z) => [cx + x * f / z, hor + H * f / z];
    g.setTransform(d, 0, 0, d, 0, 0);
    let c = g.createLinearGradient(0, 0, 0, hor); c.addColorStop(0, '#17323a'); c.addColorStop(1, '#2f7078');
    g.fillStyle = c; g.fillRect(0, 0, w, hor + 1);
    const R = f * .46; // sole
    g.fillStyle = '#ff6a55'; g.beginPath(); g.arc(cx, hor - R * .12, R, 0, 7); g.fill();
    g.fillStyle = '#ff8a6b'; g.beginPath(); g.arc(cx, hor - R * .12, R * .74, 0, 7); g.fill();
    // colline
    [['#285a63', .2, .9, 0], ['#1f4a53', .12, 1.7, 2]].forEach(([col, a, k, o]) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, hor + 2);
      for (let x = 0; x <= w + 12; x += 12) { const u = (x - cx) / f; g.lineTo(x, hor - f * a * (.35 + .65 * Math.abs(Math.sin(u * k + o))) * Math.min(1, .15 + Math.abs(u) * .8)); }
      g.lineTo(w, hor + 2); g.fill();
    });
    // scacchiera
    g.fillStyle = '#e6eef0'; g.fillRect(0, hor, w, h - hor);
    g.fillStyle = '#a9c4ca'; g.beginPath();
    const near = Math.max(.5, H * f / (h - hor) * .95);
    for (let r = 0; r < 26; r++) {
      const z0 = Math.max(near, r * .8), z1 = (r + 1) * .8; if (z1 <= near) continue;
      const m = Math.ceil(Math.max(cx, w - cx) * z1 / f / .8) + 1;
      for (let k = -m; k < m; k++) if ((k + r) & 1) {
        const a = k * .8, b = a + .8; g.moveTo(...at(a, z0)); g.lineTo(...at(b, z0)); g.lineTo(...at(b, z1)); g.lineTo(...at(a, z1)); g.closePath();
      }
    }
    g.fill();
    c = g.createLinearGradient(0, hor, 0, hor + f * .22); c.addColorStop(0, '#ff9f82'); c.addColorStop(1, '#ff9f8200');
    g.fillStyle = c; g.fillRect(0, hor, w, f * .22);
    // bandiera sul piedistallo
    const [fx, fy] = at(0, 5.4), s = f / 5.4 * 2.7;
    g.fillStyle = '#17323a'; g.beginPath(); g.ellipse(fx, fy, s * .3, s * .07, 0, 0, 7); g.fill();
    g.fillStyle = '#48616a'; g.beginPath(); g.roundRect(fx - s * .2, fy - s * .13, s * .4, s * .15, s * .04); g.fill();
    const px = fx - s * .02, top = fy - s * 1.15, L = s * .72, wave = i => Math.sin(i * 5 - t * 4) * s * .045 * i;
    g.beginPath(); g.moveTo(px, top);
    for (let i = 0; i <= 1; i += .1) g.lineTo(px + i * L, top + wave(i));
    g.lineTo(px + L * .84, top + s * .2 + wave(.84));
    for (let i = 1; i >= -.01; i -= .1) g.lineTo(px + i * L, top + s * .42 + wave(Math.max(0, i)));
    g.closePath(); g.lineJoin = 'round'; g.strokeStyle = '#13262d'; g.lineWidth = s * .05; g.stroke(); g.fillStyle = '#ffc93c'; g.fill();
    g.fillStyle = '#13262d'; g.beginPath(); g.roundRect(px - s * .055, top - s * .08, s * .09, s * 1.1, s * .04); g.fill();
    g.fillStyle = '#d99a12'; g.beginPath(); g.roundRect(px - s * .035, top - s * .06, s * .05, s * 1.06, s * .02); g.fill();
    // eserciti, dal fondo verso di noi
    [...this.ARMY].sort((a, b) => b[3] - a[3]).forEach(([k, col, x, z, o]) => {
      const [X, Y] = at(x, z), u = f / z * 1.5 * (k === 'P' ? .8 : 1), hop = Math.max(0, Math.sin(t * 1.6 + o * 2.1) - .75) * u * .35;
      if (X < -u || X > w + u) return;
      g.fillStyle = 'rgba(15,37,44,.28)'; g.beginPath(); g.ellipse(X + u * .1, Y, u * .36, u * .08, 0, 0, 7); g.fill();
      g.drawImage(Art.sprite(k, Art.COLORS[col], Math.round(u * d)), X - u / 2, Y - u * .92 - hop, u, u);
    });
  }
};
