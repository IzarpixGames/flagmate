// Disegni: pedine, bandiera, caselle speciali. Tutto su una griglia di 100x100.
const Art = {
  COLORS: ['#e8384f', '#2b6cf0', '#1d9e5f', '#f57c1f', '#8a3fd1', '#f25cae', '#14aebf', '#8c5a37', '#93bd1f', '#39424e'],
  DEAD: '#a9b3ba',
  SHAPE: {
    P: 'M50 20a15 15 0 0 1 10 26l-3 3h6v7h-5c1 9 4 14 10 20H32c6-6 9-11 10-20h-5v-7h6l-3-3a15 15 0 0 1 10-26Z',
    R: 'M26 20h11v8h7v-8h12v8h7v-8h11v20l-9 7 4 29H31l4-29-9-7Z',
    B: 'M50 9a6 6 0 0 1 4 10c12 8 18 21 12 32l-5 6 7 19H32l7-19-5-6c-6-11 0-24 12-32a6 6 0 0 1 4-10Z',
    N: 'M48 9l5 9c17 4 25 19 24 36 0 9-2 15-3 22H32c0-14 11-19 16-29-7 1-10 6-17 7-6 1-11-6-9-11l12-19c2-5 6-8 11-9Z',
    Q: 'M50 10a6 6 0 0 1 4 10l8 17 10-13a6 6 0 1 1 6 4l-9 34 2 14H29l2-14-9-34a6 6 0 1 1 6-4l10 13 8-17a6 6 0 0 1 4-10Z',
    K: 'M45 6h10v8h8v9h-8v8c9-6 24-3 24 11 0 9-7 14-10 21l2 13H29l2-13c-3-7-10-12-10-21 0-14 15-17 24-11v-8h-8v-9h8Z'
  },
  FOOT: 'M27 76h46a3 3 0 0 1 3 3l3 8a3 3 0 0 1-3 4H24a3 3 0 0 1-3-4l3-8a3 3 0 0 1 3-3Z',
  FLAG: 'M12 4a4 4 0 0 1 8 0c12-7 22 5 38-1l-5 13 6 13c-16 6-26-6-39 0v31h-8Z',
  ICON: {
    up: 'M50 18l28 28-10 10-18-18-18 18-10-10ZM50 46l28 28-10 10-18-18-18 18-10-10Z',
    shield: 'M50 16l28 10v20c0 19-12 32-28 39-16-7-28-20-28-39V26Z',
    leap: 'M28 84V34h26V18l28 24-28 24V50H44v34Z',
    turbo: 'M58 12L24 56h20l-6 34 38-48H54Z'
  },
  TILE: {
    up: ['Promozione', 'la pedina sale di grado: pedone, cavallo, alfiere, torre, regina.'],
    shield: ['Scudo', 'annulla la prossima cattura. Chi attacca resta dov\'era e perde il turno.'],
    leap: ['Salto', 'la pedina impara anche il salto del cavallo.'],
    turbo: ['Turbo', 'muovi subito un\'altra volta.']
  },
  NAME: { P: 'pedone', N: 'cavallo', B: 'alfiere', R: 'torre', Q: 'regina', K: 're' },
  cache: new Map(),

  sprite(t, color, px) {
    const key = t + color + px;
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.cache.size > 400) this.cache.clear();
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = px; g.scale(px / 100, px / 100);
    const body = new Path2D(this.SHAPE[t]), foot = new Path2D(this.FOOT);
    g.fillStyle = 'rgba(15,37,44,.2)'; g.beginPath(); g.ellipse(53, 90, 32, 6, 0, 0, 7); g.fill();
    g.lineJoin = 'round'; g.strokeStyle = '#13262d'; g.lineWidth = 7; g.stroke(body); g.stroke(foot);
    g.fillStyle = color; g.fill(body); g.fill(foot);
    for (const p of [body, foot]) {
      g.save(); g.clip(p);
      g.fillStyle = 'rgba(8,20,40,.24)'; g.beginPath(); g.moveTo(54, 0); g.bezierCurveTo(44, 34, 62, 60, 52, 100); g.lineTo(100, 100); g.lineTo(100, 0); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 4; g.translate(3.5, 2.5); g.stroke(p); g.restore();
    }
    g.fillStyle = '#13262d';
    if (t === 'N') { g.beginPath(); g.arc(46, 29, 4, 0, 7); g.fill(); }
    if (t === 'B') { g.save(); g.translate(56, 34); g.rotate(.6); g.fillRect(-2.5, -11, 5, 18); g.restore(); }
    g.fillRect(30, 73, 40, 4);
    this.cache.set(key, c);
    return c;
  },
  flag(g, x, y, s) { // s = altezza
    g.save(); g.translate(x, y); g.scale(s / 64, s / 64);
    const p = new Path2D(this.FLAG);
    g.lineJoin = 'round'; g.strokeStyle = '#13262d'; g.lineWidth = 7; g.stroke(p);
    g.fillStyle = '#ffc93c'; g.fill(p);
    g.fillStyle = '#d99a12'; g.fillRect(12, 2, 8, 58); g.restore();
  },
  icon(g, type, x, y, s, color) {
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.fillStyle = color; g.fill(new Path2D(this.ICON[type])); g.restore();
  },
  tile(g, type, x, y, s) {
    const m = s * .07;
    g.fillStyle = '#17323a'; g.beginPath(); g.roundRect(x + m, y + m, s - 2 * m, s - 2 * m, s * .2); g.fill();
    this.icon(g, type, x + s * .16, y + s * .16, s * .68, '#ffc93c');
  }
};
