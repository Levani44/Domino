const D=require('../engine.js'),B=require('../bot.js'),fs=require('fs'),A=require('assert');
const can=(g,s)=>D.legal(g,s).some(m=>{const h=JSON.parse(JSON.stringify(g.hand));D.put(h,s,m.t,m.end);const q=D.endsSum(h);return q&&q%5===0&&h.placed.length>1});
let a=0,b=0;for(const l of (process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):'').split('\n')){let j;try{j=JSON.parse(l)}catch{continue}if(!j.data)continue;const r=JSON.parse(j.data.replay),g=D.newGame({});g.nextStarter=r.must66?null:r.starter;D.startHand(g,null,r.deal);
 for(const x of r.log){if(!x.t){try{D.pass(g,x.s)}catch{}continue}if(g.hand.placed.length){b++;a+=can(g,x.s)}try{D.play(g,x.s,x.t,x.at,{force:true})}catch{break}}}
let c=0,d=0;for(let k=0;k<1500;k++){const g=D.newGame({});g.nextStarter=k%4;D.startHand(g);const h=g.hand;while(!h.over){const s=h.turn;if(h.placed.length){d++;c+=can(g,s)}const m=D.simpleMove(g,s);m?D.play(g,s,m.t,m.end):D.pass(g,s)}}
console.log('turns with a scoring tile: saved',(a/b).toFixed(3),b,'fresh deals',(c/d).toFixed(3),d);
// the brain must not see hidden hands: shuffle them among the others, the choice stays the same
const seeded=s=>()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};let n=0;
for(let k=0;k<60;k++){const g=D.newGame({});g.nextStarter=0;D.startHand(g);const h=g.hand;for(let i=0;i<6+k%8&&!h.over;i++){const m=D.simpleMove(g,h.turn);m?D.play(g,h.turn,m.t,m.end):D.pass(g,h.turn)}if(h.over)continue;
 const s=h.turn,g2=JSON.parse(JSON.stringify(g)),o=[0,1,2,3].filter(x=>x!==s),pool=o.flatMap(x=>g2.hand.hands[x]).reverse();for(const x of o){const c=g2.hand.hands[x].length;g2.hand.hands[x]=pool.splice(0,c)}delete g2.hand.deal;
 const p=B.choose(g,s,{worlds:40,rng:seeded(k)}),q=B.choose(g2,s,{worlds:40,rng:seeded(k)});A.deepEqual(p,q);n++}console.log('hidden hands not used:',n,'positions ok');
