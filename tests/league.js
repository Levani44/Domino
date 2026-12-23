// Names, standings, archive and who may reset them, through the same requests the phones send. `node tests/league.js`
const A = require('assert'), D = require('../engine.js'), S = require('../server.js'), store = require('./memstore.js')();
const tok = i => String(i).padStart(32, '0'), sha = async t => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('hex');
const ask = (i, q) => S.handle({ ...q, token: tok(i) }, store), ok = async (i, q) => { const r = await ask(i, q); A(!r.error, q.a + ': ' + r.error); return r; }, no = async (i, q) => { const r = await ask(i, q); A(r.error, q.a + ' should be refused'); return r; };
async function table(people, bots = []) { // people = { seat: phone }
  const host = Object.values(people)[0], c = (await ok(host, { a: 'create' })).code;
  for (const [s, i] of Object.entries(people)) await ok(i, { a: 'join', code: c, seat: +s, name: 'კაცი ' + i }); for (const s of bots) await ok(host, { a: 'bot', code: c, seat: s });
  await ok(host, { a: 'start', code: c }); return { c, host, people };
}
async function party(t, until = () => false) { // plays to the end of the game, returns the winning team
  for (let n = 0; n < 5000; n++) {
    const r = JSON.parse(store.tables.get(t.c).s), g = r.g, h = g.hand; if (g.over) return g.over.win; if (until(g)) return null;
    if (h.over) { await ok(t.host, { a: 'next', code: t.c }); continue; }
    const s = h.turn; if (r.seats[s].bot) { const row = store.tables.get(t.c); row.at = 0; await ok(t.host, { a: 'wait', code: t.c, v: -1 }); continue; }
    const m = D.simpleMove(g, s); await ok(t.people[s], m ? { a: 'play', code: t.c, t: m.t, end: m.end, player: { id: 999, name: 'x' } } : { a: 'pass', code: t.c });
  } throw Error('no end');
}
const settled = t => Promise.all([0, 1, 2, 3].map(() => ask(t.host, { a: 'wait', code: t.c, v: -1 }))); // four phones ask at once
(async () => {
  // names
  A.equal((await ok(1, { a: 'me' })).me, null); const m1 = (await ok(1, { a: 'name', name: ' ლევანი ' })).me; A.equal(m1.name, 'ლევანი'); A.equal(m1.admin, false);
  await no(2, { a: 'name', name: 'ლევანი' }); await no(2, { a: 'name', name: '' }); await no(2, { a: 'name', name: 'ტვინი 2' }); A.equal((await ok(1, { a: 'name', name: 'ლევან' })).me.id, m1.id); await ok(2, { a: 'name', name: 'ლევანი' });
  await ok(1, { a: 'name', name: 'კაცი 1' }); await ok(2, { a: 'name', name: 'კაცი 2' });
  const two = await Promise.all([ask(9, { a: 'name', name: 'ორმაგი' }), ask(9, { a: 'name', name: 'ორმაგი' })]); A.equal(two[0].me.id, two[1].me.id);
  // games, compared with a separate count
  const w = {}, vs = {}, note = (seats, win) => seats.forEach((a, s) => { const k = s % 2 === win ? 'w' : 'l'; (w[a] = w[a] || { w: 0, l: 0 })[k]++; for (const o of [seats[(s + 1) % 4], seats[(s + 3) % 4]]) { const p = a + '-' + o; (vs[p] = vs[p] || [0, 0])[k === 'w' ? 0 : 1]++; } });
  const t = await table({ 0: 1, 1: 2, 2: 3, 3: 4 }); for (let k = 0; k < 4; k++) { note([1, 2, 3, 4], await party(t)); if (k % 2) await settled(t); await ok(k % 4 + 1, { a: 'next', code: t.c }); await ok(2, { a: 'next', code: t.c }); }
  const t2 = await table({ 0: 1, 1: 3, 2: 5, 3: 4 }); note([1, 3, 5, 4], await party(t2)); await settled(t2); await settled(t);
  // leaving halfway: the brain finishes, the result stays with the person who began
  const t3 = await table({ 0: 1, 1: 2, 2: 3, 3: 4 }); await party(t3, g => g.scores.some(x => x > 50)); await ok(4, { a: 'leave', code: t3.c }); delete t3.people[3]; note([1, 2, 3, 4], await party(t3)); await settled(t3);
  A.equal(store.allGames.length, 6); const L = await ok(7, { a: 'league' }), id = {}; L.players.forEach(p => id[p.name] = p.id); A.equal(L.games, 6); A.equal(L.me, null);
  for (const [i, x] of Object.entries(w)) { const p = L.players.find(p => p.name === 'კაცი ' + i); A.deepEqual({ w: p.w, l: p.l }, x); }
  for (const [k, x] of Object.entries(vs)) { const [a, b] = k.split('-').map(i => id['კაცი ' + i]); A.deepEqual(L.vs[a + '-' + b], x); }
  A.deepEqual(Object.keys(L.players[0]).sort(), ['id', 'l', 'name', 'w']); A(!JSON.stringify(L).includes(t.c), 'no table codes in public');
  // a game with the brain is kept apart
  const t4 = await table({ 0: 1, 1: 2, 2: 3 }, [3]); await party(t4); await settled(t4); A.equal((await ok(1, { a: 'league' })).games, 6); A.equal((await ok(1, { a: 'league', bots: true })).games, 7); A.equal((await ok(1, { a: 'league' })).withBots, 1);
  // 35 wins once, also when they play the hand to its end
  const t5 = await table({ 0: 1, 1: 2, 2: 3, 3: 4 }), row = store.tables.get(t5.c), st = JSON.parse(row.s); st.g.won35 = { win: 0, double: false, by35: true }; row.s = JSON.stringify(st); let shown = false;
  for (let n = 0; n < 400; n++) { const g = JSON.parse(store.tables.get(t5.c).s).g, h = g.hand; if (h.over && h.over.kind === 'win35') { shown = true; await settled(t5); await ok(1, { a: 'playOn', code: t5.c }); continue; } if (h.over && g.over) break; if (h.over) { await ok(1, { a: 'next', code: t5.c }); continue; } const m = D.simpleMove(g, h.turn); await ok(t5.people[h.turn], m ? { a: 'play', code: t5.c, t: m.t, end: m.end } : { a: 'pass', code: t5.c }); }
  await settled(t5); A(shown); A.equal(store.allGames.filter(g => g.code === t5.c).length, 1); A.equal(store.allGames.find(g => g.code === t5.c).by35, true);
  await no(1, { a: 'rule', code: t5.c, id: 'target', v: 5 }); await ok(1, { a: 'rule', code: t5.c, id: 'win35Double', v: true });
  // only the owner: reset, hide, others' links
  for (const q of [{ a: 'reset', season: 1 }, { a: 'admin' }, { a: 'hide', id: store.allGames[0].id, v: true }, { a: 'link', id: m1.id }]) { await no(2, q); await no(8, q); }
  await store.addLink({ hash: await sha('a'.repeat(32)), player: null, admin: true, expires_at: new Date(Date.now() + 1e6).toISOString() });
  A((await no(20, { a: 'redeem', key: 'a'.repeat(32) })).needName); await no(1, { a: 'redeem', key: 'b'.repeat(32) }); A.equal((await ok(1, { a: 'redeem', key: 'a'.repeat(32) })).me.admin, true); await no(2, { a: 'redeem', key: 'a'.repeat(32) });
  const g0 = store.allGames[0].id; await ok(1, { a: 'hide', id: g0, v: true }); A.equal((await ok(1, { a: 'league' })).games, 6); await ok(1, { a: 'hide', id: g0, v: false }); A.equal((await ok(1, { a: 'league' })).games, 7);
  const rr = await Promise.all([ask(1, { a: 'reset', season: 1 }), ask(1, { a: 'reset', season: 1 })]); A.equal(rr.filter(r => r.ok).length, 1); A.equal((await ok(1, { a: 'league' })).games, 0); A.equal((await ok(2, { a: 'league', season: 1 })).games, 7); A.equal((await ok(2, { a: 'league' })).seasons.length, 2);
  // a second phone of the same person, also in the middle of a game
  const k = (await ok(1, { a: 'link' })).key, r2 = await ok(11, { a: 'redeem', key: k }); A.equal(r2.me.id, m1.id); A.equal(r2.me.admin, true); await no(12, { a: 'redeem', key: k });
  const t6 = await table({ 0: 1, 1: 2, 2: 3, 3: 4 }), v = await ok(11, { a: 'wait', code: t6.c, v: -1 }); A.equal(v.me, -1); A.equal(v.seats[0].mine, true); A(v.g.hand.hands.every(h => h.every(x => x === null)));
  await no(11, { a: 'join', code: t6.c, seat: 1, name: 'კაცი 1' }); A.equal((await ok(11, { a: 'join', code: t6.c, seat: 0, name: 'კაცი 1' })).me, 0); A.equal((await ok(1, { a: 'wait', code: t6.c, v: -1 })).me, -1);
  // the owner's list of names: only the owner changes it, others pick, a name goes to one phone
  for (const q of [{ a: 'add', name: 'x' }, { a: 'edit', id: 1, name: 'x' }, { a: 'unlink', id: 2 }, { a: 'drop', id: 2 }]) { await no(2, q); await no(30, q); }
  for (const n of ['ნუგზარი', 'ბადრი', 'გელა']) await ok(1, { a: 'add', name: n }); await no(1, { a: 'add', name: 'ბადრი ' }); await no(1, { a: 'add', name: '' });
  const fr = async i => (await ok(i, { a: 'me' })).free, idOf = async n => (await fr(30)).find(p => p.name === n).id; A.deepEqual((await fr(30)).map(p => p.name), ['ნუგზარი', 'ბადრი', 'გელა']);
  const nid = await idOf('ნუგზარი'), got = await Promise.all([31, 32, 33].map(i => ask(i, { a: 'pick', id: nid }))); A.equal(got.filter(r => r.me).length, 1);
  await ok(1, { a: 'edit', id: await idOf('ბადრი'), name: 'ბადრიკო' }); await no(1, { a: 'edit', id: await idOf('ბადრიკო'), name: 'გელა' }); A.equal((await ok(34, { a: 'name', name: 'ბადრიკო' })).me.name, 'ბადრიკო');
  A.equal((await ok(34, { a: 'pick', id: await idOf('გელა') })).me.name, 'გელა'); A.deepEqual(await fr(30), [], 'a name without results disappears with its only phone');
  await no(30, { a: 'pick', id: m1.id }); await no(1, { a: 'unlink', id: m1.id }); await no(1, { a: 'drop', id: m1.id });
  const two2 = (await ok(2, { a: 'me' })).me.id; await no(1, { a: 'drop', id: two2 }); await ok(1, { a: 'unlink', id: two2 }); A.equal((await ok(2, { a: 'me' })).me, null); A.equal((await ok(35, { a: 'pick', id: two2 })).me.name, 'კაცი 2');
  await ok(1, { a: 'drop', id: nid }); await ok(1, { a: 'unlink', id: two2 }); await ok(2, { a: 'pick', id: two2 });
  // the owner's page: tables, rules of new tables, marked mistakes
  for (const q of [{ a: 'close', table: t6.c }, { a: 'set', id: 'locked', v: true }, { a: 'admin' }]) { await no(2, q); await no(30, q); }
  await ok(3, { a: 'flag', code: t6.c, kind: 'other', move: -1, note: '<b>ცდა</b>' }); const P = await ok(1, { a: 'admin' }), room = P.rooms.find(r => r.code === t6.c), text = JSON.stringify(P);
  A.equal(P.flags[0].note, '<b>ცდა</b>'); A.equal(room.seats.length, 4); A(!/hash|deal|hands|token/.test(text)); A(!text.includes(await sha(tok(3))));
  await no(1, { a: 'set', id: 'target', v: 5 }); await no(1, { a: 'set', id: 'fiveRule', v: 'x' }); await no(1, { a: 'set', id: 'claim', v: 1 }); await ok(1, { a: 'set', id: 'fiveRule', v: 'strict' }); await ok(1, { a: 'set', id: 'claim', v: true }); await ok(1, { a: 'set', id: 'locked', v: true });
  const t8 = await table({ 0: 3, 1: 4 }, [2, 3]), v8 = await ok(3, { a: 'wait', code: t8.c, v: -1 }); A.equal(v8.rules.fiveRule, 'strict'); A.equal(v8.g.rules.fiveRule, 'strict'); A.equal(v8.claim, true); A.equal(v8.locked, true); await no(3, { a: 'rule', code: t8.c, id: 'fiveRule', v: 'off' });
  A.equal((await ok(3, { a: 'wait', code: t6.c, v: -1 })).rules.fiveRule, 'prefer', 'open tables keep their rules'); await ok(1, { a: 'close', table: t8.c }); A((await no(3, { a: 'wait', code: t8.c, v: 1 })).gone);
  for (const [i, x] of [['fiveRule', 'prefer'], ['claim', false], ['locked', false]]) await ok(1, { a: 'set', id: i, v: x });
  // the owner's own name can't be handed out by a link made from another account
  await no(3, { a: 'link', id: m1.id });
  // storage down for a moment: the result is not lost
  const t7 = await table({ 0: 1, 1: 2, 2: 3, 3: 4 }), real = store.addGame, ce = console.error; store.addGame = async () => { throw Error('down'); }; console.error = () => {}; await party(t7); await settled(t7); await ok(1, { a: 'next', code: t7.c }); store.addGame = real; console.error = ce; await settled(t7); A.equal(store.allGames.filter(g => g.code === t7.c).length, 1);
  console.log('league ok');
})().catch(e => { console.error(e); process.exit(1); });
