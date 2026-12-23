/* A shared table for four phones. Pure rules of the table: who sits where, who may do what, and what each phone may see.
   Runs on the server; needs engine.js and bot.js. Storage and the clock are passed in by the caller. */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./engine.js') : root.Domino, B = node ? require('./bot.js') : root.Bot;
  const clean = s => String(s || '').replace(/[<>&"'`\\\u0000-\u001f]/g, '').trim().slice(0, 14);
  const fail = m => { throw Object.assign(Error(m), { user: true }); };
  const copy = x => JSON.parse(JSON.stringify(x));

  // The rules a table may choose; the rest, such as 355 itself, is fixed, because results go to the standings.
  const OPEN_RULES = ['fiveRule', 'redealPartnerCounts', 'redealKeepsPoints', 'redealSameStarter', 'blockedExtraHand', 'win35Double', 'falsePassPenalty'];
  const ruleOk = (id, v) => id === 'claim' ? typeof v === 'boolean' : OPEN_RULES.includes(id) && (id === 'fiveRule' ? ['prefer', 'strict', 'off'].includes(v) : id === 'falsePassPenalty' ? [0, 50].includes(v) : typeof v === 'boolean');
  // `set` = what the owner has chosen for new tables: { rules, locked }.
  const create = (code, hash, set = {}) => ({ code, host: hash, seats: [null, null, null, null], rules: Object.fromEntries(Object.entries(set.rules || {}).filter(([k, v]) => k !== 'claim' && ruleOk(k, v))), claim: !!(set.rules && set.rules.claim), locked: !!set.locked, g: null, ev: [], n: 0 });
  // A new game: who sat down for it is fixed here, so leaving halfway does not dodge a loss.
  const begin = (r, rules) => { r.g = D.newGame(rules); r.gid = crypto.randomUUID(); r.roster = r.seats.map(s => s && !s.bot && s.pid || null); r.counted = false; };
  // The first time a game is won it goes to `results`, which the server empties into the standings.
  const count = r => { if (!r.g.over || !r.gid || r.counted) return; r.counted = true; (r.results = r.results || []).push({ id: r.gid, code: r.code, roster: r.roster, win: r.g.over.win, double: !!r.g.over.double, by35: !!r.g.over.by35 }); };
  const seatOf = (r, hash) => hash ? r.seats.findIndex(s => s && s.hash === hash) : -1;

  // Applies one request. Returns records to keep (finished hands, marked mistakes). Throws with .user for a refusal to show.
  function act(r, hash, q) {
    const me = seatOf(r, hash), host = r.host === hash, g = r.g, out = [];
    const rec = (kind, more) => out.push({ kind, data: { ...more, code: r.code, names: r.seats.map(s => s && s.name), claim: r.claim, handNo: g.handNo, rules: g.rules, before: g.hand.before, scores: g.scores,
      starter: g.hand.starter, must66: g.hand.must66, deal: g.hand.deal, log: copy(g.hand.log), over: g.hand.over } });
    const push = ev => { r.n++; r.ev.push({ n: r.n, ev }); r.ev = r.ev.slice(-12); count(r); if (ev.some(e => e.type === 'handEnd' || e.type === 'redeal')) rec('hand', {}); };
    const hostOnly = () => { if (!host) fail('ამას მხოლოდ მაგიდის გამხსნელი აკეთებს.'); };
    const seated = () => { if (me < 0) fail('ჯერ დაჯექი მაგიდასთან.'); if (!g) fail('თამაში ჯერ არ დაწყებულა.'); };
    const seat = () => { const s = Number(q.seat); if (![0, 1, 2, 3].includes(s)) fail('ასეთი ადგილი არ არის.'); return s; };
    switch (q.a) {
      case 'join': {
        const s = seat(), p = q.player; if (!p) fail('ჩაწერე სახელი.'); // set by the server, never by the phone
        const x = r.seats[s], was = r.seats.findIndex(y => y && (y.hash === hash || y.pid === p.id));
        if (x && !x.bot && was !== s) fail('ეს ადგილი დაკავებულია.');
        if (was >= 0 && was !== s) { if (g) fail('თამაშის დროს ადგილს ვერ შეიცვლი.'); r.seats[was] = null; }
        r.seats[s] = { name: p.name, hash, pid: p.id }; break;
      }
      case 'leave': if (me >= 0) r.seats[me] = g ? { name: 'ტვინი ' + (me + 1), bot: true } : null; break;
      case 'bot': { hostOnly(); const s = seat(); r.seats[s] = { name: 'ტვინი ' + (s + 1), bot: true }; break; }
      case 'free': { hostOnly(); r.seats[seat()] = null; break; }
      case 'start': hostOnly(); if (g) fail('თამაში უკვე მიდის.'); if (r.seats.some(s => !s)) fail('ოთხივე ადგილი უნდა შეივსოს.'); begin(r, r.rules); r.n++; break;
      case 'rule': {
        hostOnly();
        if (r.locked) fail('წესებს მხოლოდ ცხრილის პატრონი ცვლის.');
        if (!ruleOk(q.id, q.v)) fail('ასეთი წესი არ არის.');
        if (q.id === 'claim') { r.claim = q.v; break; }
        r.rules[q.id] = q.v; if (g) g.rules[q.id] = q.v; break;
      }
      case 'play': {
        seated(); if (!Array.isArray(q.t) || q.t.length !== 2) fail('ქვა ვერ წავიკითხე.');
        const h = g.hand; if (h.over || h.pending || h.turn !== me) fail('ახლა შენი სვლა არ არის.');
        const m = D.moves(g, me).find(x => D.same(x.t, q.t) && x.end === (q.end == null ? null : String(q.end)));
        if (!m || (m.why && !q.force)) fail('ეს ქვა აქ არ იდება.');
        const ev = D.play(g, me, m.t, m.end, { force: !!m.why, defer: r.claim });
        if (m.why) rec('flag', { what: 'forced', move: g.hand.log.length - 1, note: String(q.note || '').slice(0, 500), by: me });
        push(ev); break;
      }
      case 'claim': seated(); if (!g.hand.pending || g.hand.pending.seat !== me) fail('ახლა ქულას შენ არ ამბობ.'); push(D.claim(g, Math.max(0, Math.min(60, Number(q.said) || 0)))); break;
      case 'pass': seated(); if (g.hand.over || g.hand.pending || g.hand.turn !== me || !g.hand.placed.length) fail('ახლა შენი სვლა არ არის.'); push(D.pass(g, me)); break;
      case 'next': seated(); if (!g.hand.over) break; // somebody else has already pressed it
        if (g.over) begin(r, g.rules); else D.startHand(g); r.n++; break;
      case 'playOn': seated(); D.playOn(g); r.n++; break;
      case 'flag': seated(); rec('flag', { what: String(q.kind || '').slice(0, 20), move: Number(q.move), note: String(q.note || '').slice(0, 2000), expected: q.expected == null ? null : Number(q.expected), by: me }); break;
      default: fail('ასეთი მოქმედება არ არის.');
    }
    return out;
  }
  const botTurn = r => !!(r.g && !r.g.hand.over && !r.g.hand.pending && r.seats[r.g.hand.turn] && r.seats[r.g.hand.turn].bot);
  function botMove(r) {
    const g = r.g, s = g.hand.turn, m = B.choose(g, s, { worlds: 400, ms: 250 }), ev = m ? D.play(g, s, m.t, m.end) : D.pass(g, s), out = [];
    r.n++; r.ev.push({ n: r.n, ev }); r.ev = r.ev.slice(-12); count(r);
    if (ev.some(e => e.type === 'handEnd' || e.type === 'redeal')) out.push({ kind: 'hand', data: { code: r.code, names: r.seats.map(x => x && x.name), claim: r.claim, handNo: g.handNo, rules: g.rules, before: g.hand.before, scores: g.scores,
      starter: g.hand.starter, must66: g.hand.must66, deal: g.hand.deal, log: copy(g.hand.log), over: g.hand.over } });
    return out;
  }
  // The only thing that ever leaves the server: other players' tiles are blanks until the hand is over.
  function view(r, hash, since, pid) {
    const me = seatOf(r, hash), v = { code: r.code, me, host: r.host === hash, locked: !!r.locked, claim: r.claim, rules: { ...D.DEFAULTS, ...r.rules }, n: r.n, seats: r.seats.map(s => s && { name: s.name, bot: !!s.bot, ...(pid && s.pid === pid && s.hash !== hash ? { mine: true } : {}) }), g: null, ev: [] };
    if (!r.g) return v;
    const g = copy(r.g), h = g.hand, open = h.over && (h.over.kind === 'out' || h.over.kind === 'blocked');
    delete h.deal;
    if (!open) h.hands = h.hands.map((x, s) => s === me ? x : x.map(() => null));
    if (h.pending) { h.pending = { seat: h.pending.seat }; const l = h.log[h.log.length - 1]; delete l.pts; delete l.sum; }
    v.g = g; if (since != null) v.ev = r.ev.filter(e => e.n > since);
    return v;
  }
  const api = { create, act, view, seatOf, botTurn, botMove, clean, ruleOk };
  if (node) module.exports = api; else root.Room = api;
})(globalThis);
