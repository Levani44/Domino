/* Where each placed tile lies on the table. Half a tile = 1 unit, the first tile is at 0,0. Tiles already lying never move. */
(function (root) {
  const GAP = 0.28, SPACE = 1.1;
  // What a place is worth: every turn of the line costs BEND, every tile beside a stranger NEAR, every further tile that would still fit brings REACH.
  const LOOK = 3, REACH = 20, BEND = 70, NEAR = 40;
  const rot = (d, k) => k > 0 ? [-d[1], d[0]] : [d[1], -d[0]];
  function rectOf(tip, d, dbl) { // tile starting at tip, going along d
    const L = dbl ? 1 : 2, W = dbl ? 2 : 1, cx = tip[0] + d[0] * L / 2, cy = tip[1] + d[1] * L / 2;
    const w = d[0] ? L : W, h = d[0] ? W : L;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  const hit = (a, b, g) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
  const inside = (r, B) => r.x >= -B.w / 2 && r.y >= -B.h / 2 && r.x + r.w <= B.w / 2 && r.y + r.h <= B.h / 2;

  function make(B, V) { return { B, V, tiles: [], ends: {}, keep: [], spun: false }; }
  function options(S, e, dbl, inner, outer) {
    const dirs = e.fixed ? [e.d] : [e.d, rot(e.d, e.turn), rot(e.d, -e.turn)];
    return dirs.map((d, k) => {
      const ext = k ? e.se : e.fe, tip = [e.c[0] + d[0] * ext, e.c[1] + d[1] * ext], r = rectOf(tip, d, dbl);
      const c = dbl ? [tip[0] + d[0] / 2, tip[1] + d[1] / 2] : [tip[0] + d[0] * 1.5, tip[1] + d[1] * 1.5];
      const p = rot(d, 1), h = dbl ? [[c[0] - p[0] / 2, c[1] - p[1] / 2], [c[0] + p[0] / 2, c[1] + p[1] / 2]]
        : [[tip[0] + d[0] / 2, tip[1] + d[1] / 2], c];
      return { r, d, halves: h, vals: [inner, outer], turned: k > 0, parent: e.from,
        end: { c, d, fe: .5, se: dbl ? 1 : .5, turn: k === 2 ? -e.turn : e.turn, from: S.tiles.length } };
    });
  }
  const clear = (S, o, extra, from, owner) => !S.tiles.some((t, i) => i !== from && hit(o.r, t.r, GAP)) && !extra.some(r => hit(o.r, r, GAP))
    && !S.keep.some(k => k.owner !== owner && hit(o.r, k.r, .1));
  function reach(S, e, n, extra, from) { // how many more tiles fit after this end
    if (!n) return 0; let best = 0;
    for (const o of options(S, e, false, 0, 0)) {
      if (!inside(o.r, S.B) || !clear(S, o, extra, from)) continue;
      best = Math.max(best, 1 + reach(S, o.end, n - 1, extra.concat(from === -1 ? [] : [], [shrink(o.r, o.d)]), -1)); if (best === n) break;
    }
    return best;
  }
  // Lines that run side by side are hard to tell apart: count the strange tiles that would lie close to this one.
  const crowd = (S, r, from) => S.tiles.reduce((n, t, i) => n + (i !== from && S.tiles[from].parent !== i && t.parent !== from && hit(r, t.r, SPACE) ? 1 : 0), 0);
  const shrink = (r, d) => ({ x: r.x + Math.abs(d[0]) * .5, y: r.y + Math.abs(d[1]) * .5, w: r.w - Math.abs(d[0]), h: r.h - Math.abs(d[1]) });
  function choose(S, endId, p) {
    if (endId === null) {
      const dbl = p.t[0] === p.t[1];
      return { r: dbl ? { x: -.5, y: -1, w: 1, h: 2 } : { x: -1, y: -.5, w: 2, h: 1 }, d: [1, 0], first: true, dbl,
        halves: dbl ? [[0, -.5], [0, .5]] : [[-.5, 0], [.5, 0]], vals: [p.t[0], p.t[1]] };
    }
    const e = S.ends[endId], dbl = p.inner === p.outer;
    let best = null, bv = -1e9;
    options(S, e, dbl, p.inner, p.outer).forEach((o, k) => {
      const free = clear(S, o, [], e.from, endId), 
        v = (free ? 1000 : 0) + (inside(o.r, S.B) ? 200 : 0) + (free ? REACH * reach(S, o.end, LOOK, [shrink(o.r, o.d)], -1) : 0)
          - (k ? BEND + k : 0) - NEAR * crowd(S, o.r, e.from);
      if (v > bv) { bv = v; best = o; best.free = free; }
    });
    best.dbl = dbl; return best;
  }
  function add(S, endId, p) {
    const o = choose(S, endId, p), i = S.tiles.length, on = endId === null ? null : S.ends[endId]; S.tiles.push(o); delete S.ends[endId];
    S.keep = S.keep.filter(k => k.owner !== endId);
    const c = [o.r.x + o.r.w / 2, o.r.y + o.r.h / 2];
    const E = (k, d, ext, at, turn, fixed) => S.ends[i + k] = { c: at, d, fe: ext, se: o.dbl ? 1 : .5, turn, fixed, from: i };
    if (o.first && !o.dbl) { E('L', [-1, 0], .5, [-.5, 0], S.V.l); E('R', [1, 0], .5, [.5, 0], S.V.r); }
    else if (o.first) { E('L', [-1, 0], .5, c, S.V.l, true); E('R', [1, 0], .5, c, S.V.r, true); }
    else S.ends[i + 'O'] = { ...o.end, dbl: o.dbl, fixed: o.dbl && !S.spun };
    // While no double is four-way yet, any double may become it, so the room beside it stays free.
    const arms = (j, t, make) => { for (const [k, s] of [['U', -1], ['D', 1]]) {
      const d = rot(t.d, s), m = [t.r.x + t.r.w / 2, t.r.y + t.r.h / 2];
      if (make) S.ends[j + k] = { c: m, d, fe: 1, se: 1, turn: s < 0 ? S.V.u : S.V.d, fixed: true, from: j };
      if (!S.keep.some(q => q.owner === j + k)) S.keep.push({ owner: j + k, r: rectOf([m[0] + d[0], m[1] + d[1]], d, false) });
    } };
    const settle = j => { S.spun = true; S.keep = S.keep.filter(q => parseInt(q.owner, 10) === j); for (const q of Object.values(S.ends)) if (q.dbl) q.fixed = false; arms(j, S.tiles[j], true); };
    if (o.first && o.dbl) settle(i);
    else if (on && on.dbl && !S.spun) settle(on.from);
    else if (o.dbl && !S.spun) arms(i, o, false);
    return o;
  }
  // Tries ways of bending the line until no two tiles touch. The plain way comes first, so the picture rarely has to be rearranged.
  const VARIANTS = [];
  for (const k of [1, 1.2, 1.45, 1.8, 2.5]) for (let m = 0; m < 16; m++) VARIANTS.push({ k, l: m & 1 ? -1 : 1, r: m & 2 ? -1 : 1, u: m & 4 ? -1 : 1, d: m & 8 ? -1 : 1 });
  function build(h, B) {
    let first = null;
    for (const V of VARIANTS) {
      const S = make({ w: B.w * V.k, h: B.h * V.k }, V);
      let ok = true; for (const p of h.placed) if (add(S, p.at, p).free === false) { ok = false; if (first) break; }
      if (ok) return S; first = first || S;
    }
    return first;
  }
  const api = { build, choose, hit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Layout = api;
})(globalThis);
