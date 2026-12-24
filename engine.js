/* Domino rules engine: no screen code. State is plain JSON, so a hand can be replayed from deal + log.
   Seats 0..3 go clockwise. Teams: 0 = seats 0,2; 1 = seats 1,3. */
(function (root) {
  const VERSION = 2;
  // Everything a household may play differently lives here.
  const DEFAULTS = {
    target: 355,
    doubleLossBelow: 205,      // loser under this = double loss
    openingScores: 'double',   // first tile of a hand: 'double' = only 5:5 (10 points), 'never', 'always'
    fiveRule: 'prefer',        // 5:x (x<5) may not go on an outer 5: 'prefer' = while 5:5 has a free arm, 'strict' = never, 'off'
    redealDoubles: 5,          // this many doubles (or more) in one dealt hand: everybody returns the tiles, new deal; 0 = off
    redealSameStarter: true,   // after a "moreva" the same player starts
    redealKeepsPoints: false,  // 5:5 opened, then "moreva": do its 10 points stay?
    redealPartnerCounts: false,// true = no redeal when the starter's partner holds the number
    blockedExtraHand: true,    // target reached in a blocked hand: play on
    falsePassPenalty: 0,
    win35: true,               // 35 points with one tile win the whole game
    win35Double: false,        // ... and count as a double loss when the losers are under doubleLossBelow
  };
  const team = s => s % 2;
  const pips = t => t[0] + t[1];
  const same = (a, b) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
  const up5 = n => Math.ceil(n / 5) * 5;
  const has = (t, v) => t[0] === v || t[1] === v;

  function fullSet() { const s = []; for (let a = 6; a >= 0; a--) for (let b = a; b >= 0; b--) s.push([a, b]); return s; }
  // A whole number below n, each equally likely, from the system's cryptographic randomness. Values that would favour some numbers are thrown away.
  function below(n) {
    const box = new Uint32Array(1), top = Math.floor(4294967296 / n) * n;
    do crypto.getRandomValues(box); while (box[0] >= top);
    return box[0] % n;
  }
  // Every one of the possible deals is equally likely, and the first one is always used. `rng` is for repeatable tests only.
  function deal(rng) {
    const s = fullSet();
    for (let i = s.length - 1; i > 0; i--) { const j = rng ? Math.floor(rng() * (i + 1)) : below(i + 1); [s[i], s[j]] = [s[j], s[i]]; }
    return [0, 1, 2, 3].map(k => s.slice(k * 7, k * 7 + 7).sort((x, y) => y[0] - x[0] || y[1] - x[1]));
  }

  function newGame(rules, rng) {
    const g = { v: VERSION, rules: { ...DEFAULTS, ...rules }, scores: [0, 0], handNo: 0, nextStarter: null, hand: null, over: null };
    startHand(g, rng); return g;
  }
  function startHand(g, rng, dealt) {
    const hands = dealt || deal(rng);
    const must66 = g.nextStarter === null;
    const starter = must66 ? hands.findIndex(h => h.some(t => t[0] === 6 && t[1] === 6)) : g.nextStarter;
    g.handNo++;
    g.hand = { deal: JSON.parse(JSON.stringify(hands)), hands, placed: [], ends: [], spinner: null, turn: starter, starter, must66,
      log: [], pending: null, over: null, before: g.scores.slice() };
    // Too many doubles in one hand: nobody plays, the same player starts after the new deal. A game begun before this rule existed has it too.
    const need = g.rules.redealDoubles ?? DEFAULTS.redealDoubles, count = hands.map(h => h.filter(t => t[0] === t[1]).length), seat = need ? count.findIndex(n => n >= need) : -1;
    if (seat >= 0) { g.hand.over = { kind: 'redeal', seat, doubles: count[seat], next: g.nextStarter }; g.handNo--; }
  }

  const armsOpen = h => !h.ends.some(e => e.port === 'side');
  function endsSum(h) {
    let s = 0;
    for (const e of h.ends) if (e.port === 'line') s += e.dbl ? 2 * e.v : e.v;
    if (h.ends.some(e => e.port === 'side')) s += 2 * h.spinner.v;
    return s;
  }

  // Every placement that fits by number; `why` is set when a rule forbids it.
  function moves(g, seat) {
    const h = g.hand, out = [];
    for (const t of h.hands[seat]) {
      if (!h.placed.length) {
        out.push({ t, end: null, why: h.must66 && !(t[0] === 6 && t[1] === 6) ? 'open66' : null }); continue;
      }
      for (const e of h.ends) {
        if (!has(t, e.v)) continue;
        out.push({ t, end: e.id, why: e.port === 'arm' && !armsOpen(h) ? 'arm' : fiveBlocked(g, t, e) ? 'five' : null });
      }
    }
    return out;
  }
  function fiveBlocked(g, t, e) {
    const h = g.hand, mode = g.rules.fiveRule;
    if (mode === 'off' || e.v !== 5 || e.port !== 'line' || e.dbl || !has(t, 5) || pips(t) - 5 >= 5) return false;
    if (!h.spinner || h.spinner.v !== 5) return false;
    return mode === 'strict' || (armsOpen(h) && h.ends.some(x => x.port === 'arm'));
  }
  const legal = (g, seat) => moves(g, seat).filter(m => !m.why);

  function put(h, seat, t, endId) {
    const i = h.placed.length, dbl = t[0] === t[1], add = (k, v, port, d) => h.ends.push({ id: i + k, v, port, dbl: !!d, from: i });
    if (endId === null) {
      h.placed.push({ t: t.slice(), by: seat, at: null, inner: t[0], outer: t[1], spinner: dbl });
      if (dbl) { h.spinner = { i, v: t[0] }; add('L', t[0], 'side'); add('R', t[0], 'side'); add('U', t[0], 'arm'); add('D', t[0], 'arm'); }
      else { add('L', t[0], 'line'); add('R', t[1], 'line'); }
      return;
    }
    const e = h.ends.find(x => x.id === endId), outer = t[0] === e.v ? t[1] : t[0];
    h.ends = h.ends.filter(x => x !== e);
    h.placed.push({ t: t.slice(), by: seat, at: endId, inner: e.v, outer, spinner: false });
    add('O', outer, 'line', dbl);
    // Hand not opened with a double: the first double covered on both sides becomes the four-way one.
    if (e.dbl && !h.spinner) {
      h.spinner = { i: e.from, v: e.v }; h.placed[e.from].spinner = true;
      for (const k of ['U', 'D']) h.ends.push({ id: e.from + k, v: e.v, port: 'arm', dbl: false, from: e.from });
    }
  }

  /* opts.force: allow a placement that a rule forbids (the number must still fit).
     opts.defer: wait for claim() before writing the points. Returns a list of events. */
  function play(g, seat, t, endId, opts = {}) {
    const h = g.hand;
    if (h.over || h.pending || seat !== h.turn) throw Error('not your turn');
    const m = moves(g, seat).find(x => same(x.t, t) && x.end === endId);
    if (!m || (m.why && !opts.force)) throw Error('illegal move ' + (m ? m.why : 'no fit'));
    h.hands[seat] = h.hands[seat].filter(x => !same(x, t));
    put(h, seat, m.t, endId);
    const sum = endsSum(h), first = h.placed.length === 1;
    const os = g.rules.openingScores, counts = !first || os === 'always' || (os === 'double' && !!h.spinner);
    const pts = counts && sum > 0 && sum % 5 === 0 ? sum : 0;
    const rec = { s: seat, t: m.t.slice(), at: endId, sum, pts };
    if (m.why) rec.forced = m.why;
    h.log.push(rec);
    const ev = [{ type: 'place', seat, t: m.t, why: m.why }];
    if (opts.defer && (!first || pts)) { h.pending = { seat, pts }; return ev; }
    return ev.concat(settle(g, seat, pts));
  }
  // The player says how many points the move made. Too few: the rest is lost. Too many: only the real points count.
  function claim(g, said) {
    const h = g.hand, p = h.pending; if (!p) throw Error('nothing to claim');
    h.pending = null; const rec = h.log[h.log.length - 1]; rec.said = said;
    const ev = [];
    if (said < p.pts) ev.push({ type: 'missed', seat: p.seat, pts: p.pts - said });
    if (said > p.pts) ev.push({ type: 'overclaim', seat: p.seat, said, pts: p.pts });
    rec.pts = Math.min(said, p.pts);
    return ev.concat(settle(g, p.seat, rec.pts));
  }
  function settle(g, seat, pts) {
    const h = g.hand, ev = [];
    if (pts) { g.scores[team(seat)] += pts; ev.push({ type: 'score', seat, team: team(seat), pts }); }
    if (h.placed.length === 1 && h.spinner && h.hands[seat].length) {
      const v = h.spinner.v, holds = s => h.hands[s].some(t => has(t, v));
      const partner = g.rules.redealPartnerCounts && holds((seat + 2) % 4);
      if (!holds((seat + 1) % 4) && !holds((seat + 3) % 4) && !partner) {
        h.over = { kind: 'redeal', v, next: h.must66 ? null : g.rules.redealSameStarter ? seat : (seat + 1) % 4 };
        g.nextStarter = h.over.next; g.handNo--;
        if (!g.rules.redealKeepsPoints) { g.scores = h.before.slice(); ev.length = 0; }
        return ev.concat({ type: 'redeal', v });
      }
    }
    if (pts >= 35 && g.rules.win35 && !g.won35) g.won35 = { win: team(seat), seat, by35: true, double: g.rules.win35Double && g.scores[1 - team(seat)] < g.rules.doubleLossBelow };
    if (!h.hands[seat].length) return ev.concat(finish(g, 'out', seat));
    if (![0, 1, 2, 3].some(s => legal(g, s).length)) return ev.concat(finish(g, 'blocked', blocker(h)));
    h.turn = (seat + 1) % 4;
    if (g.won35 && !g.won35.shown) { // the game is won here; playOn() lets the table finish the hand anyway
      g.won35.shown = true; g.over = { ...g.won35 }; h.over = { kind: 'win35', seat, win: team(seat), pts: 0, next: null };
      ev.push({ type: 'gameEnd', ...g.over });
    }
    return ev;
  }
  function playOn(g) { if (g.hand.over && g.hand.over.kind === 'win35') { g.hand.over = null; g.over = null; } }
  function blocker(h) {
    // Doubles at the end do not count, however many in a row: whoever placed the tile before them blocked it.
    const p = h.placed; let i = p.length - 1;
    while (i > 0 && p[i].t[0] === p[i].t[1]) i--;
    return p[i].by;
  }
  function finish(g, kind, seat) {
    const h = g.hand, left = [0, 1, 2, 3].map(s => h.hands[s].reduce((n, t) => n + pips(t), 0));
    const sums = [left[0] + left[2], left[1] + left[3]];
    let win = null;
    if (kind === 'out') win = team(seat); else if (sums[0] !== sums[1]) win = sums[0] < sums[1] ? 0 : 1;
    const pts = win === null ? 0 : up5(sums[1 - win]);
    if (win !== null) g.scores[win] += pts;
    g.nextStarter = seat;
    h.over = { kind, seat, left, sums, win, pts, next: seat };
    const ev = [{ type: 'handEnd', ...h.over }], [a, b] = g.scores;
    if (g.won35) { g.over = { ...g.won35 }; return g.won35.shown ? ev : ev.concat({ type: 'gameEnd', ...g.over }); }
    if (Math.max(a, b) >= g.rules.target && a !== b && !(kind === 'blocked' && g.rules.blockedExtraHand)) {
      const w = a > b ? 0 : 1;
      g.over = { win: w, double: g.scores[1 - w] < g.rules.doubleLossBelow };
      ev.push({ type: 'gameEnd', ...g.over });
    }
    return ev;
  }
  function pass(g, seat) {
    const h = g.hand;
    if (h.over || h.pending || seat !== h.turn) throw Error('not your turn');
    if (legal(g, seat).length) {
      const p = g.rules.falsePassPenalty; if (p) g.scores[team(seat)] = Math.max(0, g.scores[team(seat)] - p);
      h.log.push({ s: seat, falsePass: true, penalty: p });
      return [{ type: 'falsePass', seat, penalty: p }];
    }
    const ends = [...new Set(h.ends.filter(e => e.port !== 'arm' || armsOpen(h)).map(e => e.v))].sort();
    h.log.push({ s: seat, pass: true, ends });
    h.turn = (seat + 1) % 4;
    return [{ type: 'pass', seat, ends }];
  }
  // The plain player, kept as a yardstick for bot.js: most points now, otherwise the heaviest tile.
  function simpleMove(g, seat) {
    let best = null, val = -1;
    for (const m of legal(g, seat)) {
      const h = JSON.parse(JSON.stringify(g.hand)); put(h, seat, m.t, m.end);
      const s = endsSum(h), v = (s % 5 === 0 && (h.placed.length > 1 || h.spinner) ? s * 100 : 0) + pips(m.t) + (m.t[0] === m.t[1] ? 5 : 0);
      if (v > val) { val = v; best = m; }
    }
    return best;
  }
  const api = { VERSION, DEFAULTS, team, pips, same, up5, newGame, startHand, moves, legal, endsSum, play, playOn, claim, pass, simpleMove, put, armsOpen, below };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Domino = api;
})(globalThis);
