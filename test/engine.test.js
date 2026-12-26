const E=require("../web/engine.js"),assert=require('assert');
let maxBot=0;
for(let n=2;n<=10;n++){let R=[],end={},wins=Array(n).fill(0),G=n>6?15:40;
 for(let g=0;g<G;g++){const s=E.newGame({players:Array.from({length:n},(_,i)=>({name:'p'+i})),target:3});
  assert.equal(new Set(s.players.flatMap(p=>p.home)).size,15*n);
  let c=0;while(s.winner===null){const snap=g==0?JSON.stringify(s):0,t=performance.now(),m=E.bot(s,1+g%2);maxBot=Math.max(maxBot,performance.now()-t);
   if(snap)assert.equal(JSON.stringify(s),snap);
   if(g==0)for(let q=0;q<s.N**2;q++){ // attacked() deve coincidere con moves()
     const h=s.board[q];if(c%10==0&&h&&h.o>=0)assert.equal(E.attacked(s,q,h.o,false),s.board.some((p,a)=>p&&p.o>=0&&p.o!==h.o&&E.moves(s,a).includes(q)))}
   assert(E.moves(s,m[0]).includes(m[1])&&s.board[m[0]].o===s.turn);
   E.apply(s,...m);c++;
   const carried=s.board.flatMap(p=>p?p.fl:[]);s.flags.forEach((f,i)=>assert.equal((f.at>=0)+carried.filter(x=>x===i).length,1));
   s.players.forEach((p,i)=>assert.equal(p.alive,s.board.some(b=>b&&b.o===i&&b.t==='K')));}
  R.push(s.round);end[s.ended]=(end[s.ended]||0)+1;wins[s.winner]++}
 R.sort((a,b)=>a-b);console.log(n,'giri min/med/max',R[0],R[R.length>>1],R.at(-1),JSON.stringify(end),'vittorie',wins.join(' '))}
console.log('bot max ms',maxBot.toFixed(0));
// difficile contro facile
let w=[0,0];for(let g=0;g<60;g++){const s=E.newGame({players:[{},{}],target:3});while(s.winner===null)E.apply(s,...E.bot(s,s.turn?0:2));w[s.winner]++}console.log('difficile-facile',w);
