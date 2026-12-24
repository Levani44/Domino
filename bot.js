/* The stand-in player. It sees what a person at the table sees: its own tiles, the table, and who passed on what.
   It imagines many possible ways the hidden tiles could lie, plays each one a few moves on, and picks the tile that comes out best. */
(function (root) {
  const D = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Domino;
  const ALL = []; for (let a = 6; a >= 0; a--) for (let b = a; b >= 0; b--) ALL.push([a, b]);

  let C = { tells: 0 };
  // Everything below works from this view only; the other hands are reduced to their sizes here.
  function view(g, seat) {
    const h = g.hand, seen = new Set(h.placed.map(p => p.t).concat(h.hands[seat]).map(String));
    const voids = [0, 1, 2, 3].map(() => new Set());
    for (const l of h.log) if (l.pass) l.ends.forEach(v => voids[l.s].add(v));
    const hidden = ALL.filter(t => !seen.has(String(t)));
    return { seat, mine: h.hands[seat], sizes: h.hands.map(x => x.length), hidden, voids, like: likely(g, seat, hidden) };
  }
  // Someone who left points on the table probably does not hold the tile that would have taken them.
  function likely(g, seat, hidden) {
    const like = [0, 1, 2, 3].map(() => ({}));
    if (Bot.inference === false) return like;
    const h = { hands: [[], [], [], []], placed: [], ends: [], spinner: null }, G = { hand: h, rules: g.rules };
    for (const l of g.hand.log) {
      if (!l.t) continue;
      if (l.s !== seat && h.placed.length) {
        const S = D.endsSum(h), real = l.sum % 5 ? 0 : l.sum, best = {}; h.hands[l.s] = hidden;
        for (const m of D.legal(G, l.s)) { const q = sumAfter(h, S, m); if (q % 5 === 0 && q > real) best[m.t] = Math.max(best[m.t] || 0, q - real); }
        for (const k in best) like[l.s][k] = (like[l.s][k] || 1) * (best[k] >= 10 ? .25 : .5);
      }
      if (C.tells && l.s !== seat) for (const t of hidden) like[l.s][t] = (like[l.s][t] || 1) * tell(h, l, t);
      D.put(h, l.s, l.t, l.at);
    }
    return like;
  }
  // What a played tile hints about the rest of that player's hand. The numbers were counted in 189 hands of the brain playing itself.
  function tell(h, l, t) {
    const has = v => t[0] === v || t[1] === v, dbl = t[0] === t[1];
    if (!h.placed.length) {
      if (l.t[0] === l.t[1]) return dbl ? .82 : has(l.t[0]) ? 1.18 : 1;
      return dbl ? .47 : has(l.t[0]) || has(l.t[1]) ? 1.3 : 1;
    }
    const e = h.ends.find(x => x.id === l.at), o = l.t[0] === e.v ? l.t[1] : l.t[0];
    if (o !== e.v && has(o)) return 1.16;
    if (has(e.v)) return .86;
    return dbl && h.ends.some(x => x.v === t[0]) ? .79 : 1;
  }
  function imagine(V, rng) { // hidden tiles dealt at random, respecting the passes
    for (let tries = 0; tries < 12; tries++) {
      const hands = [[], [], [], []], room = V.sizes.slice(); hands[V.seat] = V.mine.slice(); room[V.seat] = 0;
      const can = (s, t) => !V.voids[s].has(t[0]) && !V.voids[s].has(t[1]);
      const pool = V.hidden.map(t => ({ t, k: [0, 1, 2, 3].filter(s => s !== V.seat && can(s, t)).length, r: rng() })).sort((a, b) => a.k - b.k || a.r - b.r);
      let ok = true;
      for (const { t } of pool) {
        const open = [0, 1, 2, 3].filter(s => room[s] > 0 && (can(s, t) || tries > 9)); if (!open.length) { ok = false; break; }
        const w = s => room[s] * (V.like[s][t] || 1);
        let x = rng() * open.reduce((n, s) => n + w(s), 0), s = open[0]; for (const o of open) { s = o; if ((x -= w(o)) < 0) break; }
        hands[s].push(t); room[s]--;
      }
      if (ok) return hands;
    }
    return null;
  }
  // Table total after a move, without playing it.
  function sumAfter(h, S, m) {
    const e = h.ends.find(x => x.id === m.end), t = m.t, o = t[0] === e.v ? t[1] : t[0], add = t[0] === t[1] ? 2 * o : o;
    if (e.port === 'line') return S - (e.dbl ? 2 * e.v : e.v) + add;
    if (e.port === 'side' && h.ends.filter(x => x.port === 'side').length === 1) return S - 2 * h.spinner.v + add;
    return S + add;
  }
  const lite = (h, hands) => ({ hands, placed: h.placed.map(p => ({ spinner: p.spinner, by: p.by, t: p.t })), ends: h.ends.slice(), spinner: h.spinner });

  function choose(g, seat, opts = {}) {
    const options = D.legal(g, seat); if (options.length < 2) return options[0] || null;
    C = { ...Bot.weights, ...opts.weights };
    if (g.hand.hands.reduce((n, x) => n + x.length, 0) > C.exactFrom) C.exact = 0;
    const limit = opts.worlds || 240, until = opts.ms ? Date.now() + opts.ms : Infinity, depth = opts.depth || 28, rng = opts.rng || Math.random, V = view(g, seat), h0 = g.hand, me = seat % 2;
    const total = options.map(() => 0);
    let n = 0;
    for (let w = 0; w < limit && (w < 30 || Date.now() < until); w++) {
      const hands = imagine(V, rng); if (!hands) continue; n++;
      options.forEach((m, i) => { total[i] += run(g, lite(h0, hands.slice()), seat, m, me, depth) - (C.guard ? C.guard * shut(h0, hands, seat, m) : 0); });
    }
    if (!n) return D.simpleMove(g, seat);
    // When two moves are worth about the same, the one that writes points now is taken: 25 points tip the scale by 2.5 of 240.
    const S = h0.placed.length ? D.endsSum(h0) : 0, now = m => { const q = h0.placed.length ? sumAfter(h0, S, m) : 0; return q % 5 ? 0 : q; };
    const value = i => total[i] / n + D.pips(options[i].t) * .05 + (C.sure || 0) * now(options[i]);
    let best = 0; options.forEach((m, i) => { if (value(i) > value(best)) best = i; });
    return options[best];
  }
  // 1 when this move leaves the partner nothing to play, 2 when that partner started the hand. The next opponent's reply is not looked at.
  function shut(h0, hands, seat, m) {
    const k = lite(h0, hands), p = (seat + 2) % 4; D.put(k, seat, m.t, m.end); const sides = k.ends.some(e => e.port === 'side');
    if (hands[p].some(t => k.ends.some(e => (e.port !== 'arm' || !sides) && (t[0] === e.v || t[1] === e.v)))) return 0;
    return h0.starter === p ? 2 : 1;
  }
  function run(g, h, seat, m, me, depth) { // how good things are for my team once this hand is over
    const G = { hand: h, rules: g.rules }, pt = g.scores.slice(); let s = seat, passes = 0, first = !h.placed.length;
    const w35 = g.rules.win35 && !g.won35;
    for (let d = 0; d < depth; d++) {
      if (d && C.exact && h.hands[0].length + h.hands[1].length + h.hands[2].length + h.hands[3].length <= C.exact) return solve(G, h, s, me, -1e9, 1e9, passes, pt, w35);
      if (d) {
        const ms = D.legal(G, s); m = null; let bv = -1e9; const S = D.endsSum(h);
        for (const x of ms) { const q = sumAfter(h, S, x), v = (q % 5 ? 0 : worth(q, w35) * 10) + D.pips(x.t) + (C.flex ? C.flex * follow(h, s, x) : 0) + (C.deny || C.pair ? table(G, h, s, x, q, w35) : 0); if (v > bv) { bv = v; m = x; } }
      }
      if (!m) { if (++passes === 4) break; s = (s + 1) % 4; continue; }
      passes = 0; h.hands[s] = h.hands[s].filter(t => t !== m.t && !D.same(t, m.t)); D.put(h, s, m.t, m.end);
      const sum = D.endsSum(h); if (sum && sum % 5 === 0 && (!first || h.spinner)) { if (w35 && sum >= 35) return s % 2 === me ? WIN : 0; pt[s % 2] += sum; }
      first = false;
      if (!h.hands[s].length) { pt[s % 2] += D.up5(count(h, s + 1) + count(h, s + 3)); return stand(G.rules, pt, s % 2, me, true); }
      s = (s + 1) % 4;
    }
    return passes === 4 ? blockedValue(G.rules, h, pt, me) : stand(G.rules, pt, me, me, false);
  }
  const WIN = 240, worth = (q, w35) => w35 && q >= 35 ? 200 : q;
  /* Chance to win the game from this score, times 240, so that near 0:0 one unit is about one point.
     Fitted on 4,032 hands of the brain playing itself; the next starter is worth about 9 points. */
  function stand(rules, pt, next, me, out) {
    const a = pt[me], b = pt[1 - me], T = rules.target;
    if (Math.max(a, b) >= T && a !== b && (out || !rules.blockedExtraHand)) return a > b ? WIN : 0;
    const z = Math.sqrt(Math.max(T - a, 0) + Math.max(T - b, 0) + 60);
    return WIN / (1 + Math.exp(-(.465 * (a - b) + (next === me ? 4.28 : -4.28)) / z));
  }
  function blockedValue(rules, h, pt, me) {
    const x = count(h, 0) + count(h, 2), y = count(h, 1) + count(h, 3), p = pt.slice(), k = lastSingle(h);
    if (x < y) p[0] += D.up5(y); if (y < x) p[1] += D.up5(x);
    return stand(rules, p, k === null ? me : k % 2, me, false);
  }
  // End of the hand: every line of play counted to the end, both teams playing their best (alpha-beta, as chess programs do).
  function solve(G, h, s, me, lo, hi, passes, pt, w35) {
    G.hand = h; const ms = D.legal(G, s), max = s % 2 === me;
    if (!ms.length) return passes === 3 ? blockedValue(G.rules, h, pt, me) : solve(G, h, (s + 1) % 4, me, lo, hi, passes + 1, pt, w35);
    const S = D.endsSum(h), list = ms.map(m => { const q = sumAfter(h, S, m); return { m, p: q % 5 ? 0 : q }; }).sort((a, b) => b.p - a.p);
    let best = max ? -1e9 : 1e9;
    for (const { m, p } of list) {
      let v;
      if (w35 && p >= 35) v = max ? WIN : 0;
      else {
        const hands = h.hands.slice(), k = lite(h, hands), q = pt.slice(); hands[s] = hands[s].filter(t => t !== m.t);
        q[s % 2] += p; D.put(k, s, m.t, m.end);
        if (!hands[s].length) { q[s % 2] += D.up5(count(k, s + 1) + count(k, s + 3)); v = stand(G.rules, q, s % 2, me, true); }
        else v = solve(G, k, (s + 1) % 4, me, lo, hi, 0, q, w35);
      }
      if (max) { if (v > best) best = v; if (best > lo) lo = best; } else { if (v < best) best = v; if (best < hi) hi = best; }
      if (lo >= hi) break;
    }
    return best;
  }
  // What the move leaves behind: points the next opponent could take, and whether the partner still has something to play.
  function table(G, h, s, m, q, w35) {
    if (h.hands[s].length === 1) return 0;
    const n = (s + 1) % 4, p = (s + 2) % 4, k = { placed: h.placed.map(x => ({ spinner: x.spinner, t: x.t })), ends: h.ends.slice(), spinner: h.spinner };
    D.put(k, s, m.t, m.end); const sides = k.ends.filter(e => e.port === 'side').length; let top = 0, v = 0;
    if (C.deny) for (const e of k.ends) {
      if (e.port === 'arm' && sides) continue;
      for (const t of h.hands[n]) if (t[0] === e.v || t[1] === e.v) {
        const o = t[0] === e.v ? t[1] : t[0], add = t[0] === t[1] ? 2 * o : o;
        const z = q + add - (e.port === 'line' ? (e.dbl ? 2 * e.v : e.v) : e.port === 'side' && sides === 1 ? 2 * e.v : 0);
        if (z % 5 === 0 && z > top) top = z;
      }
    }
    v -= C.deny * 10 * worth(top, w35);
    // A pass costs most when it hits the player closest to going out, usually the one who started the hand.
    const stuck = x => !h.hands[x].some(t => k.ends.some(e => (e.port !== 'arm' || !sides) && (t[0] === e.v || t[1] === e.v)));
    const lead = x => h.hands.every((o, i) => (i === s ? o.length - 1 : o.length) >= h.hands[x].length) ? 2 : 1;
    if (C.pair && stuck(p)) v -= C.pair * 10 * lead(p);
    return v;
  }
  // Who starts the next hand after a blocked one: the last player to place a tile that is not a double.
  const lastSingle = h => { for (let i = h.placed.length - 1; i >= 0; i--) if (!h.placed[i].t || h.placed[i].t[0] !== h.placed[i].t[1]) return h.placed[i].by; return null; };
  // How many of the player's other tiles would still fit the table after this move.
  function follow(h, s, m) {
    const e = h.ends.find(x => x.id === m.end), o = e ? (m.t[0] === e.v ? m.t[1] : m.t[0]) : m.t[1]; let n = 0;
    for (const t of h.hands[s]) if (t !== m.t && (t[0] === o || t[1] === o || h.ends.some(x => x !== e && (t[0] === x.v || t[1] === x.v)))) n++;
    return n;
  }
  const count = (h, s) => h.hands[s % 4].reduce((n, t) => n + D.pips(t), 0);
  const Bot = { choose, stand, solve: (g, s, me) => { C = { ...Bot.weights }; const h = lite(g.hand, g.hand.hands.slice()); return solve({ hand: h, rules: g.rules }, h, s, me, -1e9, 1e9, 0, g.scores.slice(), g.rules.win35); }, view, imagine, inference: true,
    weights: { flex: 8, deny: .6, pair: 5, guard: 3, sure: .1, tells: 1, exact: 11, exactFrom: 12 } };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bot; else root.Bot = Bot;
})(globalThis);
