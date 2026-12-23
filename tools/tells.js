// what does a played tile say about the player's other tiles? observed / expected share of tiles, by relation to the move
const D=require('../engine.js'),B=require('../bot.js');const o={},e={};const add=(k,ob,ex)=>{o[k]=(o[k]||0)+ob;e[k]=(e[k]||0)+ex};let H=0;const T=Date.now();
while(Date.now()-T<50000){const g=D.newGame({});g.nextStarter=H%4;D.startHand(g);const h=g.hand;
 while(!h.over){const s=h.turn,m=B.choose(g,s,{worlds:40});if(!m){D.pass(g,s);continue}
  const first=!h.placed.length,en=h.ends.find(x=>x.id===m.end),v=en?en.v:null,out=en?(m.t[0]===v?m.t[1]:m.t[0]):null,ends=[...new Set(h.ends.map(x=>x.v))].filter(x=>x!==v);
  const dbl=m.t[0]===m.t[1],choice=D.legal(g,s).length>1;const pass=[0,1,2,3].map(x=>h.log.some(l=>l.s===x&&l.pass));
  D.play(g,s,m.t,m.end);if(!choice||h.over||pass[s])continue;
  const left=h.hands[s].length,all=h.hands.flat(),sh=left/all.length;
  for(const t of all){const mine=h.hands[s].includes(t)?1:0,has=x=>t[0]===x||t[1]===x;let k;
   if(first)k=(dbl?'open double: ':'open mixed: ')+(t[0]===t[1]?'other double':has(m.t[0])||has(m.t[1])?'shares number':'no');
   else k=has(out)&&!dbl?'move: has new end':has(v)?'move: has covered':t[0]===t[1]&&ends.includes(t[0])?'move: double fitting other end':ends.some(has)?'move: has other end':'move: none';
   add(k,mine,sh)}}
 H++}
console.log(H,Object.fromEntries(Object.keys(o).sort().map(k=>[k,(o[k]/e[k]).toFixed(3)+' n'+Math.round(e[k])])));
