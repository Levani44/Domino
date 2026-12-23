/* Who plays (one name per person, on as many devices as they like) and the standings.
   `store` adds: player(hash), addPlayer(name, key) -> player | null when the name is taken, delPlayer(id), addDevice(hash, pid) -> false if known,
   moveDevice(hash, pid), rename(id, name, key) -> false when taken, setAdmin(id), addLink(row), peekLink(hash), takeLink(hash) -> row | null (one use), manyNew(),
   players(), games(season), recent(), hideGame(id, hidden), seasons(), addSeason(n) -> false if it exists. */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, Room = node ? require('./room.js') : root.Room;
  const err = (error, more) => ({ error, ...more });
  const nameKey = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const secret = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const TAKEN = 'ეს სახელი უკვე სხვას აქვს. თუ ის შენ ხარ, ძველ ტელეფონში „ჩემი სახელი“ გახსენი და აქეთ ბმული გამოგზავნე.';

  // The person behind a phone. A new name on a known phone renames the person, results stay with them.
  async function named(store, hash, raw) {
    const name = Room.clean(raw), p = await store.player(hash);
    if (!name) return p ? { player: p } : err('ჩაწერე სახელი.');
    if (p && p.name === name) return { player: p };
    const key = nameKey(name); if (/^ტვინი/.test(key)) return err('ეს სახელი ტვინისთვისაა, სხვა აირჩიე.');
    if (p) return await store.rename(p.id, name, key) ? { player: { ...p, name }, renamed: true } : err(TAKEN);
    if (await store.manyNew()) return err('ახლა ძალიან ბევრი ახალი მოთამაშე დაემატა, სცადე მოგვიანებით.');
    const n = await store.addPlayer(name, key); if (!n) { const again = await store.player(hash); return again && again.name === name ? { player: again } : err(TAKEN); }
    if (!await store.addDevice(hash, n.id)) { await store.delPlayer(n.id); return { player: await store.player(hash) }; }
    return { player: n };
  }

  // Wins and losses, each against each and each with each. Nothing about single hands or moves.
  function table(games, bots) {
    const p = {}, vs = {}, mate = {}, at = id => p[id] = p[id] || { w: 0, l: 0 }, two = (o, a, b) => { const k = a + '-' + b; return o[k] = o[k] || [0, 0]; };
    let n = 0;
    for (const g of games) {
      if (g.hidden || (!bots && g.roster.some(x => x == null)) || g.roster.every(x => x == null)) continue; n++;
      g.roster.forEach((a, s) => {
        if (a == null) return; const lost = s % 2 === g.win ? 0 : 1; at(a)[lost ? 'l' : 'w']++;
        const m = g.roster[(s + 2) % 4]; if (m != null) two(mate, a, m)[lost]++;
        for (const o of [g.roster[(s + 1) % 4], g.roster[(s + 3) % 4]]) if (o != null) two(vs, a, o)[lost]++;
      });
    }
    return { n, p, vs, mate };
  }

  async function handle(q, store, hash, sha) {
    const me = await store.player(hash), mine = p => p ? { id: p.id, name: p.name, admin: !!p.admin } : null, adminOnly = () => err('ეს მხოლოდ ლიგის პატრონს შეუძლია.');
    switch (q.a) {
      case 'me': return { me: mine(me) };
      case 'name': { const r = await named(store, hash, q.name); return r.error ? r : { me: mine(r.player) }; }
      case 'link': { // one use, one day: joins another phone to the same person
        const id = q.id == null ? me && me.id : Number(q.id); if (!id) return err('ჯერ სახელი ჩაწერე.');
        if (!me || (id !== me.id && !me.admin)) return adminOnly();
        const all = await store.players(), who = all.find(x => x.id === id); if (!who) return err('ასეთი მოთამაშე არ არის.');
        if (who.admin && id !== me.id) return adminOnly();
        const key = secret(); await store.addLink({ hash: await sha(key), player: id, admin: false, expires_at: new Date(Date.now() + 864e5).toISOString() }); return { key, name: who.name };
      }
      case 'redeem': {
        if (!/^[0-9a-f]{32}$/.test(String(q.key))) return err('ბმული არასწორია.');
        let p = me; const h = await sha(q.key), l = await store.peekLink(h); if (!l) return err('ეს ბმული უკვე გამოყენებულია ან ვადა გაუვიდა.');
        if (l.player == null && !me) { const r = await named(store, hash, q.name); if (r.error) return { ...r, needName: true }; p = r.player; }
        if (!await store.takeLink(h)) return err('ეს ბმული უკვე გამოყენებულია ან ვადა გაუვიდა.');
        if (l.player != null) { if (me) await store.moveDevice(hash, l.player); else await store.addDevice(hash, l.player); } else if (l.admin) await store.setAdmin(p.id);
        return { me: mine(await store.player(hash)) };
      }
      case 'league': {
        const seasons = await store.seasons(), last = seasons[seasons.length - 1].n, n = seasons.some(s => s.n === q.season) ? q.season : last;
        const [games, people] = await Promise.all([store.games(n), store.players()]), t = table(games, q.bots === true);
        return { me: mine(me), season: n, seasons: seasons.map((s, i) => ({ n: s.n, from: s.started_at, to: seasons[i + 1] ? seasons[i + 1].started_at : null })),
          games: t.n, withBots: games.filter(g => !g.hidden && g.roster.some(x => x == null)).length, vs: t.vs, mate: t.mate, players: people.filter(x => t.p[x.id]).map(x => ({ id: x.id, name: x.name, ...t.p[x.id] })) };
      }
      case 'reset': { if (!me || !me.admin) return adminOnly(); const s = await store.seasons(), last = s[s.length - 1].n; if (q.season !== last) return err('ცხრილი უკვე განულებულია.'); return await store.addSeason(last + 1) ? { ok: true } : err('ცხრილი უკვე განულებულია.'); }
      case 'admin': { if (!me || !me.admin) return adminOnly(); const [games, people] = await Promise.all([store.recent(), store.players()]), nm = id => (people.find(x => x.id === id) || { name: 'ტვინი' }).name;
        return { games: games.map(g => ({ id: g.id, at: g.ended_at, win: g.win, hidden: g.hidden, names: g.roster.map(nm) })), players: people.map(x => ({ id: x.id, name: x.name, admin: !!x.admin })) }; }
      case 'hide': if (!me || !me.admin) return adminOnly(); if (!/^[0-9a-f-]{36}$/.test(String(q.id))) return err('ასეთი თამაში არ არის.'); await store.hideGame(q.id, !!q.v); return { ok: true };
    }
  }
  const api = { named, table, handle, ACTIONS: ['me', 'name', 'link', 'redeem', 'league', 'reset', 'admin', 'hide'] };
  if (node) module.exports = api; else root.People = api;
})(globalThis);
