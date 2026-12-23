// Is the deal even? Hands come from real tables: started, redealt and continued through room.js, exactly as on the server. `node tests/deal.js [deals]`
const A = require('assert'), D = require('../engine.js'), Room = require('../room.js'), N = +process.argv[2] || 200000;
A.equal((require('fs').readFileSync(__dirname + '/../engine.js', 'utf8') + require('fs').readFileSync(__dirname + '/../room.js', 'utf8') + require('fs').readFileSync(__dirname + '/../server.js', 'utf8')).includes('Math.random'), false);
const key = t => t[0] * 7 + t[1], where = {}, near = {}, chi = (o, e) => o.reduce((s, x) => s + (x - e) ** 2 / e, 0);
const old = Math.random; Math.random = () => { throw Error('Math.random used'); };
const r = Room.create('T', 'h0'); for (let s = 0; s < 4; s++) Room.act(r, 'h' + s, { a: 'join', seat: s, player: { id: s + 1, name: 'n' + s } }); Room.act(r, 'h0', { a: 'start' });
let redeals = 0;
for (let n = 0; n < N; n++) {
  const h = r.g.hand, tiles = h.deal.flat(); A.equal(h.deal.every(x => x.length === 7) && new Set(tiles.map(key)).size, 28);
  const seat = {}; h.deal.forEach((x, s) => x.forEach(t => { seat[key(t)] = s; }));
  for (const t of tiles) (where[key(t)] = where[key(t)] || [0, 0, 0, 0])[seat[key(t)]]++;
  for (let i = 0; i < 28; i++) for (let j = 0; j < i; j++) { const a = key(tiles[i]), b = key(tiles[j]), k = a < b ? a * 100 + b : b * 100 + a; near[k] = near[k] || [0, 0]; near[k][seat[a] === seat[b] ? 1 : 0]++; }
  h.over = { kind: n % 5 ? 'out' : 'redeal', next: n % 4 }; r.g.over = n % 7 ? null : { win: 0 }; if (n % 5 === 0) { redeals++; r.g.nextStarter = n % 4; } r.counted = true; Room.act(r, 'h' + n % 4, { a: 'next' });
}
Math.random = old;
// tile by seat: 28 tiles, 3 free each, but 7 per seat ties them: 27*3 = 81 free, scaled by 27/28
const c1 = Object.values(where).reduce((s, o) => s + chi(o, N / 4), 0) * 27 / 28, pairs = Object.values(near), p = 6 / 27, worst = Math.max(...pairs.map(([a, b]) => Math.abs(b - N * p) / Math.sqrt(N * p * (1 - p))));
console.log('deals', N, 'redeals among them', redeals, '| tile by seat chi2', c1.toFixed(1), '(81 expected, below 126 is even) | two tiles in one hand, worst of', pairs.length, 'pairs:', worst.toFixed(2), 'sigma (below 5 is even)');
A(c1 < 126 && worst < 5);
const b = Array(7).fill(0); for (let i = 0; i < 700000; i++) b[D.below(7)]++; A(chi(b, 1e5) < 28); console.log('deal ok');
