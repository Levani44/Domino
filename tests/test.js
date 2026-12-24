const D=require('../engine.js'),L=require('../layout.js'),A=require('assert');
function setup(hands,starter,rules,scores){const g=D.newGame(rules);g.nextStarter=starter;D.startHand(g,null,hands);if(scores)g.scores=scores;return g}
const P=(g,t,e,o)=>D.play(g,g.hand.turn,t,e,o);
// 6:6 + 6:3 = 15; then 6:2 -> 5
let g=setup([[[6,6],[1,1]],[[6,3],[0,0]],[[6,2],[1,0]],[[6,4],[2,0]]],null);
A.equal(g.hand.turn,0);A.throws(()=>P(g,[1,1],null));P(g,[6,6],null);A.deepEqual(g.scores,[0,0]);
A(!D.legal(g,1).some(m=>/U|D/.test(m.end)));P(g,[6,3],'0R');A.deepEqual(g.scores,[0,15]);P(g,[6,2],'0L');A.deepEqual(g.scores,[5,15]);
A(D.legal(g,3).some(m=>m.end==='0U'));P(g,[6,4],'0U');A.equal(D.endsSum(g.hand),9);
// A hand that was really played: 4:3, 4:4 and 3:3 on the ends, 3:3 covered first -> 3:3 is four-way, 4:4 never
g=setup([[[6,4],[6,1],[5,4],[4,3],[4,1],[2,1],[2,0]],[[6,5],[6,2],[6,0],[5,5],[5,1],[4,4],[1,0]],[[6,6],[5,2],[5,0],[4,0],[3,3],[2,2],[1,1]],[[6,3],[5,3],[4,2],[3,2],[3,1],[3,0],[0,0]]],0);
P(g,[4,3],null);P(g,[4,4],'0L');P(g,[3,3],'0R');A.equal(g.hand.spinner,null);A(!g.hand.ends.some(e=>e.port==='arm'));
P(g,[3,2],'2O');A.deepEqual(g.hand.spinner,{i:2,v:3});P(g,[6,4],'1O');P(g,[6,5],'4O');P(g,[5,2],'3O');A(D.legal(g,3).some(m=>m.end==='2U'));P(g,[5,3],'5O');
A.deepEqual(g.scores,[10,10]);A(!g.hand.ends.some(e=>e.id==='1U'));
// opening: 5:5 = 10, 6:4 = 0; 5:5 + moreva cancels the 10
g=setup([[[5,5],[1,1]],[[5,3],[0,0]],[[6,2],[1,0]],[[6,4],[2,0]]],0);P(g,[5,5],null);A.deepEqual(g.scores,[10,0]);
g=setup([[[6,4],[1,1]],[[5,3],[4,0]],[[6,2],[1,0]],[[6,1],[2,0]]],0);P(g,[6,4],null);A.deepEqual(g.scores,[0,0]);
g=setup([[[5,5],[1,1]],[[4,3],[0,0]],[[5,2],[1,0]],[[6,4],[2,0]]],0);A.equal(P(g,[5,5],null).at(-1).type,'redeal');A.deepEqual(g.scores,[0,0]);
// five rule: 5:5, sides 5:3 & (5:2,2:.. ) outer 5
g=setup([[[5,5],[5,1],[5,6]],[[5,3],[0,0]],[[5,2],[1,0]],[[3,3],[2,0]]],0);const h=g.hand;
D.put(h,0,[5,5],null);D.put(h,1,[5,3],'0L');
A(D.moves(g,0).filter(m=>D.same(m.t,[5,1])).some(m=>m.end==='0R'&&!m.why));
D.put(h,2,[4,5],'0R');D.put(h,3,[4,5],'2O'); // synthetic outer 5
let m=D.moves(g,0).filter(m=>D.same(m.t,[5,1]));A.equal(m.find(x=>x.end==='3O').why,'five');A(m.find(x=>x.end==='0U'&&!x.why));
A.equal(D.endsSum(h),8);let c=JSON.parse(JSON.stringify(h));D.put(c,0,[5,1],'0U');A.equal(D.endsSum(c),9);
A(!D.moves(g,0).find(x=>D.same(x.t,[5,6])&&x.end==='3O').why);
D.put(h,0,[5,0],'0U');D.put(h,0,[5,0],'0D');A(!D.moves(g,0).find(x=>D.same(x.t,[5,1])&&x.end==='3O').why);
// redeal
{const five=[[[6,6],[5,5],[4,4],[3,3],[2,2],[1,0],[2,0]],[[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[1,1]],[[5,4],[5,3],[5,2],[5,1],[5,0],[4,3],[0,0]],[[4,2],[4,1],[4,0],[3,2],[3,1],[3,0],[2,1]]],c=()=>JSON.parse(JSON.stringify(five));
for(const st of [null,2]){g=D.newGame({redealDoubles:0});g.rules.redealDoubles=5;const no=g.handNo;g.scores=[40,60];g.nextStarter=st;D.startHand(g,null,c());A.deepEqual(g.hand.over,{kind:'redeal',seat:0,doubles:5,next:st});A.equal(g.handNo,no);A.deepEqual(g.scores,[40,60]);
A.throws(()=>D.play(g,g.hand.turn,g.hand.hands[g.hand.turn][0],null));const f=c();[f[0][4],f[1][0]]=[f[1][0],f[0][4]];D.startHand(g,null,f);A.equal(g.hand.over,null);A.equal(g.handNo,no+1);A.equal(g.hand.starter,st??0)}
const f=c();[f[0][5],f[1][6]]=[f[1][6],f[0][5]];delete g.rules.redealDoubles;D.startHand(g,null,f);A.equal(g.hand.over.doubles,6)}
g=setup([[[3,3],[1,1]],[[6,4],[0,0]],[[3,2],[1,0]],[[5,5],[2,0]]],0);A.equal(P(g,[3,3],null).at(-1).type,'redeal');A.equal(g.nextStarter,0);
g=setup([[[3,3],[1,1]],[[6,4],[0,0]],[[3,2],[1,0]],[[5,5],[2,0]]],0,{redealPartnerCounts:true});A.equal(P(g,[3,3],null).length,1);
// out: 11 -> 15, double loss 200 yes, 205 no
for(const[s,d]of[[200,true],[205,false]]){g=setup([[[6,4]],[[6,5]],[[1,1]],[]],0,{},[345,s]);g.hand.hands[3]=[];g.hand.placed=[];
 let e=P(g,[6,4],null);A.equal(e.find(x=>x.type==='handEnd').pts,15);A.equal(g.scores[0],360);A.equal(g.over.double,d)}
// blocked, last tile a double -> previous player; no game end at 355
g=setup([[[4,3],[0,0]],[[4,4],[6,6]],[[1,1]],[[2,2]]],0,{},[340,0]);P(g,[4,3],null);
{const e=P(g,[4,4],'0L').at(-1);A.equal(e.kind,'blocked');A.equal(e.seat,0);A.deepEqual(e.sums,[2,16]);A.equal(e.pts,20);A.equal(g.scores[0],360);A.equal(g.over,null)}
// two doubles at the end: the one before both
g=setup([[[4,3],[0,0]],[[4,4],[6,6]],[[3,3],[1,1]],[[2,2]]],0);P(g,[4,3],null);D.put(g.hand,1,[4,4],'0L');g.hand.hands[1]=[[6,6]];g.hand.turn=2;
{const e=P(g,[3,3],'0R').at(-1);A.equal(e.kind,'blocked');A.equal(e.seat,0)}
// 35 with one tile wins the game; the hand can still be played out
{const mk=r=>{const g=setup([[[6,6],[5,5],[2,1]],[[4,4],[0,0]],[[5,1],[1,0]],[[2,0],[3,0]]],2,r);const h=g.hand;
 D.put(h,2,[6,4],null);D.put(h,0,[6,6],'0L');h.ends=[{id:'a',v:6,port:'line',dbl:true,from:1},{id:'b',v:5,port:'line',dbl:true,from:1},{id:'c',v:4,port:'line',dbl:true,from:1},{id:'d',v:1,port:'line',dbl:false,from:0}];h.spinner={i:0,v:3};h.turn=2;return g};
 let g=mk({}),e=P(g,[5,1],'d');A(e.some(x=>x.type==='gameEnd'&&x.by35));A.equal(g.scores[0],35);A.equal(g.over.win,0);A.equal(g.over.double,false);A.equal(g.hand.over.kind,'win35');
 D.playOn(g);A.equal(g.over,null);g.hand.hands[3]=[[6,1]];const f=P(g,[6,1],'a');A(f.some(x=>x.type==='handEnd'));A.equal(g.over.win,0);
 g=mk({win35Double:true});P(g,[5,1],'d');A.equal(g.over.double,true);g=mk({win35:false});P(g,[5,1],'d');A.equal(g.over,null)}
// claims, false pass
g=setup([[[6,6],[1,1]],[[6,3],[0,0]],[[6,2],[1,0]],[[6,4],[2,0]]],0);P(g,[6,6],null);A.equal(D.pass(g,1)[0].type,'falsePass');P(g,[6,3],'0L',{defer:true});
{const e=D.claim(g,10);A.equal(e[0].type,'missed');A.equal(e[0].pts,5);A.equal(g.scores[1],10)}
console.log('rules ok');
// full games
let seed=7;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
let w35=0,hands=0,bl=0,rd=0,forcedOv=0,out=0,games=0,dbl=0,maxHands=0,t0=Date.now();
const N=+process.argv[2]||300;
for(let k=0;k<N;k++){const g=D.newGame({},rng);let n=0;for(;;){const h=g.hand;while(!h.over){
  const s=h.turn,b=D.simpleMove(g,s),ls=D.legal(g,s);if(!b)D.pass(g,s);else{const m=rng()<.5?b:ls[Math.floor(rng()*ls.length)];D.play(g,s,m.t,m.end)}
  A.equal(h.hands.flat().length+h.placed.length,28)}
  hands++;n++;if(h.over.kind==='blocked')bl++;if(h.over.kind==='redeal')rd++;
  if(h.over.kind==='win35')w35++;else if(h.over.kind!=='redeal'){const w=[0,0];for(const l of h.log)if(l.pts)w[l.s%2]+=l.pts;if(h.over.win!==null)w[h.over.win]+=h.over.pts;A.deepEqual(g.scores,[h.before[0]+w[0],h.before[1]+w[1]])}
  if(k%4===0){const B=k%8?{w:28,h:16}:{w:17,h:26};const S=L.build(h,B);if(S.tiles.some(t=>t.free===false))forcedOv++;
   if(S.tiles.some(t=>t.r.x<-B.w/2||t.r.y<-B.h/2||t.r.x+t.r.w>B.w/2||t.r.y+t.r.h>B.h/2))out++;}
  A(n<60);if(g.over)break;D.startHand(g,rng)}
  games++;if(g.over.double)dbl++;maxHands=Math.max(maxHands,n)}
console.log({w35,games,hands,bl,rd,dbl,maxHands,layoutHands:Math.round(hands/4),overlap:forcedOv,outOfBounds:out,ms:Date.now()-t0});
