// Rubabandiera: regole, mosse e bot. Nessun accesso alla pagina: gira anche in Node.
(function (root) {
  'use strict';
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ALL = ORTH.concat(DIAG);
  const LEAP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const RANGE = 7;        // come su una scacchiera classica
  const CARRY_RANGE = 3;  // chi porta la bandiera è più lento
  const MAX_ROUNDS = 100;
  const TILE_TYPES = ['up', 'shield', 'leap', 'turbo'];
  const VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 20 };
  const NEXT = { P: 'N', N: 'B', B: 'R', R: 'Q' };
  const SIZE = { 2: 13, 3: 17, 4: 17, 5: 21, 6: 21, 7: 23, 8: 23, 9: 27, 10: 27 };
  // quanti giocatori per lato: basso, sinistra, alto, destra (senso orario)
  const SIDES = {
    2: [1, 0, 1, 0], 3: [1, 1, 1, 0], 4: [1, 1, 1, 1], 5: [2, 1, 1, 1], 6: [2, 1, 2, 1],
    7: [2, 2, 2, 1], 8: [2, 2, 2, 2], 9: [3, 2, 2, 2], 10: [3, 2, 3, 2]
  };
  const rnd = n => Math.floor(Math.random() * n);

  function newGame(opts) {
    const n = opts.players.length, N = SIZE[n];
    const s = {
      N, target: opts.target || 3, turn: rnd(n), round: 1, ply: 0, winner: null, ended: '',
      players: [], board: Array(N * N).fill(null), rocks: Array(N * N).fill(0),
      tiles: {}, respawn: [], flags: []
    };
    let id = 0, pi = 0;
    SIDES[n].forEach((count, side) => {
      for (let k = 0; k < count; k++) {
        let c = Math.round(N * (k + 0.5) / count - 0.5);
        if (side === 1 || side === 2) c = N - 1 - c;
        // (a = posizione lungo il lato, d = distanza dal bordo) -> casella
        const at = (a, d) => side === 0 ? (N - 1 - d) * N + a : side === 2 ? d * N + a
          : side === 1 ? a * N + d : a * N + N - 1 - d;
        const fwd = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
        const home = [];
        for (let d = 0; d < 3; d++) for (let a = -2; a <= 2; a++) home.push(at(c + a, d));
        'RBKQN'.split('').forEach((t, i) => {
          s.board[at(c - 2 + i, 0)] = { id: id++, t, o: pi, sh: t === 'K' ? 1 : 0, lp: 0, fl: [], mv: 0 };
          s.board[at(c - 2 + i, 1)] = { id: id++, t: 'P', o: pi, sh: 0, lp: 0, fl: [], mv: 0 };
        });
        s.players.push({ ...opts.players[pi], alive: true, score: 0, kills: 0, home, fwd, side });
        pi++;
      }
    });
    const m = (N - 1) / 2, spots = n >= 7 ? [[m, m], [m - 4, m + 4], [m + 4, m - 4]] : [[m, m]];
    s.flags = spots.map(([x, y]) => ({ home: y * N + x, at: y * N + x }));
    placeRocks(s);
    placeTiles(s, Math.round(N * N / 45));
    return s;
  }

  // rotazione di 90°: rende il campo equo per tutti i lati
  const turn90 = (N, q) => (q % N) * N + (N - 1 - Math.floor(q / N));
  function orbit(N, q) {
    const out = [q];
    for (let i = 0; i < 3; i++) out.push(turn90(N, out[i]));
    return [...new Set(out)];
  }
  const cheb = (N, a, b) => Math.max(Math.abs(a % N - b % N), Math.abs(Math.floor(a / N) - Math.floor(b / N)));

  function placeRocks(s) {
    const N = s.N, homes = new Set(s.players.flatMap(p => p.home));
    for (let tries = 0; tries < 50; tries++) {
      s.rocks.fill(0);
      let left = Math.round(N * N * 0.055), guard = 500;
      while (left > 0 && guard--) {
        const o = orbit(N, rnd(N * N));
        if (o.some(q => s.rocks[q] || homes.has(q) || s.flags.some(f => cheb(N, f.home, q) < 2))) continue;
        o.forEach(q => s.rocks[q] = 1);
        left -= o.length;
      }
      const d = distance(s, 'P', 0, 1, [s.flags[0].home]);
      if (d.every((v, q) => s.rocks[q] || v < Infinity)) return;
    }
    s.rocks.fill(0);
  }
  function tileFree(s, q) {
    return !s.rocks[q] && !s.board[q] && !s.tiles[q] && !s.flags.some(f => f.at === q || f.home === q)
      && !s.players.some(p => p.home.includes(q));
  }
  function placeTiles(s, count) {
    let guard = 500, k = rnd(4);
    while (count > 0 && guard--) {
      const o = orbit(s.N, rnd(s.N * s.N));
      if (!o.every(q => tileFree(s, q))) continue;
      const t = TILE_TYPES[k++ % 4];
      o.forEach(q => s.tiles[q] = t);
      count -= o.length;
    }
  }

  // tutte le caselle raggiungibili dalla pedina in q
  function moves(s, q) {
    const p = s.board[q], N = s.N, out = [];
    if (!p || p.o < 0) return out;
    const x = q % N, y = Math.floor(q / N);
    const ray = (dx, dy, max, mode) => { // mode: 0 tutto, 1 solo spostamento, 2 solo cattura
      for (let i = 1; i <= max; i++) {
        const a = x + dx * i, b = y + dy * i;
        if (a < 0 || b < 0 || a >= N || b >= N) return;
        const t = b * N + a, h = s.board[t];
        if (s.rocks[t]) return;
        if (h) { if (h.o !== p.o && mode !== 1 && !out.includes(t)) out.push(t); return; }
        if (mode !== 2 && !out.includes(t)) out.push(t);
      }
    };
    const r = p.fl.length ? CARRY_RANGE : RANGE;
    if (p.t === 'P') {
      const f = s.players[p.o].fwd;
      ORTH.forEach(([a, b]) => ray(a, b, !p.mv && a === f[0] && b === f[1] ? 2 : 1, 1));
      DIAG.forEach(([a, b]) => ray(a, b, 1, 2));
    }
    if (p.t === 'R' || p.t === 'Q') ORTH.forEach(([a, b]) => ray(a, b, r, 0));
    if (p.t === 'B' || p.t === 'Q') DIAG.forEach(([a, b]) => ray(a, b, r, 0));
    if (p.t === 'K' || (p.t === 'N' && p.lp)) ALL.forEach(([a, b]) => ray(a, b, 1, 0));
    if (p.t === 'N' || p.lp) LEAP.forEach(([a, b]) => ray(a, b, 1, 0));
    return out;
  }
  function allMoves(s, o) {
    const out = [];
    s.board.forEach((p, q) => { if (p && p.o === o) moves(s, q).forEach(t => out.push([q, t])); });
    return out;
  }

  // la casella q è sotto tiro? mine=true: da pedine di o (difesa), altrimenti da avversari di o
  function attacked(s, q, o, mine) {
    const N = s.N, x = q % N, y = Math.floor(q / N);
    const ok = p => p.o >= 0 && (mine ? p.o === o : p.o !== o);
    for (let k = 0; k < 8; k++) {
      const [dx, dy] = ALL[k], diag = k > 3;
      for (let i = 1; i <= RANGE; i++) {
        const a = x + dx * i, b = y + dy * i;
        if (a < 0 || b < 0 || a >= N || b >= N) break;
        const t = b * N + a, p = s.board[t];
        if (s.rocks[t]) break;
        if (!p) continue;
        if (ok(p)) {
          if (i === 1 && (p.t === 'K' || (p.t === 'N' && p.lp) || (diag && p.t === 'P'))) return true;
          if ((p.t === 'Q' || p.t === (diag ? 'B' : 'R')) && i <= (p.fl.length ? CARRY_RANGE : RANGE)) return true;
        }
        break;
      }
    }
    for (const [dx, dy] of LEAP) {
      const a = x + dx, b = y + dy;
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const p = s.board[b * N + a];
      if (p && ok(p) && (p.t === 'N' || p.lp)) return true;
    }
    return false;
  }

  function sendFlagHome(s, i) {
    const f = s.flags[i], N = s.N;
    let best = -1, bd = Infinity;
    for (let q = 0; q < N * N; q++) {
      if (s.board[q] || s.rocks[q] || s.tiles[q] || s.flags.some((g, j) => j !== i && g.at === q)) continue;
      const d = cheb(N, q, f.home) + (q === f.home ? -1 : 0);
      if (d < bd) { bd = d; best = q; }
    }
    f.at = best;
  }

  // esegue la mossa e passa il turno; restituisce gli eventi da raccontare
  function apply(s, from, to) {
    const ev = [], p = s.board[from], hit = s.board[to], me = s.players[p.o], N = s.N;
    let again = false;
    if (hit && hit.sh) {
      hit.sh = 0;
      ev.push({ k: 'block', by: p.o, who: hit.o, t: hit.t, at: to });
      p.mv = 1;
    } else {
      if (hit) {
        ev.push({ k: 'take', by: p.o, who: hit.o, t: hit.t, p: p.t, at: to });
        if (hit.fl.length) { p.fl.push(...hit.fl); hit.fl = []; ev.push({ k: 'steal', by: p.o, who: hit.o, at: to }); }
        if (hit.o >= 0) me.kills++;
      }
      s.board[from] = null; s.board[to] = p; p.mv = 1;
      if (hit && hit.t === 'K' && hit.o >= 0) {
        s.players[hit.o].alive = false; me.score++;
        ev.push({ k: 'out', by: p.o, who: hit.o, at: to });
        s.board.forEach(b => {
          if (b && b.o === hit.o) {
            b.o = -1; b.sh = 0; b.lp = 0;
            b.fl.splice(0).forEach(i => sendFlagHome(s, i));
          }
        });
      }
      s.flags.forEach((f, i) => {
        if (f.at === to) { f.at = -1; p.fl.push(i); ev.push({ k: 'flag', by: p.o, at: to }); }
      });
      const tile = s.tiles[to];
      if (tile) {
        delete s.tiles[to];
        s.respawn.push(s.ply + 3 * s.players.filter(a => a.alive).length);
        let got = tile;
        if (tile === 'up') {
          if (NEXT[p.t]) p.t = NEXT[p.t]; else if (p.t === 'Q' && !p.lp) { p.lp = 1; got = 'leap'; } else { p.sh = 1; got = 'shield'; }
        } else if (tile === 'shield') p.sh = 1;
        else if (tile === 'leap') p.lp = 1;
        else again = true;
        ev.push({ k: 'tile', by: p.o, tile: got, t: p.t, at: to });
      }
      if (p.t === 'P') {
        const x = to % N, y = Math.floor(to / N), [fx, fy] = me.fwd;
        if ((fx === 1 && x === N - 1) || (fx === -1 && x === 0) || (fy === 1 && y === N - 1) || (fy === -1 && y === 0)) {
          p.t = 'Q'; ev.push({ k: 'promo', by: p.o, at: to });
        }
      }
      if (p.fl.length && me.home.includes(to)) {
        const got = p.fl.splice(0);
        me.score += got.length;
        got.forEach(i => sendFlagHome(s, i));
        ev.push({ k: 'score', by: p.o, n: got.length, at: to });
      }
    }
    s.ply++;
    const alive = s.players.filter(a => a.alive);
    if (me.score >= s.target) { s.winner = p.o; s.ended = 'flags'; }
    else if (alive.length === 1) { s.winner = p.o; s.ended = 'last'; }
    if (s.winner === null && !again) advance(s);
    s.respawn = s.respawn.filter(when => {
      if (when > s.ply) return true;
      for (let g = 0; g < 200; g++) {
        const q = rnd(N * N);
        if (tileFree(s, q)) { s.tiles[q] = TILE_TYPES[rnd(4)]; break; }
      }
      return false;
    });
    if (s.winner === null && again && !allMoves(s, s.turn).length) advance(s);
    return ev;
  }
  function advance(s) {
    for (let i = 0; i <= s.players.length; i++) {
      s.turn++;
      if (s.turn >= s.players.length) { s.turn = 0; s.round++; }
      if (s.players[s.turn].alive && allMoves(s, s.turn).length) break;
    }
    if (s.round > MAX_ROUNDS) {
      const score = p => p.alive ? p.score * 1000 + p.kills : -1;
      s.winner = s.players.reduce((b, p, i) => score(p) > score(s.players[b]) ? i : b, 0);
      s.ended = 'time';
    }
  }

  // distanza in mosse da ogni casella al bersaglio più vicino, contando solo le rocce
  function distance(s, t, lp, range, targets) {
    const N = s.N, d = Array(N * N).fill(Infinity), queue = [];
    targets.forEach(q => { d[q] = 0; queue.push(q); });
    const dirs = [];
    if ('PRQK'.includes(t) || (t === 'N' && lp)) ORTH.forEach(v => dirs.push([v, t === 'R' || t === 'Q' ? range : 1]));
    if ('BQK'.includes(t) || (t === 'N' && lp)) DIAG.forEach(v => dirs.push([v, t === 'B' || t === 'Q' ? range : 1]));
    if (t === 'N' || lp) LEAP.forEach(v => dirs.push([v, 1]));
    for (let h = 0; h < queue.length; h++) {
      const q = queue[h], x = q % N, y = Math.floor(q / N);
      for (const [[dx, dy], max] of dirs) for (let i = 1; i <= max; i++) {
        const a = x + dx * i, b = y + dy * i;
        if (a < 0 || b < 0 || a >= N || b >= N) break;
        const n = b * N + a;
        if (s.rocks[n]) break;
        if (d[n] === Infinity) { d[n] = d[q] + 1; queue.push(n); }
      }
    }
    return d;
  }

  // quanto materiale rischio di perdere nella posizione attuale
  function risk(s, me) {
    let max = 0, sum = 0;
    s.board.forEach((p, q) => {
      if (!p || p.o !== me || !attacked(s, q, me, false)) return;
      let v = p.t === 'K' ? (p.sh ? 3 : 70)
        : p.sh ? 0.3 : VALUE[p.t] * (attacked(s, q, me, true) ? 0.4 : 0.9) + p.fl.length * 10;
      sum += v; if (v > max) max = v;
    });
    return max + 0.2 * (sum - max);
  }

  // level: 0 facile, 1 normale, 2 difficile
  function bot(s, level) {
    const me = s.turn, P = s.players[me], list = allMoves(s, me);
    if (!list.length) return null;
    const noise = [7, 1.6, 0.25][level], care = [0.35, 0.9, 1][level];
    const cache = {};
    const dist = (p, range, key, targets) => {
      const k = [p.t, p.lp, range, key].join();
      return cache[k] || (cache[k] = distance(s, p.t, p.lp, range, targets));
    };
    const homeFree = P.home.filter(q => !(s.board[q] && s.board[q].o === me));
    const goals = [];
    s.flags.forEach((f, i) => { if (f.at >= 0) goals.push({ key: 'f' + i, q: f.at, w: 1.8 }); });
    const own = [];
    s.board.forEach((p, q) => {
      if (!p || p.o < 0) return;
      if (p.o === me) own.push(p);
      else if (p.fl.length) {
        const near = Math.min(...s.players[p.o].home.map(h => cheb(s.N, h, q)));
        goals.push({ key: 'c' + q, q, w: near < 5 ? 2.6 : 1.8 });
      }
    });
    const lonely = own.length < 3, before = risk(s, me);
    let best = null, top = -Infinity;
    for (const [a, b] of list) {
      const p = s.board[a], hit = s.board[b], blocked = hit && hit.sh;
      let v = Math.random() * noise;
      if (blocked) v += hit.t === 'K' ? 5 : VALUE[hit.t] * 0.25;
      else {
        if (hit && hit.o >= 0) {
          v += VALUE[hit.t] * 1.1 + hit.fl.length * 13;
          if (hit.t === 'K') v += P.score + 1 >= s.target ? 1000 : 70;
          if (hit.fl.length && s.players[hit.o].score + 1 >= s.target) v += 25;
        } else if (hit) v += 0.1;
        const flag = s.flags.some(f => f.at === b), carry = p.fl.length || flag || (hit && hit.fl.length);
        if (flag) v += 10;
        if (carry) {
          if (P.home.includes(b)) v += P.score + 1 >= s.target ? 1000 : 45;
          else if (p.fl.length && homeFree.length) {
            const d = dist(p, CARRY_RANGE, 'h', homeFree);
            if (d[a] < Infinity) v += 4 * (d[a] - d[b]);
          }
        } else if (p.t !== 'K' || lonely) {
          let g = 0;
          for (const goal of goals) {
            const d = dist(p, RANGE, goal.key, [goal.q]);
            if (d[a] < Infinity) g = Math.max(g, goal.w * (d[a] - d[b]) / (1 + 0.25 * d[b]));
          }
          v += g;
        }
        if (s.tiles[b]) v += { up: NEXT[p.t] ? 4 : 1.5, shield: p.sh ? 0 : 2.5, leap: p.lp ? 0 : 2.5, turbo: 3 }[s.tiles[b]];
        if (p.t === 'K' && !lonely) v -= 0.8;
        s.board[a] = null; s.board[b] = p;
      }
      const shBefore = hit ? hit.sh : 0, flBefore = p.fl, pSh = p.sh;
      if (blocked) hit.sh = 0;
      else {
        if (s.flags.some(f => f.at === b)) p.fl = p.fl.concat(0);
        if (s.tiles[b] === 'shield') p.sh = 1;
      }
      v -= care * (risk(s, me) - before);
      p.fl = flBefore; p.sh = pSh;
      if (blocked) hit.sh = shBefore; else { s.board[a] = p; s.board[b] = hit; }
      if (v > top) { top = v; best = [a, b]; }
    }
    return best;
  }

  const api = { newGame, moves, allMoves, attacked, apply, bot, MAX_ROUNDS, SIZE, VALUE };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
