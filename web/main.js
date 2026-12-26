// Partita, schermate e collegamento fra motore, campo e rete.
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const VERSION = 1; // formato dei salvataggi: si cambia solo se quelli vecchi non si leggono più
const BOTS = ['Ada', 'Bruno', 'Cleo', 'Dario', 'Elsa', 'Fosco', 'Greta', 'Ivo', 'Lia', 'Milo'];
const SPEED = [['Lenta', 900, 380], ['Normale', 420, 260], ['Veloce', 90, 120]];

const Main = {
  mode: 'demo', s: null, me: -1, level: 1, gen: 0, history: [], room: null, queue: [], playing: false,
  deadline: 0, view: null, sent: false, speed: +(Net.store.get('speed') ?? 1),
  cfg: { n: 4, level: 1, target: 3, seats: [] },

  busy() {
    return !!Board.anim || this.queue.length > 0 || Board.sel >= 0 || /^INPUT$/.test(document.activeElement?.tagName || '');
  },
  human(i) { return this.mode === 'local' && !this.s.players[i].bot; },
  mine() { return this.s && this.s.winner === null && (this.mode === 'online' ? this.me === this.s.turn : this.human(this.s.turn)); },
  rot() {
    if (this.mode === 'online') return this.me >= 0 ? this.s.players[this.me].side : 0;
    const h = this.s.players.filter(p => !p.bot);
    return this.mode === 'local' && h.length === 1 ? h[0].side : 0;
  },

  /* ---------- partita su questo dispositivo ---------- */
  startLocal(s, level, mode = 'local') {
    this.gen++; if (mode === 'local') { Net.close(); this.room = null; } this.queue = []; this.playing = false;
    Object.assign(this, { mode, s, level, me: -1, history: [] });
    Board.last = null; Board.anim = null; Board.fx = []; Board.clear(); $('log').innerHTML = '';
    Board.set(s, this.rot()); this.refresh(); this.save(); this.next();
  },
  demo() {
    this.startLocal(Engine.newGame({ target: 3, players: BOTS.slice(0, 4).map(name => ({ name, bot: true })) }), 2, 'demo');
    this.show('home');
  },
  save() {
    if (this.mode !== 'local') return;
    Net.store.set('local', this.s.winner === null ? JSON.stringify({ v: VERSION, s: this.s, level: this.level }) : null);
  },
  saved() {
    try { const d = JSON.parse(Net.store.get('local')); return d && d.v === VERSION && d.s.board && d.s.players ? d : null; } catch { return null; }
  },
  next() {
    if (this.mode !== 'local' || this.s.winner !== null) return;
    if (this.view) return; // in pausa
    if (this.mine()) return;
    const gen = ++this.gen;
    setTimeout(() => {
      if (gen !== this.gen || this.view) return;
      const m = Engine.bot(this.s, this.level);
      if (m) this.move(...m);
    }, SPEED[this.speed][1]);
  },
  move(from, to) { // solo in locale
    if (this.mine()) { this.history.push(JSON.stringify(this.s)); if (this.history.length > 40) this.history.shift(); }
    const p = { ...this.s.board[from], fl: [...this.s.board[from].fl] }, hit = this.s.board[to] && { ...this.s.board[to], fl: [] };
    const ev = Engine.apply(this.s, from, to);
    this.save(); this.present(from, to, p, hit, ev);
    const gen = this.gen;
    setTimeout(() => {
      if (gen !== this.gen) return;
      if (this.s.winner !== null) this.finish(); else this.next();
    }, SPEED[this.speed][2] + 40);
  },
  undo() {
    if (!this.history.length || this.mode !== 'local') return;
    this.gen++; this.s = JSON.parse(this.history.pop());
    Board.anim = null; Board.last = null; Board.clear(); Board.set(this.s, this.rot()); this.refresh(); this.save();
  },

  present(from, to, p, hit, ev) {
    const blocked = ev.some(e => e.k === 'block');
    Board.clear(); Board.set(this.s, this.rot());
    Board.play(from, to, p, hit, blocked, SPEED[this.speed][2]);
    ev.forEach(e => this.tell(e));
    if (this.mode !== 'demo') { const o = ev[0] ? ev[0].by : p.o; Sound.events(ev, p.t, this.mode === 'online' ? o === this.me : !this.s.players[o].bot); this.alert(); }
    this.refresh();
  },
  // suono quando tocca a te, o quando il tuo re è in pericolo
  alert() {
    if (!this.mine()) return;
    const s = this.s, kq = s.board.findIndex(b => b && b.o === s.turn && b.t === 'K'), gen = this.gen, ply = s.ply;
    const bad = Engine.attacked(s, kq, s.turn, false);
    if (bad || s.players.some(p => p.bot) || this.mode === 'online') setTimeout(() => { if (gen === this.gen && ply === this.s.ply) Sound.play(bad ? 'danger' : 'turn'); }, 450);
  },
  tell(e) {
    const P = this.s.players, by = P[e.by].name, who = e.who >= 0 && e.who !== undefined ? P[e.who].name : 'nessuno', N = Art.NAME;
    const own = e.who === undefined ? '' : e.who < 0 ? ' senza padrone' : ' di ' + who;
    const [pop, log] = {
      block: ['Scudo!', `Lo scudo salva ${N[e.t]}${own} da ${by}`],
      take: [null, e.who < 0 ? null : `${by} mangia ${N[e.t]}${own}`],
      steal: ['Rubata!', `${by} strappa la bandiera a ${who}`],
      out: [who + ' è fuori', `${by} cattura il re di ${who}: +1 bandiera`],
      flag: ['Bandiera!', `${by} ha preso la bandiera`],
      tile: [e.tile && (e.tile === 'up' ? N[e.t][0].toUpperCase() + N[e.t].slice(1) + '!' : Art.TILE[e.tile][0] + '!'),
        e.tile && (e.tile === 'up' ? `${by} promuove: ora è ${N[e.t]}` : `${by} prende ${Art.TILE[e.tile][0].toLowerCase()}`)],
      promo: ['Regina!', `Un pedone di ${by} diventa regina`],
      score: ['+' + e.n, `${by} porta a casa ${e.n > 1 ? e.n + ' bandiere' : 'la bandiera'}!`]
    }[e.k];
    if (pop) Board.pop(e.at, pop);
    if (!log) return;
    const li = document.createElement('li'); li.textContent = log; $('log').prepend(li);
    while ($('log').children.length > 60) $('log').lastChild.remove();
    this.news = log;
  },

  /* ---------- tocchi sul campo ---------- */
  pick(q) {
    if (this.view || !this.s || this.mode === 'demo') return;
    const p = this.s.board[q], s = this.s;
    if (this.mine() && !this.sent && !Board.anim) {
      if (Board.targets.includes(q) && Board.sel >= 0) {
        const from = Board.sel;
        if (this.mode === 'online') {
          Net.send({ k: 'move', from, to: q, ply: s.ply }); this.sent = true;
          setTimeout(() => { this.sent = false; }, 2500); Board.clear();
        } else this.move(from, q);
        return;
      }
      if (p && p.o === s.turn) {
        if (Board.sel === q) { Board.clear(); this.refresh(); return; }
        Sound.play('select'); Board.clear(); Board.sel = q; Board.targets = Engine.moves(s, q);
        // prova ogni mossa per dire dove si finisce sotto tiro
        for (const t of Board.targets) {
          const old = s.board[t]; if (old && old.sh) continue;
          s.board[q] = null; s.board[t] = p;
          if (Engine.attacked(s, t, p.o, false)) Board.danger.add(t);
          s.board[q] = p; s.board[t] = old;
        }
        const extra = [p.sh && 'scudo', p.lp && 'salto', p.fl.length && 'porta la bandiera'].filter(Boolean).join(', ');
        this.info(`${this.cap(Art.NAME[p.t])}${extra ? ` (${extra})` : ''}. ${Board.targets.length ? 'In rosso: lì ti possono mangiare.' : 'Non può muoversi.'}`);
        return;
      }
    }
    Board.clear();
    if (p) {
      if (p.o >= 0) Board.peek = { list: Engine.moves(s, q), color: Art.COLORS[p.o] };
      this.info(p.o < 0 ? `${this.cap(Art.NAME[p.t])} senza padrone: immobile, si può mangiare.` : `${this.cap(Art.NAME[p.t])} di ${s.players[p.o].name}${p.sh ? ', con lo scudo' : ''}. Ecco dove può andare.`);
    } else if (s.tiles[q]) this.info(`${Art.TILE[s.tiles[q]][0]}: ${Art.TILE[s.tiles[q]][1]}`);
    else this.refresh();
  },
  cap: t => t[0].toUpperCase() + t.slice(1),
  info(t) { $('info').textContent = t; },

  refresh() {
    const s = this.s; if (!s) return;
    const p = s.players[s.turn], mine = this.mine(), win = s.winner !== null;
    const label = win ? `Vince ${esc(s.players[s.winner].name)}` : mine && (this.mode === 'online' || s.players.filter(a => !a.bot).length === 1) ? 'Tocca a te' : `Tocca a ${esc(p.name)}`;
    $('turn').innerHTML = `<span class="dot" style="--c:${Art.COLORS[win ? s.winner : s.turn]}"></span><b>${label}</b><i id="clock">giro ${s.round}</i>`;
    $('scores').innerHTML = s.players.map((a, i) => `<div class="pl ${i === s.turn && !win ? 'on' : ''} ${a.alive ? '' : 'off'}" title="${a.score} di ${s.target} bandiere"><span class="dot" style="--c:${a.alive ? Art.COLORS[i] : Art.DEAD}"></span><span>${esc(a.name)}</span><em>${Array.from({ length: s.target }, (_, k) => `<u class="${k < a.score ? 'got' : ''}"></u>`).join('')}</em></div>`).join('');
    const on = $('scores').querySelector('.on');
    if (on && $('scores').scrollWidth > $('scores').clientWidth) $('scores').scrollLeft = on.offsetLeft - $('scores').clientWidth / 2 + on.offsetWidth / 2;
    $('hint').hidden = $('undo').hidden = this.mode !== 'local';
    $('hint').disabled = !mine; $('undo').disabled = !this.history.length;
    let msg = this.news || '';
    if (mine) {
      const kq = s.board.findIndex(b => b && b.o === s.turn && b.t === 'K');
      if (Engine.attacked(s, kq, s.turn, false)) msg = s.board[kq].sh ? 'Il tuo re è sotto tiro: ha ancora lo scudo.' : 'Attento: il tuo re è sotto tiro!';
      else if (s.ply < s.players.length) msg = 'Tocca una tua pedina, poi la casella dove mandarla.';
    }
    this.info(msg);
  },

  finish() {
    const s = this.s, w = s.players[s.winner];
    $('end-title').textContent = this.mode === 'online' && s.winner === this.me ? 'Hai vinto!' : `Vince ${w.name}`;
    $('end-why').textContent = { flags: `${w.score} bandiere al giro ${s.round}.`, last: `Ultimo re in piedi, al giro ${s.round}.`, time: 'Più bandiere di tutti allo scadere dei giri.' }[s.ended];
    $('end-list').innerHTML = s.players.map((p, i) => ({ p, i })).sort((a, b) => (b.i === s.winner) - (a.i === s.winner) || b.p.score - a.p.score || b.p.kills - a.p.kills)
      .map(({ p, i }) => `<li><span class="dot" style="--c:${Art.COLORS[i]}"></span><span>${esc(p.name)}</span><small>${p.score} ${p.score === 1 ? 'bandiera' : 'bandiere'}, ${p.kills} ${p.kills === 1 ? 'cattura' : 'catture'}</small></li>`).join('');
    const g = $('end-art').getContext('2d'); g.clearRect(0, 0, 260, 260);
    g.drawImage(Art.sprite('K', Art.COLORS[s.winner], 220), 0, 34); Art.flag(g, 150, 6, 130);
    $('end-again').hidden = this.mode === 'online' && !this.room?.host;
    this.show('end');
    const good = this.mode === 'online' ? s.winner === this.me : !w.bot;
    setTimeout(() => Sound.play(good ? 'win' : 'lose'), 700);
  },

  /* ---------- online ---------- */
  async enter(code) {
    const name = $('nick').value.trim().slice(0, 14);
    if (!name) { $('online-err').textContent = 'Prima scrivi il tuo nome.'; $('nick').focus(); return; }
    Net.store.set('name', name); $('online-err').textContent = '';
    document.activeElement?.blur();
    try {
      if (!code) { $('create').disabled = true; code = await Net.create(); }
      Net.open(code, name);
    } catch { $('online-err').textContent = 'Non riesco a creare la stanza. Controlla la connessione e riprova.'; }
    $('create').disabled = false;
  },
  leave() {
    const ws = Net.ws; Net.send({ k: 'leave' });
    Net.ws = null; Net.code = null; clearTimeout(Net.timer); // il server chiude lui, dopo aver letto il messaggio
    setTimeout(() => ws && ws.close(), 1500);
    Net.store.set('room', null); this.room = null; $('net').hidden = true;
    this.demo();
  },
  message(m) {
    if (m.k === 'gone') {
      Net.close(); Net.store.set('room', null); this.room = null; $('net').hidden = true;
      this.demo(); this.show('online');
      $('online-err').textContent = m.why === 'full' ? 'La stanza è piena.' : 'Questa stanza non esiste o è scaduta.';
    } else if (m.k === 'room') {
      this.room = m; Net.store.set('room', m.code);
      if (m.phase === 'lobby') {
        if (this.mode === 'online') this.demo();
        this.lobby(); this.show('lobby');
      }
    } else if (m.k === 'game') {
      const first = this.mode !== 'online' || !m.move;
      this.me = m.you;
      if (first) {
        this.gen++; this.mode = 'online'; this.queue = []; this.playing = false; this.sent = false; this.history = [];
        this.s = m.game; this.news = ''; $('log').innerHTML = '';
        Board.last = null; Board.anim = null; Board.clear(); Board.set(this.s, this.rot());
        this.deadline = m.left ? Date.now() + m.left : 0;
        this.show(null); this.refresh();
        if (this.s.winner !== null) this.finish(); else if (this.s.ply < 2) Sound.play('start');
      } else { this.queue.push(m); this.pump(); }
    }
  },
  pump() {
    if (this.playing) return;
    const m = this.queue.shift(); if (!m) return;
    this.playing = true;
    const [from, to] = m.move, b = this.s.board, p = b[from] && { ...b[from], fl: [...b[from].fl] }, hit = b[to] && { ...b[to], fl: [] };
    this.s = m.game; this.sent = false; this.deadline = m.left ? Date.now() + m.left : 0;
    if (p) this.present(from, to, p, hit, m.ev); else { Board.set(this.s, this.rot()); this.refresh(); }
    const gen = this.gen;
    setTimeout(() => {
      if (gen !== this.gen) return;
      this.playing = false;
      if (this.s.winner !== null && !this.queue.length) this.finish(); else this.pump();
    }, this.queue.length > 4 ? 0 : 300);
  },
  lobby() {
    const r = this.room; $('lobby-code').textContent = r.code;
    const bots = r.n - r.seats.length;
    $('lobby-list').innerHTML = r.seats.map((p, i) => `<li><span class="dot" style="--c:${p.on ? '#5fd08c' : '#5c757c'}"></span><span>${esc(p.name)}${i === r.you ? ' (tu)' : ''}</span><small>${p.host ? 'ha creato la stanza' : p.on ? 'pronto' : 'assente'}</small></li>`).join('')
      + (bots ? `<li><span class="dot" style="--c:#5c757c"></span><span>${bots === 1 ? '1 bot' : bots + ' bot'}</span><small>${10 - r.seats.length ? 'lasciano il posto a chi entra' : ''}</small></li>` : '');
    $('lobby-set').hidden = $('lobby-start').hidden = !r.host; $('lobby-wait').hidden = r.host;
    if (r.host) this.settings($('lobby-set'), r, ['n', 'target', 'level', 'timer'], Math.max(2, r.seats.length), patch => Net.send({ k: 'set', ...patch }));
  },
  link() { return `${location.origin}/?r=${this.room.code}`; },

  /* ---------- schermate ---------- */
  settings(box, v, keys, min, change) {
    const seg = (k, label, opts) => `<div><b>${label}</b><span class="seg">${opts.map(([val, t]) => `<button data-k="${k}" data-v="${val}" aria-pressed="${v[k] === val}">${t}</button>`).join('')}</span></div>`;
    const part = {
      n: `<div><b>Giocatori</b><span class="step"><button class="icon" data-n="-1" aria-label="Uno in meno" ${v.n <= min ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><output>${v.n}</output><button class="icon" data-n="1" aria-label="Uno in più" ${v.n >= 10 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></span></div>`,
      target: seg('target', 'Bandiere', [[1, '1'], [2, '2'], [3, '3'], [5, '5']]),
      level: seg('level', 'Bot', [[0, 'Facili'], [1, 'Medi'], [2, 'Forti']]),
      timer: seg('timer', 'Tempo', [[30, '30 s'], [60, '1 min'], [120, '2 min']])
    };
    box.className = 'set'; box.innerHTML = keys.map(k => part[k]).join('');
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      change(b.dataset.n ? { n: v.n + +b.dataset.n } : { [b.dataset.k]: +b.dataset.v });
    };
  },
  setup() {
    const c = this.cfg;
    while (c.seats.length < 10) c.seats.push({ name: c.seats.length ? BOTS[c.seats.length] : (Net.store.get('name') || 'Tu'), bot: c.seats.length > 0 });
    this.settings($('local-set'), c, ['n', 'target', 'level'], 2, patch => { Object.assign(c, patch); this.setup(); });
    $('local-list').innerHTML = c.seats.slice(0, c.n).map((p, i) => `<li><span class="dot" style="--c:${Art.COLORS[i]}"></span><input id="seat${i}" aria-label="Nome del giocatore ${i + 1}" maxlength="14" value="${esc(p.name)}"><button data-i="${i}">${p.bot ? 'Bot' : 'Persona'}</button></li>`).join('');
  },
  show(v) {
    this.view = v; $('veil').hidden = !v;
    Scene.on = !!v && this.mode === 'demo'; $('veil').classList.toggle('menu', Scene.on);
    document.querySelectorAll('.sheet').forEach(e => { e.hidden = e.id !== 'v-' + v; });
    $('veil').scrollTop = 0;
    if (v === 'home') {
      const d = this.saved(); $('resume').hidden = !d;
      if (d) $('resume-info').textContent = `${d.s.players.length} giocatori, giro ${d.s.round}`;
    }
    if (v === 'pause') $('p-speed').textContent = 'Velocità: ' + SPEED[this.speed][0].toLowerCase();
  },
  resume() { this.show(null); this.next(); },
  init() {
    document.querySelectorAll('[data-art]').forEach(c => { c.width = c.height = 162; c.getContext('2d').drawImage(Art.sprite(c.dataset.art, Art.COLORS[c.dataset.c], 162), 0, 0); });
    Scene.init();
    Board.onPick = q => this.pick(q); Board.init();
    Net.onmsg = m => this.message(m); Net.onlost = b => { $('net').hidden = !b; };
    $('nick').value = Net.store.get('name') || '';
    const icon = () => { $('sound').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6l-5 4Z"/><path d="${Sound.muted ? 'M17 9l5 6M22 9l-5 6' : 'M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11'}"/></svg>`; $('sound').setAttribute('aria-pressed', !Sound.muted); };
    icon();
    $('sound').onclick = () => { Sound.muted = !Sound.muted; Net.store.set('muted', Sound.muted ? '1' : '0'); icon(); };
    $('menu').onclick = () => this.show('pause');
    $('hint').onclick = () => { if (this.mine()) { Board.clear(); Board.hint = Engine.bot(this.s, 2); this.info('Io farei questa.'); } };
    $('undo').onclick = () => this.undo();
    $('go-online').onclick = () => this.show('online');
    $('go-local').onclick = () => { this.setup(); this.show('local'); };
    $('go-rules').onclick = () => { this.from = 'home'; this.show('rules'); };
    $('p-rules').onclick = () => { this.from = 'pause'; this.show('rules'); };
    document.querySelectorAll('.back').forEach(b => { b.onclick = () => { const f = this.view === 'rules' ? this.from : 'home'; this.show(f); }; });
    $('resume').onclick = () => { const d = this.saved(); this.show(null); this.startLocal(d.s, d.level); };
    $('local-list').oninput = e => { this.cfg.seats[+e.target.id.slice(4)].name = e.target.value; };
    $('local-list').onclick = e => { const i = e.target.dataset.i; if (i) { const p = this.cfg.seats[i]; p.bot = !p.bot; this.setup(); } };
    $('local-start').onclick = () => {
      Sound.play('start');
      const c = this.cfg; this.show(null);
      this.startLocal(Engine.newGame({ target: c.target, players: c.seats.slice(0, c.n).map((p, i) => ({ name: p.name.trim() || 'Giocatore ' + (i + 1), bot: p.bot })) }), c.level);
    };
    $('create').onclick = () => this.enter();
    $('join').onclick = () => {
      const c = $('code').value.trim().toUpperCase();
      if (/^[A-Z2-9]{5}$/.test(c)) this.enter(c); else $('online-err').textContent = 'Il codice ha 5 caratteri.';
    };
    $('code').onkeydown = e => { if (e.key === 'Enter') $('join').click(); };
    $('share').onclick = async () => {
      try { await navigator.share({ title: 'Flagmate', text: `Gioca con me a Flagmate, stanza ${this.room.code}`, url: this.link() }); }
      catch (e) { if (e.name !== 'AbortError') $('copy').click(); }
    };
    $('copy').onclick = async () => {
      try { await navigator.clipboard.writeText(this.link()); $('copy').textContent = 'Copiato'; } catch { $('copy').textContent = this.room.code; }
      setTimeout(() => { $('copy').textContent = 'Copia'; }, 1800);
    };
    $('lobby-start').onclick = () => Net.send({ k: 'start' });
    $('lobby-leave').onclick = () => this.leave();
    $('p-resume').onclick = () => this.resume();
    $('p-speed').onclick = () => { this.speed = (this.speed + 1) % 3; Net.store.set('speed', this.speed); this.show('pause'); };
    $('p-quit').onclick = () => { if (this.mode === 'online') this.leave(); else this.demo(); };
    $('end-home').onclick = () => { if (this.mode === 'online') this.leave(); else this.demo(); };
    $('end-look').onclick = () => this.show(null);
    $('end-again').onclick = () => {
      if (this.mode === 'online') { Net.send({ k: 'lobby' }); return; }
      const s = this.s; this.show(null);
      this.startLocal(Engine.newGame({ target: s.target, players: s.players.map(p => ({ name: p.name, bot: p.bot })) }), this.level);
    };
    addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (this.view === 'pause') this.resume(); else if (!this.view) { if (Board.sel >= 0) { Board.clear(); this.refresh(); } else this.show('pause'); }
    });
    $('tiles-list').innerHTML = Object.values(Art.TILE).map(([a, b]) => `<li><canvas width="132" height="132"></canvas><span><b>${a}</b>: ${b}</span></li>`).join('');
    Object.keys(Art.TILE).forEach((k, i) => Art.tile($('tiles-list').children[i].firstChild.getContext('2d'), k, 0, 0, 132));
    setInterval(() => {
      if (this.mode !== 'online' || !this.deadline || !$('clock') || this.s.winner !== null) return;
      const p = this.s.players[this.s.turn]; if (p.bot) return;
      const left = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
      if (this.mine() && left <= 10 && left > 0 && left !== this.ticked) Sound.play('tick');
      this.ticked = left; $('clock').textContent = left + ' s';
    }, 250);

    this.demo();
    const code = (new URLSearchParams(location.search).get('r') || '').toUpperCase(), name = $('nick').value;
    if (code) history.replaceState(null, '', '/');
    const go = code || Net.store.get('room');
    let back = null; try { back = sessionStorage.getItem('flagmate.back'); sessionStorage.removeItem('flagmate.back'); } catch {}
    if (back && !code && this.saved()) { $('resume').click(); return; }
    if (!go) return;
    this.show('online'); $('code').value = go;
    if (name) this.enter(go);
  }
};

Main.init();
