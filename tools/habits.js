// how the brain plays compared with the points-only player: same greedy opponents for both
const D=require('../engine.js'),B=require('../bot.js');const who=process.argv[2]==='brain'?(g,s)=>B.choose(g,s,{worlds:60,weights:JSON.parse(process.argv[3]||'{}')}):D.simpleMove;
let H=0,os=0,sp=0,sh=0,op=0,own=0,oh=0,so=0,mv=0,nx=0,pp=0,skip=0,sk20=0,had=0,outs=0,ex=null;const T=Date.now();
const pts=(g,s,m)=>{const h=JSON.parse(JSON.stringify(g.hand));D.put(h,s,m.t,m.end);const q=D.endsSum(h);return q%5?0:q};
while(Date.now()-T<50000&&H<3000){const g=D.newGame({}),side=(H>>2)%2;g.nextStarter=H%4;D.startHand(g);const h=g.hand;let last=null;
 while(!h.over){const s=h.turn,mine=s%2===side,m=(mine?who:D.simpleMove)(g,s);
  if(m&&mine&&h.placed.length){const got=pts(g,s,m),best=Math.max(...D.legal(g,s).map(x=>pts(g,s,x)));mv++;if(best){had++;if(got<best){skip++;if(best-got>=20){sk20++}}}}
  if(last==='mine'){if(m&&pts(g,s,m))nx++}
  if(!m&&mine)pp++;if(!m&&!mine)op++;if(!m&&s===h.starter){mine?own++:sp++}
  last=m&&mine&&h.placed.length?'mine':null;m?D.play(g,s,m.t,m.end):D.pass(g,s)}
 if(h.over.kind==='redeal')continue;H++;h.starter%2===side?oh++:sh++;if(h.starter%2===side&&h.over.next%2===side)os++;if(h.starter%2!==side&&h.over.next===h.starter)so++;if(h.over.next%2===side)outs++}
console.log(process.argv[2],{hands:H,oppScoresNext:(nx/mv).toFixed(3),ownPassesPerHand:(pp/H).toFixed(2),gaveUpPoints:(skip/had).toFixed(3),gaveUp20:sk20,oppStarterPassesPerHand:(sp/sh).toFixed(2),oppStarterWentOut:(so/sh).toFixed(3),ownStarterPasses:(own/oh).toFixed(2),ownTeamKeepsStart:(os/oh).toFixed(3),nextStarter:(outs/H).toFixed(3)});
