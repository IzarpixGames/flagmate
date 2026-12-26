// Stanze online. Il server ha l'unico stato vero: qui si mandano intenzioni e si ridisegna.
const Net = {
  ws: null, code: null, wait: 1000, timer: 0, hiddenAt: 0, last: 0,
  onmsg() {}, onlost() {},
  store: {
    get(k) { try { return localStorage.getItem('flagmate.' + k); } catch { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem('flagmate.' + k) : localStorage.setItem('flagmate.' + k, v); } catch {} }
  },
  token() {
    let t = this.store.get('token') || this.tok;
    if (!t) { t = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); this.store.set('token', t); }
    return this.tok = t;
  },
  async create() {
    const r = await fetch('/api/room', { method: 'POST' });
    if (!r.ok) throw new Error('room');
    return (await r.json()).code;
  },
  open(code, name) {
    this.close();
    this.code = code; this.name = name;
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`);
    ws.onopen = () => { this.wait = 1000; this.last = Date.now(); this.send({ k: 'hello', token: this.token(), name }); };
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      this.last = Date.now(); this.onlost(false);
      if (e.data !== 'pong') this.onmsg(JSON.parse(e.data));
    };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.onlost(true); clearTimeout(this.timer);
      this.timer = setTimeout(() => this.again(), this.wait);
      this.wait = Math.min(this.wait * 2, 10000);
    };
  },
  again() { if (this.code) this.open(this.code, this.name); },
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); },
  close() { clearTimeout(this.timer); const w = this.ws; this.ws = null; this.code = null; if (w) w.close(); }
};
setInterval(() => {
  if (!Net.ws || Net.ws.readyState !== 1) return;
  if (Date.now() - Net.last > 45000) Net.again(); else Net.send('ping');
}, 20000);
// iOS taglia le connessioni in sottofondo senza dirlo: al rientro si rifà tutto.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Net.hiddenAt = Date.now();
  else if (Net.code && (Date.now() - Net.hiddenAt > 10000 || !Net.ws || Net.ws.readyState !== 1)) Net.again();
});
addEventListener('online', () => Net.again());
