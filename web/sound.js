// Effetti sonori fatti al momento dal browser: nessun file da scaricare.
const Sound = {
  ctx: null, out: null, noise: null,
  muted: Net.store.get('muted') === '1',
  // iOS lascia suonare solo dopo un tocco, e di nuovo dopo ogni ritorno nell'app
  wake() {
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const c = this.ctx.createDynamicsCompressor(); this.out = this.ctx.createGain();
        this.out.gain.value = .8; this.out.connect(c).connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume();
    } catch {}
  },
  // nota: frequenza (con eventuale scivolata), quando, quanto dura, volume, forma
  tone(f, at, len, vol, type = 'triangle', to = f) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + .02);
  },
  // soffio di rumore filtrato: legno, urti, vento
  hiss(freq, at, len, vol, type = 'bandpass', to = freq) {
    const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    n.buffer = this.noise; f.type = type; f.Q.value = 1.4;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    n.connect(f).connect(g).connect(this.out); n.start(t, Math.random() * .5, len + .02);
  },
  FX: {
    click(s) { s.tone(620, 0, .05, .07, 'sine'); },
    select(s) { s.tone(440, 0, .07, .12, 'sine', 660); },
    move(s, v) { s.hiss(900, 0, .05, .5 * v); s.tone(190, 0, .09, .3 * v, 'sine', 120); },
    hop(s, v) { s.tone(260, 0, .12, .16 * v, 'sine', 520); s.hiss(900, .13, .05, .5 * v); s.tone(180, .13, .09, .3 * v, 'sine', 110); },
    take(s, v) { s.hiss(1800, 0, .09, .7 * v, 'bandpass', 500); s.tone(150, 0, .2, .5 * v, 'sine', 55); s.hiss(700, .07, .06, .35 * v); },
    block(s, v) { [1320, 1975, 2810].forEach((f, i) => s.tone(f, 0, .4 - i * .08, .1 * v, 'sine')); s.hiss(4000, 0, .05, .4 * v, 'highpass'); },
    flag(s, v) { [523, 659, 784].forEach((f, i) => s.tone(f, i * .07, .22, .16 * v)); s.hiss(600, 0, .3, .12 * v, 'bandpass', 2400); },
    steal(s, v) { [784, 622, 932].forEach((f, i) => s.tone(f, i * .08, .2, .15 * v, 'square')); },
    tile(s, v) { [587, 740, 880, 1175].forEach((f, i) => s.tone(f, i * .055, .2, .13 * v, 'sine')); },
    turbo(s, v) { s.hiss(400, 0, .35, .35 * v, 'bandpass', 5000); s.tone(220, 0, .3, .12 * v, 'sawtooth', 880); },
    promo(s, v) { [392, 523, 659, 1047].forEach((f, i) => s.tone(f, i * .08, .35, .15 * v)); },
    score(s, v) { [523, 523, 659, 784, 1047].forEach((f, i) => s.tone(f, [0, .11, .22, .33, .46][i], i === 4 ? .6 : .16, .2 * v)); s.tone(523, .46, .6, .12 * v); },
    out(s, v) { [330, 262, 208, 131].forEach((f, i) => s.tone(f, i * .13, .32, .2 * v, 'sawtooth', f * .94)); s.hiss(200, .4, .5, .5 * v, 'lowpass', 60); },
    turn(s) { s.tone(784, 0, .14, .13, 'sine'); s.tone(1047, .11, .26, .13, 'sine'); },
    danger(s) { s.tone(233, 0, .16, .16, 'square'); s.tone(233, .22, .16, .16, 'square'); },
    tick(s) { s.tone(980, 0, .04, .1, 'square'); },
    win(s) { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { s.tone(f, i * .13, .32, .2); s.tone(f / 2, i * .13, .32, .1, 'sine'); }); },
    lose(s) { [440, 392, 349, 262].forEach((f, i) => s.tone(f, i * .2, .4, .15, 'sine')); },
    start(s) { [262, 392, 523].forEach((f, i) => s.tone(f, i * .1, .3, .16)); }
  },
  play(name, v = 1) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || document.hidden) return;
    try { this.FX[name](this, v); } catch {}
  },
  // il suono più importante di una mossa; quelle degli altri si sentono più piano
  events(ev, piece, mine) {
    const has = k => ev.find(e => e.k === k), v = mine ? 1 : .55, tile = has('tile');
    if (has('block')) return this.play('block', v);
    this.play(has('take') ? 'take' : piece === 'N' ? 'hop' : 'move', v);
    const big = has('score') ? 'score' : has('out') ? 'out' : has('steal') ? 'steal' : has('flag') ? 'flag' : has('promo') ? 'promo' : tile ? (tile.tile === 'turbo' ? 'turbo' : 'tile') : null;
    if (big) this.play(big, big === 'score' || big === 'out' ? Math.max(v, .8) : v);
  }
};
for (const t of ['pointerup', 'keydown']) addEventListener(t, () => Sound.wake(), true);
document.addEventListener('click', e => { if (e.target.closest('button')) Sound.play('click'); });
