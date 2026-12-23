// the wires always end up showing the written number, and every step on the way is one a hand can make
const A=require('assert');global.matchMedia=()=>({matches:false});global.window={};require('../abacus.js');const B=window.Abacus;
let n=0;for(let from=0;from<=700;from+=5)for(let add=5;add<=150;add+=5){const s=B.steps(0,B.digits(0,from),add);
 A.deepEqual(s.at(-1),B.digits(0,from+add),from+'+'+add);A.equal(B.worth(0,s.at(-1)),from+add);let last=from;
 for(const d of s){A(d.every(k=>k>=0&&k<=10));const w=B.worth(0,d);A(w>=last&&w<=from+add,from+'+'+add);last=w}n++}
A.deepEqual(B.digits(0,125),[1,2,5]);console.log('abacus ok',n);
