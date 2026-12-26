// Due giocatori e due bot in una stanza vera. Uso: npm run dev, poi npm run test:online [indirizzo]
const Engine = require('../web/engine.js'), assert = require('assert');
const base = process.argv[2] || 'http://localhost:8787', wait = ms => new Promise(r => setTimeout(r, ms));
function client(code, token, name) {
  const c = { ws: new WebSocket(base.replace('http', 'ws') + '/ws/' + code, { headers: { Origin: base } }), moves: 0 };
  c.send = m => c.ws.send(JSON.stringify(m));
  c.ws.onopen = () => c.send({ k: 'hello', token, name });
  c.ws.onmessage = e => { const m = JSON.parse(e.data); assert(!e.data.includes(token), 'il codice segreto non deve uscire'); c[m.k] = m; if (m.move) c.moves++; };
  return c;
}
(async () => {
  const v = await (await fetch(base + '/api/version')).json(), html = await (await fetch(base)).text();
  assert(html.includes(`data-version="${v.version}"`) && !html.includes('__V__'), 'versione nella pagina');
  const { code } = await (await fetch(base + '/api/room', { method: 'POST' })).json();
  const A = 'a'.repeat(32), B = 'b'.repeat(32), a = client(code, A, 'Anna'); await wait(500);
  let b = client(code, B, '<b>Bea'); await wait(500);
  assert.equal(a.room.seats.length, 2); assert(a.room.host && !b.room.host);
  b.send({ k: 'start' }); await wait(200); assert(!b.game, 'solo chi ha creato la stanza inizia');
  a.send({ k: 'set', target: 1, level: 2 }); await wait(200); assert.equal(b.room.target, 1);
  a.send({ k: 'start' }); await wait(500);
  assert.equal(a.game.game.players.length, 4); assert.notEqual(a.game.you, b.game.you);
  const other = a.game.game.turn === a.game.you ? b : a;
  other.send({ k: 'move', from: 0, to: 1, ply: a.game.game.ply }); // fuori turno: ignorata
  let swapped = false;
  for (let i = 0; i < 1500 && a.game.game.winner === null; i++) {
    for (const c of [a, b]) {
      const g = c.game?.game;
      if (g && g.winner === null && g.turn === c.game.you && c.ply !== g.ply) { c.ply = g.ply; const [from, to] = Engine.bot(g, 2); c.send({ k: 'move', from, to, ply: g.ply }); }
    }
    if (!swapped && a.moves > 12) { swapped = true; const you = b.game.you; b.ws.close(); await wait(300); assert(!a.room.seats[1].on); b = client(code, B, 'Bea'); await wait(500); assert.equal(b.game.you, you, 'chi rientra ritrova il suo posto'); }
    await wait(120);
  }
  assert(swapped && a.game.game.winner !== null, 'la partita finisce');
  a.send({ k: 'lobby' }); await wait(300); assert.equal(b.room.phase, 'lobby');
  b.send({ k: 'leave' }); await wait(300); assert.equal(a.room.seats.length, 1); a.send({ k: 'leave' });
  const x = client('ZZZZZ', A, 'X'); for (let i = 0; i < 25 && !x.gone; i++) await wait(200);
  assert.equal(x.gone?.why, 'missing');
  console.log('online ok,', a.moves, 'mosse'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
