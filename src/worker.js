// Flagmate su Cloudflare: i file del gioco, la versione in uso e una stanza (Durable Object) per partita.
import { DurableObject } from 'cloudflare:workers';
import Engine from '../web/engine.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOTS = ['Ada', 'Bruno', 'Cleo', 'Dario', 'Elsa', 'Fosco', 'Greta', 'Ivo', 'Lia', 'Milo'];
const DAY = 24 * 3600 * 1000;
const BOT_PAUSE = 750;      // quanto pensa un bot
const AWAY = 15000;         // chi è scollegato ha questo tempo, poi muove il bot per lui
const nocache = { 'Cache-Control': 'no-store' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), version = env.VERSION?.id || 'dev';
    if (url.pathname === '/api/version') return Response.json({ version }, { headers: nocache });
    if (url.pathname === '/api/room' && req.method === 'POST') {
      for (let i = 0; i < 5; i++) {
        const code = [...crypto.getRandomValues(new Uint8Array(5))].map(b => ALPHA[b % 32]).join('');
        if (await env.ROOM.getByName(code).create(code)) return Response.json({ code }, { headers: nocache });
      }
      return new Response('Riprova', { status: 503 });
    }
    const ws = url.pathname.match(/^\/ws\/([A-Z2-9]{5})$/);
    if (ws) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Serve un WebSocket', { status: 426 });
      if (req.headers.get('Origin') !== url.origin) return new Response('Origine non valida', { status: 403 });
      return env.ROOM.getByName(ws[1]).fetch(req);
    }
    const res = await env.ASSETS.fetch(req);
    if (!(res.headers.get('Content-Type') || '').includes('text/html')) return res;
    // La pagina porta scritta la sua versione, e la porta anche l'indirizzo di ogni suo file.
    const headers = new Headers(res.headers);
    headers.set('Cache-Control', 'no-store'); headers.delete('ETag'); headers.delete('Content-Length');
    return new Response((await res.text()).replaceAll('__V__', version), { status: res.status, headers });
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('room')) || null; });
  }
  async create(code) {
    if (this.r) return false;
    this.r = { code, phase: 'lobby', n: 4, target: 3, level: 1, timer: 60, humans: [], game: null, seat: {}, since: 0, due: Date.now() + DAY };
    await this.save(); await this.ctx.storage.setAlarm(this.r.due);
    return true;
  }
  save() { return this.ctx.storage.put('room', this.r); }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.r) this.reject(server, 'missing');
    else if (this.ctx.getWebSockets().length > 30) this.reject(server, 'full');
    return new Response(null, { status: 101, webSocket: client });
  }
  reject(ws, why) { ws.send(JSON.stringify({ k: 'gone', why })); ws.close(4004, why); }
  tok(ws) { return ws.deserializeAttachment()?.token; }
  sockets(except) { return this.ctx.getWebSockets().filter(w => w !== except && w.readyState === 1 && this.tok(w)); }
  online(except) { return new Set(this.sockets(except).map(w => this.tok(w))); }
  host(on) { return (this.r.humans.find(h => on.has(h.token)) || this.r.humans[0])?.token; }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 500 || !this.r) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const r = this.r;
    if (m.k === 'hello') {
      if (!/^[0-9a-f]{32}$/.test(m.token)) return;
      const name = String(m.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 14) || 'Ospite';
      const known = r.humans.find(h => h.token === m.token);
      if (known) { if (r.phase === 'lobby') known.name = name; }
      else if (r.phase === 'lobby') {
        if (r.humans.length >= 10) return this.reject(ws, 'full');
        r.humans.push({ token: m.token, name }); r.n = Math.max(r.n, r.humans.length);
      }
      ws.serializeAttachment({ token: m.token });
      this.rooms();
      if (r.phase === 'play') this.sendGame(ws);
      return this.schedule();
    }
    const token = this.tok(ws); if (!token) return;
    const isHost = token === this.host(this.online());
    if (m.k === 'set' && isHost && r.phase === 'lobby') {
      const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
      if (int(m.n, Math.max(2, r.humans.length), 10)) r.n = m.n;
      if ([1, 2, 3, 5].includes(m.target)) r.target = m.target;
      if ([0, 1, 2].includes(m.level)) r.level = m.level;
      if ([30, 60, 120].includes(m.timer)) r.timer = m.timer;
      this.rooms(); return this.save();
    }
    if (m.k === 'start' && isHost && r.phase === 'lobby') {
      const list = r.humans.map(h => ({ h }));
      while (list.length < r.n) list.push({});
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      r.seat = {}; let b = 0;
      const taken = new Set(r.humans.map(h => h.name)), names = BOTS.filter(x => !taken.has(x));
      const players = list.map(({ h }, i) => { if (h) r.seat[h.token] = i; return h ? { name: h.name, bot: false } : { name: names[b++] || 'Bot ' + b, bot: true }; });
      r.game = Engine.newGame({ players, target: r.target });
      r.phase = 'play'; r.since = Date.now();
      await this.schedule();
      this.rooms(); this.sockets().forEach(w => this.sendGame(w));
      return;
    }
    if (m.k === 'move' && r.phase === 'play') {
      const g = r.game, me = r.seat[token];
      if (g.winner !== null || me === undefined || g.turn !== me || m.ply !== g.ply) return;
      if (!Number.isInteger(m.from) || !Number.isInteger(m.to) || g.board[m.from]?.o !== me || !Engine.moves(g, m.from).includes(m.to)) return;
      return this.move(m.from, m.to);
    }
    if (m.k === 'lobby' && isHost && r.phase === 'play' && r.game.winner !== null) {
      r.phase = 'lobby'; r.game = null; r.seat = {};
      const on = this.online(); r.humans = r.humans.filter(h => on.has(h.token));
      this.rooms(); return this.schedule();
    }
    if (m.k === 'leave') {
      r.humans = r.humans.filter(h => h.token !== token);
      if (r.game && r.seat[token] !== undefined) { r.game.players[r.seat[token]].bot = true; delete r.seat[token]; }
      ws.serializeAttachment(null); ws.close(1000);
      this.rooms(); return this.schedule();
    }
  }
  async webSocketClose(ws) { if (this.r) { this.rooms(ws); await this.schedule(ws); } }
  async webSocketError(ws) { return this.webSocketClose(ws); }

  // ognuno riceve la stanza vista da lui: i codici segreti degli altri non escono mai
  rooms(except) {
    const r = this.r, on = this.online(except), host = this.host(on);
    this.sockets(except).forEach(w => {
      const t = this.tok(w);
      w.send(JSON.stringify({
        k: 'room', code: r.code, phase: r.phase, n: r.n, target: r.target, level: r.level, timer: r.timer,
        you: r.humans.findIndex(h => h.token === t), host: t === host,
        seats: r.humans.map(h => ({ name: h.name, on: on.has(h.token), host: h.token === host }))
      }));
    });
  }
  sendGame(ws, extra = {}) {
    const r = this.r, human = !r.game.players[r.game.turn].bot;
    ws.send(JSON.stringify({ k: 'game', game: r.game, you: r.seat[this.tok(ws)] ?? -1, left: human ? Math.max(0, r.due - Date.now()) : 0, ...extra }));
  }
  async move(from, to) {
    const ev = Engine.apply(this.r.game, from, to);
    this.r.since = Date.now();
    await this.schedule();
    this.sockets().forEach(w => this.sendGame(w, { move: [from, to], ev }));
  }

  // la prossima cosa da fare: mossa di un bot, tempo scaduto, o stanza da buttare
  async schedule(except) {
    const r = this.r, g = r.game, on = this.online(except), now = Date.now();
    if (r.phase !== 'play' || g.winner !== null || !on.size) { r.due = now + DAY; r.idle = true; }
    else {
      if (r.idle) r.since = now; // si riprende da una pausa: il tempo riparte
      r.idle = false;
      const token = Object.keys(r.seat).find(t => r.seat[t] === g.turn);
      r.due = !token ? r.since + BOT_PAUSE : on.has(token) ? r.since + r.timer * 1000 : Math.min(r.since + r.timer * 1000, Math.max(now, r.since) + AWAY);
    }
    await this.save(); await this.ctx.storage.setAlarm(Math.max(r.due, now + 1));
  }
  async alarm() {
    const r = this.r; if (!r) return;
    if (r.due > Date.now() + 20) return this.ctx.storage.setAlarm(r.due);
    if (r.idle || r.phase === 'lobby') {
      if (this.sockets().length) return this.schedule();
      this.r = null; return this.ctx.storage.deleteAll();
    }
    const m = Engine.bot(r.game, r.game.players[r.game.turn].bot ? r.level : 1);
    if (m) await this.move(...m);
  }
}
