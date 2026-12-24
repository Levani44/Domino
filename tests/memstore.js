// The server's storage, in memory, for trying things out without Supabase. Same behaviour as supabase/functions/domino/index.ts.
module.exports = () => {
  const rooms = new Map(), log = [], players = [], devices = new Map(), links = new Map(), seasons = [{ n: 1, started_at: new Date().toISOString() }], games = [], cp = x => JSON.parse(JSON.stringify(x));
  let id = 0; const voice = []; const settings = new Map();
  return { tables: rooms, logs: log, links, allGames: games,
    get: async c => { const r = rooms.get(c); return r ? { v: r.v, at: r.at, state: JSON.parse(r.s) } : null; },
    put: async (c, v, s) => { const r = rooms.get(c); if (!r || r.v !== v) return false; rooms.set(c, { v: v + 1, at: Date.now(), s: JSON.stringify(s) }); return true; },
    add: async (c, s) => { if (rooms.has(c)) return false; rooms.set(c, { v: 1, at: Date.now(), s: JSON.stringify(s) }); return true; },
    log: async r => { log.push(...cp(r)); }, tidy: async () => true, manyLogs: async () => false, manyNew: async () => false,
    player: async h => { const p = players.find(x => x.id === devices.get(h)); return p ? { id: p.id, name: p.name, admin: p.admin } : null; },
    addPlayer: async (name, key, claimed) => { if (players.some(p => p.name_key === key)) return null; const p = { id: ++id, name, name_key: key, admin: false, claimed: !!claimed }; players.push(p); return { id: p.id, name, admin: false }; },
    delPlayer: async i => { players.splice(players.findIndex(p => p.id === i), 1); for (const [h, p] of devices) if (p === i) devices.delete(h); },
    claim: async i => { const p = players.find(p => p.id === i); if (!p || p.claimed) return false; p.claimed = true; return true; }, unlink: async i => { for (const [h, p] of devices) if (p === i) devices.delete(h); players.find(p => p.id === i).claimed = false; },
    hasGames: async i => games.some(g => g.roster.includes(i)), devices: async i => [...devices.values()].filter(p => p === i).length,
    addDevice: async (h, p) => { if (devices.has(h)) return false; devices.set(h, p); return true; }, moveDevice: async (h, p) => { devices.set(h, p); },
    rename: async (i, name, key) => { if (players.some(p => p.name_key === key && p.id !== i)) return false; Object.assign(players.find(p => p.id === i), { name, name_key: key }); return true; },
    setAdmin: async i => { players.find(p => p.id === i).admin = true; },
    addLink: async l => { links.set(l.hash, l); }, peekLink: async h => { const l = links.get(h); return l && l.expires_at > new Date().toISOString() ? l : null; },
    takeLink: async h => { const l = links.get(h); links.delete(h); return l || null; },
    players: async () => cp(players), seasons: async () => cp(seasons), addSeason: async n => { if (seasons.some(s => s.n === n)) return false; seasons.push({ n, started_at: new Date().toISOString() }); return true; },
    rooms: async () => [...rooms].map(([code, r]) => { const s = JSON.parse(r.s); return { code, updated_at: new Date(r.at).toISOString(), seats: s.seats, scores: s.g && s.g.scores, hand: s.g && s.g.handNo }; }).reverse(), delRoom: async c => { rooms.delete(c); },
    flags: async () => log.filter(l => l.kind === 'flag').map((l, i) => ({ id: i, created_at: new Date().toISOString(), code: l.code || null, note: l.data.note, what: l.data.what, kind2: l.data.kind, expected: l.data.expected, names: l.data.names, by: l.data.by })).reverse(),
    lastVoice: async c => voice.filter(x => x.code === c).reduce((n, x) => Math.max(n, x.id), 0), voice: async (c, s, a) => cp(voice.filter(x => x.code === c && x.to === s && x.id > a)), manyVoice: async c => voice.filter(x => x.code === c).length >= 200, addVoice: async r => { for (const x of r) voice.push({ id: ++id, ...cp(x) }); },
    setting: async k => cp(settings.get(k) || null), saveSetting: async (k, v) => { settings.set(k, cp(v)); },
    addGame: async g => { if (!games.some(x => x.id === g.id)) games.push({ ...cp(g), hidden: false, season: seasons[seasons.length - 1].n, ended_at: new Date().toISOString() }); },
    games: async n => cp(games.filter(g => g.season === n)), recent: async () => cp(games.slice(-50).reverse()), hideGame: async (i, v) => { const g = games.find(x => x.id === i); if (g) g.hidden = v; } };
};
