/* Requests in, answers out. `store` = { get(code), put(code, v, state) -> true if v was still current, add(code, state) -> false if taken, log(rows), tidy() -> false when too many tables are open }. */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, Room = node ? require('./room.js') : root.Room;
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  const sha = async t => t ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t))))].map(b => b.toString(16).padStart(2, '0')).join('') : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const HOLD = 20000, TICK = 700, BOT_WAIT = 1300;

  async function handle(q, store) {
    const token = typeof q.token === 'string' && /^[0-9a-f]{32}$/.test(q.token) ? q.token : null, hash = await sha(token);
    if (q.a === 'log') { // mistakes marked and hands played alone on this page
      if (!['flags', 'hands'].includes(q.col)) return { error: 'ვერ შევინახე.' };
      await store.log([{ kind: q.col === 'flags' ? 'flag' : 'hand', code: null, data: q.data }]); return { ok: true };
    }
    if (!token) return { error: 'გვერდი განაახლე.' };
    if (q.a === 'create') {
      if (!await store.tidy()) return { error: 'ახლა ძალიან ბევრი მაგიდაა გახსნილი, სცადე მოგვიანებით.' };
      for (let i = 0; i < 5; i++) { const code = [...bytes(6)].map(b => ABC[b % 32]).join(''), r = Room.create(code, hash); if (await store.add(code, r)) return { v: 1, ...Room.view(r, hash) }; }
      return { error: 'მაგიდა ვერ გაიხსნა, სცადე თავიდან.' };
    }
    const code = String(q.code || '').toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(code)) return { error: 'მაგიდის კოდი არასწორია.', gone: true };
    if (q.a === 'wait') { // answers when something has changed, or after a while with nothing
      const t0 = Date.now();
      for (;;) {
        let row = await store.get(code); if (!row) return { error: 'ეს მაგიდა ვერ ვიპოვე.', gone: true };
        if (Room.botTurn(row.state) && Date.now() - row.at > BOT_WAIT) {
          const rows = Room.botMove(row.state); if (await store.put(code, row.v, row.state)) { row = { ...row, v: row.v + 1 }; if (rows.length) await store.log(rows); } else continue;
        }
        if (row.v !== q.v) return { v: row.v, ...Room.view(row.state, hash, q.n) };
        if (Date.now() - t0 > HOLD) return { same: true };
        await sleep(TICK);
      }
    }
    for (let i = 0; i < 4; i++) {
      const row = await store.get(code); if (!row) return { error: 'ეს მაგიდა ვერ ვიპოვე.', gone: true };
      let rows; try { rows = Room.act(row.state, hash, q, rng); } catch (e) { if (e.user) return { error: e.message }; throw e; }
      if (await store.put(code, row.v, row.state)) { if (rows.length) await store.log(rows); return { v: row.v + 1, ...Room.view(row.state, hash, q.n) }; }
    }
    return { error: 'ვერ გაიგზავნა, სცადე თავიდან.' };
  }
  if (node) module.exports = { handle }; else root.Server = { handle };
})(globalThis);
