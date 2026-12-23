/* Who plays (one name per person, on as many devices as they like) and the standings.
   `store` adds: player(hash), addPlayer(name, key, claimed) -> player | null when the name is taken, claim(id) -> true for one caller only, unlink(id), hasGames(id), devices(id) -> how many phones, delPlayer(id), addDevice(hash, pid) -> false if known,
   moveDevice(hash, pid), rename(id, name, key) -> false when taken, setAdmin(id), addLink(row), peekLink(hash), takeLink(hash) -> row | null (one use), manyNew(),
   rooms(), delRoom(code), flags(), setting(key), saveSetting(key, value), players(), games(season), recent(), hideGame(id, hidden), seasons(), addSeason(n) -> false if it exists. */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, Room = node ? require('./room.js') : root.Room;
  const err = (error, more) => ({ error, ...more });
  const nameKey = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const secret = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const TAKEN = 'ეს სახელი უკვე არის. თუ ის შენ ხარ, სიიდან აირჩიე. თუ სიაში აღარ არის, ცხრილის პატრონს სთხოვე, გაათავისუფლოს.';

  const free = async store => (await store.players()).filter(p => !p.claimed && !p.admin).map(p => ({ id: p.id, name: p.name }));
  // Nobody uses that name any more: kept when it has results, otherwise gone.
  async function left(store, id) { const p = (await store.players()).find(x => x.id === id); if (!p || p.admin || await store.devices(id)) return; if (await store.hasGames(id)) await store.unlink(id); else await store.delPlayer(id); }
  // "That's me": a name from the list that no phone uses yet.
  async function take(store, hash, me, id) {
    if (me && me.admin) return err('შენ უკვე გაქვს სახელი. მისი შეცვლა ზემოთ შეგიძლია.');
    if (!(await free(store)).some(p => p.id === id) || !await store.claim(id)) return err('ეს სახელი უკვე აირჩიეს.');
    if (!await store.addDevice(hash, id)) { await store.moveDevice(hash, id); if (me) await left(store, me.id); }
    return { player: await store.player(hash) };
  }

  // The person behind a phone. A new name on a known phone renames the person, results stay with them.
  async function named(store, hash, raw) {
    const name = Room.clean(raw), p = await store.player(hash);
    if (!name) return p ? { player: p } : err('ჩაწერე სახელი.');
    if (p && p.name === name) return { player: p };
    const key = nameKey(name); if (/^ტვინი/.test(key)) return err('ეს სახელი ტვინისთვისაა, სხვა აირჩიე.');
    const listed = (await free(store)).find(x => nameKey(x.name) === key); if (listed && !(p && p.admin)) return take(store, hash, p, listed.id);
    if (p) return await store.rename(p.id, name, key) ? { player: { ...p, name }, renamed: true } : err(TAKEN);
    if (await store.manyNew()) return err('ახლა ძალიან ბევრი ახალი მოთამაშე დაემატა, სცადე მოგვიანებით.');
    const n = await store.addPlayer(name, key, true); if (!n) { const again = await store.player(hash); return again && again.name === name ? { player: again } : err(TAKEN); }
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
      case 'me': return { me: mine(me), free: await free(store) };
      case 'pick': {
        const id = Number(q.id); if (me && me.id === id) return { me: mine(me) };
        const r = await take(store, hash, me, id); return r.error ? r : { me: mine(r.player) };
      }
      case 'add': { // the owner enters the regular players in advance
        if (!me || !me.admin) return adminOnly(); const name = Room.clean(q.name), key = nameKey(name); if (!name) return err('ჩაწერე სახელი.'); if (/^ტვინი/.test(key)) return err('ეს სახელი ტვინისთვისაა, სხვა აირჩიე.');
        return await store.addPlayer(name, key, false) ? { ok: true } : err('ასეთი სახელი სიაში უკვე არის.');
      }
      case 'edit': { if (!me || !me.admin) return adminOnly(); const name = Room.clean(q.name), key = nameKey(name), id = Number(q.id); if (!name) return err('ჩაწერე სახელი.'); if (/^ტვინი/.test(key)) return err('ეს სახელი ტვინისთვისაა, სხვა აირჩიე.');
        if (!(await store.players()).some(p => p.id === id)) return err('ასეთი მოთამაშე არ არის.'); return await store.rename(id, name, key) ? { ok: true } : err('ასეთი სახელი სიაში უკვე არის.'); }
      case 'unlink': case 'drop': { if (!me || !me.admin) return adminOnly(); const p = (await store.players()).find(x => x.id === Number(q.id)); if (!p) return err('ასეთი მოთამაშე არ არის.'); if (p.admin) return err('საკუთარ თავს ვერ მოხსნი.');
        if (q.a === 'unlink') { await store.unlink(p.id); return { ok: true }; }
        if (await store.hasGames(p.id)) return err('ამ მოთამაშეს შედეგები აქვს, ამიტომ ვერ წაიშლება.'); await store.delPlayer(p.id); return { ok: true }; }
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
        if (l.player != null) { if (me) { await store.moveDevice(hash, l.player); if (me.id !== l.player) await left(store, me.id); } else await store.addDevice(hash, l.player); } else if (l.admin) await store.setAdmin(p.id);
        return { me: mine(await store.player(hash)) };
      }
      case 'league': {
        const seasons = await store.seasons(), last = seasons[seasons.length - 1].n, n = seasons.some(s => s.n === q.season) ? q.season : last;
        const [games, people] = await Promise.all([store.games(n), store.players()]), t = table(games, q.bots === true);
        return { me: mine(me), season: n, seasons: seasons.map((s, i) => ({ n: s.n, from: s.started_at, to: seasons[i + 1] ? seasons[i + 1].started_at : null })),
          games: t.n, withBots: games.filter(g => !g.hidden && g.roster.some(x => x == null)).length, vs: t.vs, mate: t.mate, players: people.filter(x => t.p[x.id]).map(x => ({ id: x.id, name: x.name, ...t.p[x.id] })) };
      }
      case 'reset': { if (!me || !me.admin) return adminOnly(); const s = await store.seasons(), last = s[s.length - 1].n; if (q.season !== last) return err('ცხრილი უკვე განულებულია.'); return await store.addSeason(last + 1) ? { ok: true } : err('ცხრილი უკვე განულებულია.'); }
      case 'admin': { // everything the owner's page shows; no tiles, tokens or table secrets in it
        if (!me || !me.admin) return adminOnly();
        const [games, people, rooms, flags, set, seasons] = await Promise.all([store.recent(), store.players(), store.rooms(), store.flags(), store.setting('tables'), store.seasons()]), nm = id => (people.find(x => x.id === id) || { name: 'ტვინი' }).name;
        return { games: games.map(g => ({ id: g.id, at: g.ended_at, win: g.win, hidden: g.hidden, names: g.roster.map(nm) })), players: people.map(x => ({ id: x.id, name: x.name, admin: !!x.admin, claimed: !!x.claimed })),
          rooms: rooms.map(r => ({ code: r.code, at: r.updated_at, seats: r.seats.map(s => s && { name: s.name, bot: !!s.bot }), scores: r.scores, hand: r.hand })), flags: flags.map(f => ({ id: f.id, at: f.created_at, code: f.code, note: f.note, what: f.what || f.kind2, expected: f.expected, by: f.names && f.names[f.by] || null })),
          set: { rules: (set && set.rules) || {}, locked: !!(set && set.locked) }, season: seasons[seasons.length - 1].n, since: seasons[seasons.length - 1].started_at };
      }
      case 'close': if (!me || !me.admin) return adminOnly(); if (!/^[A-Z2-9]{6}$/.test(String(q.table))) return err('ასეთი მაგიდა არ არის.'); await store.delRoom(q.table); return { ok: true };
      case 'set': { // rules for tables opened from now on
        if (!me || !me.admin) return adminOnly(); const set = (await store.setting('tables')) || {}, rules = { ...set.rules };
        if (q.id === 'locked') set.locked = !!q.v; else if (Room.ruleOk(q.id, q.v)) rules[q.id] = q.v; else return err('ასეთი წესი არ არის.');
        await store.saveSetting('tables', { rules, locked: !!set.locked }); return { ok: true };
      }
      case 'hide': if (!me || !me.admin) return adminOnly(); if (!/^[0-9a-f-]{36}$/.test(String(q.id))) return err('ასეთი თამაში არ არის.'); await store.hideGame(q.id, !!q.v); return { ok: true };
    }
  }
  const api = { named, table, handle, ACTIONS: ['me', 'name', 'link', 'redeem', 'league', 'reset', 'admin', 'hide', 'pick', 'add', 'edit', 'unlink', 'drop', 'close', 'set'] };
  if (node) module.exports = api; else root.People = api;
})(globalThis);
