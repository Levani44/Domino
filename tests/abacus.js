// the wires always end up showing the written number, and every step on the way is one a hand can make
const A=require('assert');global.matchMedia=()=>({matches:false});global.window={};require('../abacus.js');const B=window.Abacus;
let n=0;for(let from=0;from<=700;from+=5)for(let add=5;add<=150;add+=5){const s=B.steps(B.digits(from),add);
 A.deepEqual(s.at(-1),B.digits(from+add),from+'+'+add);A.equal(B.worth(s.at(-1)),from+add);let last=from;
 for(const d of s){A(d.every((k,i)=>k>=0&&k<=[10,10,2][i]));const w=B.worth(d);A(w>=last&&w<=from+add,from+'+'+add);last=w}n++}
A.deepEqual(B.digits(125),[1,2,1]);A.deepEqual(B.steps([0,0,1],5),[[0,0,2],[0,1,0]]);A.deepEqual(B.steps([0,9,1],5),[[0,9,2],[0,10,0],[1,0,0]]);console.log('abacus ok',n);
