// paired: every deal is played twice with sides swapped
const D=require('../engine.js'),B=require('../bot.js');const [,,a,b,secs]=process.argv;
const mk=x=>{if(x==='greedy')return D.simpleMove;const{worlds:w,ms,...weights}=JSON.parse(x);return(g,s)=>B.choose(g,s,{worlds:w,ms,weights})};
const A=mk(a),Z=mk(b),T=Date.now();let n=0,net=0,sq=0,mx=0;
while(Date.now()-T<secs*1000){const g0=D.newGame({});g0.nextStarter=n%4;D.startHand(g0);const deal=g0.hand.deal;let d=0;
 for(const side of[0,1]){const g=D.newGame({});g.nextStarter=n%4;D.startHand(g,null,JSON.parse(JSON.stringify(deal)));const h=g.hand;
  while(!h.over){const s=h.turn,x=(s%2===side?A:Z)(g,s);x?D.play(g,s,x.t,x.end):D.pass(g,s)}d+=g.scores[side]-g.scores[1-side];const o=h.over;if(o.kind!=='redeal')d+=o.next%2===side?6.4:-6.4}
 n++;d/=2;net+=d;sq+=d*d}
console.log(a,'vs',b,'deals',n,'net/hand',(net/n).toFixed(1),'±',(Math.sqrt(sq/n-(net/n)**2)/Math.sqrt(n)).toFixed(1));
