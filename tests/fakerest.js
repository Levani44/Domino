// Just enough of Supabase's REST interface (port 8125) to run the real function locally; see README.
const http = require('http'), now = () => new Date().toISOString(), T = { domino_rooms: [], domino_log: [], domino_players: [], domino_devices: [], domino_links: [], domino_seasons: [{ n: 1, started_at: now() }], domino_games: [], domino_settings: [], domino_voice: [] };
const uniq = { domino_rooms: ['code'], domino_players: ['name_key'], domino_devices: ['hash'], domino_links: ['hash'], domino_seasons: ['n'], domino_games: ['id'], domino_log: [], domino_settings: ['key'], domino_voice: [] };
const fresh = { domino_rooms: () => ({ v: 1, created_at: now(), updated_at: now() }), domino_players: () => ({ id: ++ids, admin: false, claimed: false, created_at: now() }), domino_games: () => ({ hidden: false, ended_at: now() }), domino_seasons: () => ({ started_at: now() }), domino_log: () => ({ id: ++ids, created_at: now() }), domino_voice: () => ({ id: ++ids, created_at: now() }) };
let ids = 0;
http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const u = new URL(q.url, 'http://x'), t = u.pathname.split('/').pop(), rows = T[t], p = u.searchParams, body = b ? JSON.parse(b) : null, min = /minimal/.test(q.headers.prefer || '');
  const out = (s, x) => { r.statusCode = s; r.end(x === undefined || min ? '' : JSON.stringify(x)); };
  const hit = rows.filter(x => [...p].every(([k, v]) => { if (['select', 'order', 'limit', 'offset'].includes(k)) return true; const [, op, val] = /^(\w+)\.(.*)$/.exec(v); return op === 'cs' ? JSON.parse(val).every(y => x[k].includes(y)) : op === 'eq' || op === 'is' ? String(x[k]) === val : op === 'gt' ? x[k] > (typeof x[k] === 'number' ? +val : val) : x[k] < val; }));
  const clash = (x, self) => uniq[t].some(k => rows.some(y => y !== self && y[k] === x[k]));
  if (q.method === 'POST') { const add = [].concat(body); if (/merge/.test(q.headers.prefer || '')) T[t] = rows.filter(y => !add.some(x => x.key === y.key)); const rows2 = T[t]; if (rows2 === rows && add.some(x => clash(x))) return out(409, { code: '23505' }); const made = add.map(x => ({ ...(fresh[t] ? fresh[t]() : {}), ...x })); rows2.push(...made); return out(201, made); }
  if (q.method === 'PATCH') { for (const x of hit) { if (clash({ ...x, ...body }, x)) return out(409, { code: '23505' }); Object.assign(x, body); } return min ? out(204) : out(200, hit); }
  if (q.method === 'DELETE') { T[t] = rows.filter(x => !hit.includes(x)); return min ? out(204) : out(200, hit); }
  const [k, d] = (p.get('order') || '').split(',')[0].split('.'); let list = hit.slice(); if (k) list.sort((a, c) => (a[k] > c[k] ? 1 : a[k] < c[k] ? -1 : 0) * (d === 'desc' ? -1 : 1));
  if (t === 'domino_devices') list = list.map(x => ({ p: T.domino_players.find(y => y.id === x.player) }));
  if (t === 'domino_voice') list = list.map(x => ({ ...x, from: x.from_seat }));
  const sel = (p.get('select') || '').split(',').filter(c => /->/.test(c)).map(c => { const [as, path] = c.split(/:(.*)/); return [as, path.split(/->>?/)]; });
  if (sel.length) list = list.map(x => ({ ...x, ...Object.fromEntries(sel.map(([as, path]) => [as, path.reduce((v, k) => v == null ? null : v[k] === undefined ? null : v[k], x)])) }));
  const o = +(p.get('offset') || 0); out(200, list.slice(o, o + Math.min(1000, +(p.get('limit') || 1000)))); }); }).listen(8125);
