const D=require('../engine.js'),B=require('../bot.js');const brain=process.argv[2]==='brain',who=brain?(g,s)=>B.choose(g,s,{worlds:60}):D.simpleMove;
let H=0,h55=0,o55=0,od=0,on=0,suit=0,avg=0,sl=0,sn=0,bl=0,bw=0,bt=0;const T=Date.now();
while(Date.now()-T<50000&&H<4000){const side=(H>>2)%2,g=D.newGame({});g.nextStarter=H%4;D.startHand(g);const h=g.hand;
 while(!h.over){const s=h.turn,mine=s%2===side,m=(mine?who:D.simpleMove)(g,s);if(!m){D.pass(g,s);continue}
  if(mine&&!h.placed.length){on++;const hd=h.hands[s];if(hd.some(t=>t[0]===5&&t[1]===5)){h55++;if(m.t[0]===5&&m.t[1]===5)o55++}if(m.t[0]===m.t[1])od++;const c=v=>hd.filter(t=>t[0]===v||t[1]===v).length;suit+=Math.max(c(m.t[0]),c(m.t[1]));avg+=[0,1,2,3,4,5,6].reduce((n,v)=>n+c(v),0)/7}
  D.play(g,s,m.t,m.end);if(mine&&h.placed.length>1){const q=D.endsSum(h);if(q%5){sl+=q;sn++}}}
 if(h.over.kind==='redeal')continue;H++;if(h.over.kind==='blocked'){bl++;if(h.over.win===side)bw++;if(h.over.win===null)bt++}}
console.log(process.argv[2],{H,opened55:o55+'/'+h55,openedDouble:(od/on).toFixed(2),openSuitCount:(suit/on).toFixed(2),avgSuit:(avg/on).toFixed(2),leftWhenNotScoring:(sl/sn).toFixed(1),blocked:(bl/H).toFixed(3),blockedWon:bw+'/'+(bl-bt)});
