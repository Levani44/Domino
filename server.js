/* Requests in, answers out. `store` = { get(code), put(code, v, state) -> true if v was still current, add(code, state) -> false if taken, log(rows), tidy() -> false when too many tables are open }. */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, Room = node ? require('./room.js') : root.Room, People = node ? require('./people.js') : root.People;
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const sha = async t => t ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t))))].map(b => b.toString(16).padStart(2, '0')).join('') : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const HOLD = 20000, TICK = 700, BOT_WAIT = 1300;

  // Finished games go to the standings. Kept in the table's state until that has worked; the same game twice is ignored.
  async function settle(code, row, store) {
    try { for (const g of row.state.results) await store.addGame(g); } catch (e) { console.error(e); return; }
    row.state.results = []; await store.put(code, row.v, row.state);
  }

  async function handle(q, store) {
    const token = typeof q.token === 'string' && /^[0-9a-f]{32}$/.test(q.token) ? q.token : null, hash = await sha(token);
    if (q.a === 'log') { // mistakes marked and hands played alone on this page
      if (!['flags', 'hands'].includes(q.col)) return { error: 'ვერ შევინახე.' };
      if (await store.manyLogs()) return { error: 'ვერ შევინახე.' };
      await store.log([{ kind: q.col === 'flags' ? 'flag' : 'hand', code: null, data: q.data }]); return { ok: true };
    }
    if (!token) return { error: 'გვერდი განაახლე.' };
    if (People.ACTIONS.includes(q.a)) return People.handle(q, store, hash, sha);
    if (q.a === 'create') {
      if (!await store.tidy()) return { error: 'ახლა ძალიან ბევრი მაგიდაა გახსნილი, სცადე მოგვიანებით.' };
      const set = await store.setting('tables');
      for (let i = 0; i < 5; i++) { const code = [...bytes(6)].map(b => ABC[b % 32]).join(''), r = Room.create(code, hash, set || {}); if (await store.add(code, r)) return { v: 1, ...Room.view(r, hash) }; }
      return { error: 'მაგიდა ვერ გაიხსნა, სცადე თავიდან.' };
    }
    const code = String(q.code || '').toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(code)) return { error: 'მაგიდის კოდი არასწორია.', gone: true };
    if (q.a === 'wait') { // answers when something has changed, or after a while with nothing
      const t0 = Date.now(), me = await store.player(hash), pid = me && me.id;
      let heard = Number.isInteger(q.heard) ? q.heard : null; if (heard !== null && heard < 0) { heard = await store.lastVoice(code); q.v = null; } // a new phone starts from now
      const post = async state => { if (heard === null) return {}; const s = Room.seatOf(state, hash), voice = s < 0 ? [] : await store.voice(code, s, heard); return { heard: voice.length ? voice[voice.length - 1].id : heard, voice: voice.map(({ from, data }) => ({ from, data })) }; };
      for (;;) {
        let row = await store.get(code); if (!row) return { error: 'ეს მაგიდა ვერ ვიპოვე.', gone: true };
        if (row.state.results && row.state.results.length) { await settle(code, row, store); row = await store.get(code) || row; }
        if (Room.botTurn(row.state) && Date.now() - row.at > BOT_WAIT) {
          const rows = Room.botMove(row.state); if (await store.put(code, row.v, row.state)) { row = { ...row, v: row.v + 1 }; if (rows.length) await store.log(rows); } else continue;
        }
        const v = await post(row.state);
        if (row.v !== q.v) return { v: row.v, ...Room.view(row.state, hash, q.n, pid), ...v };
        if ((v.voice && v.voice.length) || Date.now() - t0 > HOLD) return { same: true, ...v };
        await sleep(TICK);
      }
    }
    if (q.a === 'voice') { // helps two phones find each other; what is said never comes here
      const row = await store.get(code), from = row ? Room.seatOf(row.state, hash) : -1; if (from < 0) return { error: 'ჯერ დაჯექი მაგიდასთან.' };
      const rows = (Array.isArray(q.msgs) ? q.msgs : []).slice(0, 3).filter(m => m && [0, 1, 2, 3].includes(m.to) && m.to !== from && m.data && JSON.stringify(m.data).length < 12000).map(m => ({ code, from, to: m.to, data: m.data }));
      if (rows.length) { if (await store.manyVoice(code)) return { error: 'ცოტა ხანში სცადე.' }; await store.addVoice(rows); } return { ok: true };
    }
    delete q.player;
    if (q.a === 'join') { const r = await People.named(store, hash, q.name); if (r.error) return r; q.player = r.player; }
    for (let i = 0; i < 4; i++) {
      const row = await store.get(code); if (!row) return { error: 'ეს მაგიდა ვერ ვიპოვე.', gone: true };
      let rows; try { rows = Room.act(row.state, hash, q); } catch (e) { if (e.user) return { error: e.message }; throw e; }
      if (await store.put(code, row.v, row.state)) { if (rows.length) await store.log(rows); return { v: row.v + 1, ...Room.view(row.state, hash, q.n, q.player && q.player.id) }; }
    }
    return { error: 'ვერ გაიგზავნა, სცადე თავიდან.' };
  }
  if (node) module.exports = { handle }; else root.Server = { handle };
})(globalThis);
