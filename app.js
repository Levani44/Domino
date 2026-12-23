{
const D = window.Domino, L = window.Layout, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const KEY = 'domino-v1', copy = x => JSON.parse(JSON.stringify(x));

/* ---------- state ---------- */
let S = null, sel = null, showBad = false, timer = 0, undo = [], note = null, db = null, seen = -1;
let net = null; // set by net.js while sitting at a shared table: { me, names, send, info }
try { S = JSON.parse(localStorage.getItem(KEY)); if (S && S.g.v !== D.VERSION) { S.g = D.newGame({}); S.handId = uid(); } } catch (e) { S = null; }
if (!S) S = { mode: 'solo', open: false, sound: true, claim: false, flags: [], hands: [], g: D.newGame({}), handId: uid() };
const keep = () => { if (net) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const openAll = () => !net && (S.open || S.mode === 'all'); // practice only: at a shared table nobody's tiles are ever shown
const human = s => net ? s === net.me : S.mode === 'all' || s === 0;
const name = s => net ? net.names[s] || 'ცარიელი' : S.mode === 'all' ? 'მოთამაშე ' + (s + 1) : ['შენ', 'მარცხენა', 'მეწყვილე', 'მარჯვენა'][s];
const teamName = t => net ? name(t) + ' და ' + name(t + 2) : S.mode === 'all' ? ['1 და 3', '2 და 4'][t] : ['შენ და მეწყვილე', 'მეტოქეები'][t];
const T = t => t[0] + ':' + t[1];
const WHY = {
  open66: () => 'პირველ ხელს 6:6 იწყებს.',
  arm: h => `${h.spinner.v}:${h.spinner.v}-ს ეს მხარე მაშინ ეხსნება, როცა ორივე გვერდი დაკავებულია.`,
  five: () => '5-იანს ვერ დააპატარავებ, ეს ქვა 5:5-ზე უნდა დადო.',
};

/* ---------- sound ---------- */
let ac = null;
function tone(f, at, len, type = 'triangle', vol = .2, to) {
  if (!S.sound) return;
  try {
    ac = ac || new AudioContext(); ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.linearRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.setValueAtTime(vol, t + len * .7); g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02);
  } catch (e) {}
}
const sfx = {
  click() { tone(900, 0, .035, 'square', .1); tone(240, .01, .06, 'triangle', .3); },
  bead() { tone(1250, 0, .025, 'square', .05); tone(520, .005, .04, 'triangle', .12); },
  knock() { [0, .3].forEach(t => { tone(190, t, .09, 'sine', .55, 80); tone(620, t, .025, 'square', .09); }); },
  turn() { tone(587, 0, .12, 'triangle', .16); tone(880, .12, .2, 'triangle', .16); },
  score() { tone(660, 0, .12); tone(990, .1, .22); },
  warn() { tone(330, 0, .16, 'square', .1); tone(247, .18, .3, 'square', .1); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .14, .24)); },
  mock() { // teasing "na-na" and then a sad trombone
    [784, 659, 880, 784, 659].forEach((f, i) => tone(f, [0, .28, .56, .7, .98][i], i === 2 ? .13 : .25, 'square', .09));
    [[311, 294], [294, 277], [277, 262], [262, 165]].forEach(([a, b], i) => tone(a, 1.6 + i * .42, i === 3 ? 1.5 : .38, 'sawtooth', .13, b));
  },
};

/* ---------- drawing ---------- */
const PIP = { 0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
  5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const dots = (n, x, y, flip) => PIP[n].map(([a, b]) => `<circle cx="${x + (flip ? b : a) * .25}" cy="${y + (flip ? a : b) * .25}" r=".095" fill="#1d2526"/>`).join('');
function tileArt(r, halves, vals, cls = '', style = '') { // r in units, halves = centres of the two numbers
  const wide = r.w > r.h, cx = r.x + r.w / 2, cy = r.y + r.h / 2, g = .03;
  return `<g class="${cls}" style="${style}"><rect x="${r.x + g}" y="${r.y + g + .1}" width="${r.w - 2 * g}" height="${r.h - 2 * g}" rx=".17" fill="#062a2f" opacity=".55"/>
  <rect x="${r.x + g}" y="${r.y + g}" width="${r.w - 2 * g}" height="${r.h - 2 * g}" rx=".17" fill="#d9c9a0"/><rect x="${r.x + g}" y="${r.y + g}" width="${r.w - 2 * g}" height="${r.h - 2 * g - .07}" rx=".16" fill="#fbf4e1"/>
  <path d="${wide ? `M${cx} ${cy - .36}V${cy + .33}` : `M${cx - .36} ${cy}H${cx + .36}`}" stroke="#8f8262" stroke-width=".04"/><circle cx="${cx}" cy="${cy}" r=".07" fill="#c08a2e"/>
  ${dots(vals[0], ...halves[0], wide)}${dots(vals[1], ...halves[1], wide)}</g>`;
}
function tileSVG(t, wide, back) {
  const r = wide ? { x: 0, y: 0, w: 2, h: 1 } : { x: 0, y: 0, w: 1, h: 2 }, box = `viewBox="0 0 ${r.w} ${r.h + .1}"`;
  if (back) return `<svg ${box} aria-hidden="true"><rect x=".03" y=".03" width="${r.w - .06}" height="${r.h - .03}" rx=".17" fill="#d9c9a0"/><rect x=".03" y=".03" width="${r.w - .06}" height="${r.h - .13}" rx=".17" fill="#f3e8c9"/></svg>`;
  return `<svg ${box} aria-hidden="true">${tileArt(r, wide ? [[.5, .5], [1.5, .5]] : [[.5, .5], [.5, 1.5]], t)}</svg>`;
}
/* ---------- render ---------- */
function bounds() { const r = $('board').getBoundingClientRect(), a = Math.min(1.9, Math.max(.62, (r.width || 3) / (r.height || 2))); return { w: Math.sqrt(440 * a), h: Math.sqrt(440 / a) }; }
const dockSeat = () => net ? Math.max(0, net.me) : S.mode === 'all' ? S.g.hand.turn : 0;
const strip = matchMedia('(max-width:760px),(max-height:560px)'); // small screens: the others sit in one row above the table
const place = s => { const k = (s - (net || S.mode === 'all' ? dockSeat() : 0) + 4) % 4; return k ? $('seat' + k) : $('hand'); };
function lastAct(s) {
  const l = S.g.hand.log.filter(x => x.s === s && !x.falsePass).pop(); if (!l) return '';
  return l.pass ? 'პასი' : l.pts ? '+' + l.pts : '';
}
function render() {
  const g = S.g, h = g.hand, dock = dockSeat(), mine = !h.over && !h.pending && human(h.turn) && !(net && net.busy);
  for (const t of [0, 1]) {
    const sc = $('sc' + t); sc.firstElementChild.textContent = teamName(t).replace(/ და (?=\D)/, ' და\n'); Abacus.set(t, g.scores[t]);
  }
  $('where').innerHTML = `<b>ხელი ${g.handNo + (h.over && h.over.kind === 'redeal' ? 1 : 0)}</b><span>${g.rules.target}-მდე</span>`;
  $('mSolo').className = S.mode === 'solo' ? 'on' : ''; $('mAll').className = S.mode === 'all' ? 'on' : '';
  document.body.classList.toggle('all', !net && S.mode === 'all');
  $('bOpen').classList.toggle('on', S.open); $('bOpen').setAttribute('aria-pressed', S.open);
  $('bSound').querySelector('use').setAttribute('href', S.sound ? '#i-sound' : '#i-mute'); $('bSound').setAttribute('aria-pressed', S.sound); $('bSound').title = S.sound ? 'ხმა ჩართულია' : 'ხმა გამორთულია';
  // the three edges show the other players, seen from the seat at the bottom
  const base = net || S.mode === 'all' ? dock : 0;
  for (const k of [1, 2, 3]) {
    const s = (base + k) % 4, wide = k !== 2 && !strip.matches, el = $('seat' + k);
    el.classList.toggle('now', !h.over && h.turn === s); el.classList.toggle('t1', D.team(s) === 1);
    const act = lastAct(s);
    el.innerHTML = `<span class="nm">${!net && S.mode === 'all' ? 'მოთ. ' + (s + 1) : name(s)}</span><span class="ts">${h.hands[s].map(t => tileSVG(t, wide, !t || (!openAll() && !h.over))).join('')}</span><span class="act${act === 'პასი' ? ' p' : ''}">${act}</span>`;
  }
  [...$('glow').children].forEach((x, k) => x.classList.toggle('on', !h.over && (base + k) % 4 === h.turn));
  const my = !h.over && !h.pending && human(h.turn) && h.turn === dock; // stays on while a move is being sent
  if (Fx.turn(my ? g.handNo + ':' + h.log.filter(l => !l.falsePass).length : null, !!net) && net) sfx.turn();
  drawBoard(mine);
  const fits = mine ? D.moves(g, dock) : [];
  const legal = mine ? D.legal(g, dock) : [];
  $('hand').innerHTML = h.hands[dock].map((t, i) => `<button data-i="${i}" class="${sel && D.same(sel, t) ? 'sel' : mine && !fits.some(m => D.same(m.t, t)) ? 'no' : ''}" aria-label="${t ? T(t) : 'დახურული ქვა'}">${tileSVG(t, false, !t)}</button>`).join('');
  $('bPass').disabled = !mine || !h.placed.length; $('bPass').className = mine && h.placed.length && !legal.length ? 'need' : '';
  $('bUndo').disabled = !undo.length;
  message(mine, legal);
  $('log').innerHTML = h.log.map(l => `<li><span>${name(l.s)}</span><span>${l.t ? T(l.t) : l.pass ? 'პასი' : 'ტყუილი პასი'}</span><b>${l.pts ? '+' + l.pts : ''}</b></li>`).reverse().join('') || '<li>ჯერ არავის დაუდია.</li>';
  overlay(); keep();
}
// The picture widens smoothly when the line of tiles grows.
let vb = null, vbTo = '', raf = 0;
function zoom(to) {
  if (to.join() === vbTo) return; vbTo = to.join(); cancelAnimationFrame(raf); const put = v => { vb = v; $('svg').setAttribute('viewBox', v.map(x => x.toFixed(3)).join(' ')); };
  if (!vb || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return put(to);
  const a = vb, t0 = performance.now(), go = t => { const k = Math.min(1, Math.max(0, (t - t0) / 300)), e = 1 - (1 - k) ** 3; put(a.map((x, i) => x + (to[i] - x) * e)); if (k < 1) raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go);
}
function drawBoard(mine) {
  const h = S.g.hand, B = bounds(), lay = L.build(h, B), n = h.placed.length;
  const by = n ? (h.placed[n - 1].by - (net || S.mode === 'all' ? dockSeat() : 0) + 4) % 4 : 0; // the new tile slides in from its player's side
  const from = `--dx:${[0, -4, 0, 4][by]}px;--dy:${[4, 0, -4, 0][by]}px`;
  let gh = '', rects = lay.tiles.map(t => t.r);
  if (mine && sel) {
    const fits = D.moves(S.g, h.turn).filter(m => D.same(m.t, sel) && (!m.why || showBad));
    fits.forEach(m => {
      const e = h.ends.find(x => x.id === m.end), outer = e ? (m.t[0] === e.v ? m.t[1] : m.t[0]) : m.t[1];
      const o = L.choose(lay, m.end, { t: m.t, inner: e ? e.v : m.t[0], outer }); rects.push(o.r);
      gh += `<g class="gh${m.why ? ' bad' : ''}" data-end="${m.end}" tabindex="0" role="button" aria-label="აქ დადება"><rect x="${o.r.x}" y="${o.r.y}" width="${o.r.w}" height="${o.r.h}" rx=".17"/></g>`;
    });
  }
  let x0 = -7, x1 = 7, y0 = -4, y1 = 4;
  for (const r of rects) { x0 = Math.min(x0, r.x - .7); x1 = Math.max(x1, r.x + r.w + .7); y0 = Math.min(y0, r.y - .7); y1 = Math.max(y1, r.y + r.h + .7); }
  zoom([x0, y0, x1 - x0, y1 - y0]);
  $('svg').innerHTML = lay.tiles.map((t, i) => tileArt(t.r, t.halves, t.vals, i === n - 1 && seen !== n ? 'new' : '', i === n - 1 ? from : '')).join('')
    + (n ? (r => `<rect x="${r.x - .08}" y="${r.y - .08}" width="${r.w + .16}" height="${r.h + .16}" rx=".24" fill="none" stroke="#ffd166" stroke-width=".07"/>`)(lay.tiles[n - 1].r) : '') + gh;
  seen = n;
}
function message(mine, legal) {
  const g = S.g, h = g.hand, el = $('msg'); el.className = '';
  if (h.pending && !human(h.pending.seat) && net) { el.textContent = name(h.pending.seat) + ' ქულას ამბობს…'; return; }
  if (h.pending) {
    el.className = 'say'; el.innerHTML = `<span>${name(h.pending.seat)}: რამდენი ქულაა?</span>` + [0, 5, 10, 15, 20, 25, 30, 35].map(n => `<button data-say="${n}">${n || 'არაფერი'}</button>`).join(''); return;
  }
  if (note) { if (note.act) el.className = 'wide'; el.innerHTML = `<span>${esc(note.text)}</span>${note.act ? `<button data-act="1">${esc(note.act)}</button>` : ''}`; return; }
  if (h.over) { el.textContent = ''; return; }
  if (!mine) { el.textContent = net && net.busy ? 'იგზავნება…' : name(h.turn) + ' ფიქრობს…'; return; }
  const who = !net && S.mode === 'all' ? name(h.turn) + ': ' : '', cap = t => who + t;
  el.className = sel || (h.placed.length && legal.length) ? 'go' : 'go long';
  el.textContent = sel ? 'აირჩიე, სად დადო.' : !h.placed.length ? (h.must66 ? cap('6:6-ით იწყებ.') : cap('სტავკა ხარ, დაიწყე ნებისმიერი ქვით.')) : legal.length ? cap('შენი სვლაა.') : cap('დასადები ქვა არ გაქვს, თქვი პასი.');
}
let card = '';
function overlay() {
  const g = S.g, h = g.hand, o = h.over, el = $('over'); el.hidden = !o; document.body.classList.toggle('done', !!o); if (!o) { el.innerHTML = card = ''; return; }
  const show = html => { if (html !== card) el.innerHTML = card = html; };
  if (o.kind === 'redeal') {
    show(`<div class="card"><h2>მორევა</h2><p>${name(h.starter)}: ${o.v}:${o.v}. მეტოქეებს ${o.v}-იანი არ ჰყავთ, ამიტომ ხელი თავიდან რიგდება.</p><button class="go" data-next="1">თავიდან დარიგება</button></div>`); return;
  }
  const wait = net && net.me < 0 ? ' disabled' : '';
  if (o.kind === 'win35') {
    show(`<div class="card"><h2>35! პარტია მოგებულია</h2><p>${name(o.seat)} ერთ დადებაზე 35 დაწერა. <strong>მოიგო: ${teamName(o.win)}.</strong>${g.over && g.over.double ? ' ორმაგი წაგებაა.' : ''}</p>
    <button class="go" data-next="1"${wait}>ახალი თამაში</button><button class="go plain" data-on="1"${wait}>ხელი ბოლომდე ვითამაშოთ</button></div>`); return;
  }
  const head = g.over ? (g.over.double ? 'ორმაგი წაგება!' : 'თამაში დასრულდა') : o.kind === 'out' ? 'ხელი მორჩა' : 'თამაში დაიკეტა';
  const why = o.kind === 'out' ? `პირველი მორჩა: ${name(o.seat)}.` : `დამკეტავი: ${name(o.seat)}. დარჩენილი ქვები: ${o.sums[0]} და ${o.sums[1]}.`;
  const pts = o.win === null ? 'ტოლია, არავინ იწერს.' : `${teamName(o.win)}: +${o.pts} (მეტოქეს დარჩა ${o.sums[1 - o.win]}).`;
  const end = g.over ? `<p><strong>მოიგო: ${teamName(g.over.win)}, ${g.over.by35 ? '35 ერთ დადებაზე' : g.scores[g.over.win] + ':' + g.scores[1 - g.over.win]}.</strong>${g.over.double ? ` წაგებულმა ${g.rules.doubleLossBelow} ვერ დააგროვა.` : ''}</p>`
    : Math.max(...g.scores) >= g.rules.target ? `<p><strong>${g.rules.target} შესრულდა, მაგრამ კიდევ ერთი ხელი თამაშდება.</strong></p>` : '';
  show(`<div class="card"><h2>${head}</h2><p>${why} ${pts}</p>${end}${[0, 1, 2, 3].map(s => `<div class="row"><b>${name(s)}</b>${h.hands[s].map(t => tileSVG(t)).join('') || 'მორჩა'}<span>${o.left[s] || ''}</span></div>`).join('')}
  <button class="go" data-next="1"${wait}>${g.over ? 'ახალი თამაში' : 'შემდეგი ხელი, სტავკა: ' + name(o.next)}</button></div>`);
}
let popOff = 0;
function pop(text, warn) { // taken away by a clock, not by its animation: a phone may have animations switched off
  $('pop').innerHTML = `<span class="${warn ? 'warn' : ''}">${esc(text)}</span>`; clearTimeout(popOff); popOff = setTimeout(() => { $('pop').innerHTML = ''; }, warn ? 3400 : 1700);
}

/* ---------- play ---------- */
function snap() { if (net) return; undo.push(JSON.stringify({ g: S.g, handId: S.handId })); if (undo.length > 60) undo.shift(); }
function after(ev) {
  sel = null; showBad = false; note = null;
  const scored = []; let knocks = 0; const at = ev.filter(e => e.type === 'pass').map(e => place(e.seat)); // before the picture changes
  for (const e of ev) {
    if (e.type === 'pass') { const el = at[knocks]; setTimeout(() => { Fx.knock(el, 'პასი'); sfx.knock(); }, 750 * knocks++); }
    if (e.type === 'place') sfx.click();
    if (e.type === 'score') { const el = place(e.seat); scored.push(() => Fx.points(el === $('hand') ? $('msg') : el, '+' + e.pts, e.team)); sfx.score(); }
    if (e.type === 'missed') { setTimeout(() => pop(`${name(e.seat)}: ${e.pts} ქულა დაგეკარგა!`, true), e.pts ? 60 : 0); sfx.warn(); }
    if (e.type === 'overclaim') { setTimeout(() => pop(`${e.said} არ არის! სწორია ${e.pts}.`, true), 60); sfx.warn(); }
    if (e.type === 'falsePass') { pop(`შესაფერისი ქვა გაქვს!${e.penalty ? ' −' + e.penalty : ''}`, true); sfx.warn(); }
    if (e.type === 'redeal') sfx.warn();
    if (e.type === 'gameEnd') (e.double ? sfx.mock : sfx.win)();
    if (!net && (e.type === 'handEnd' || e.type === 'redeal' || (e.type === 'gameEnd' && S.g.hand.over && S.g.hand.over.kind === 'win35'))) saveHand();
  }
  render(); tick(); scored.forEach(f => f());
}
function tick() {
  clearTimeout(timer); if (net) return; const h = S.g.hand; if (h.over || h.pending || human(h.turn)) return;
  timer = setTimeout(() => {
    const m = window.Bot.choose(S.g, h.turn, { worlds: 1500, ms: 600 });
    after(m ? D.play(S.g, h.turn, m.t, m.end) : D.pass(S.g, h.turn));
  }, (S.g.hand.log[S.g.hand.log.length - 1] || {}).pass ? 1200 : 700); // time to see the knock
}
function doPlay(m) {
  if (net) { sel = null; showBad = false; note = null; return net.send({ a: 'play', t: m.t, end: m.end, force: !!m.why, note: m.why ? 'ჩვენთან ასე შეიძლება: ' + WHY[m.why](S.g.hand) : '' }); }
  snap();
  const seat = S.g.hand.turn, ev = D.play(S.g, seat, m.t, m.end, { force: !!m.why, defer: S.claim });
  if (m.why) addFlag({ kind: 'forced', move: S.g.hand.log.length - 1, note: 'ჩვენთან ასე შეიძლება: ' + WHY[m.why](S.g.hand) });
  after(ev);
}
function pickTile(i) {
  if (net && net.busy) return;
  const g = S.g, h = g.hand, seat = dockSeat(); if (h.over || h.pending || !human(h.turn) || h.turn !== seat) return;
  const t = h.hands[seat][i], all = D.moves(g, seat).filter(m => D.same(m.t, t)), ok = all.filter(m => !m.why), bad = all.filter(m => m.why);
  note = null; showBad = false;
  const contest = bad.length && (!ok.length || bad.some(m => m.why === 'five'));
  if (ok.length === 1 && (!contest || (sel && D.same(sel, t)))) return doPlay(ok[0]);
  if (sel && D.same(sel, t)) { sel = null; return render(); }
  sel = ok.length || bad.length ? t : null;
  if (contest) note = { text: WHY[bad[0].why](h), act: 'ჩვენთან შეიძლება', run() { showBad = true; note = { text: 'დააჭირე ადგილს, სადაც უნდა დადო.' }; if (!h.placed.length) return doPlay(bad[0]); render(); } };
  else if (!all.length) note = { text: `${T(t)} არსად ჯდება.` };
  render();
}
function nextHand() {
  if (net) return net.send({ a: 'next' });
  snap(); clearTimeout(timer); seen = -1;
  if (S.g.over) S.g = D.newGame(S.g.rules); else D.startHand(S.g);
  S.handId = uid(); $('pop').innerHTML = ''; after([]);
}

/* ---------- what the game teaches: marked moments and finished hands ---------- */
const KINDS = { score: 'ქულა', place: 'ქვა აქ არ იდება', allow: 'სხვაგანაც შეიძლებოდა', starter: 'სტავკა ან რიგი', end: 'ხელის ბოლო', other: 'სხვა', forced: 'დაშვებული სვლა' };
let kind = 'score';
const replay = () => { const h = S.g.hand; return JSON.stringify({ v: S.g.v, rules: S.g.rules, mode: S.mode, claim: S.claim, handNo: S.g.handNo, before: h.before, scores: S.g.scores, starter: h.starter, must66: h.must66, deal: h.deal, log: h.log, over: h.over, ends: h.ends }); };
function addFlag(f) { S.flags.push({ id: uid(), at: new Date().toISOString(), hand: S.handId, ...f, replay: replay(), sent: false }); keep(); flush(); }
function saveHand() { S.hands = S.hands.filter(x => x.id !== S.handId); S.hands.push({ id: S.handId, at: new Date().toISOString(), replay: replay(), sent: false }); if (S.hands.length > 40) S.hands.shift(); flush(); }
let busy = false;
async function flush() {
  if (!db || busy) return; busy = true;
  try {
    for (const [col, list] of [['flags', S.flags], ['hands', S.hands]]) for (const x of list.slice()) {
      if (x.sent) continue; const { sent, ...d } = x; await db.doc(col + '/' + x.id).set(d); x.sent = true;
    }
  } catch (e) {} busy = false; S.hands = S.hands.filter(x => !x.sent); keep(); if ($('dFlag').open) flagList();
}
function moveText(l, i) { return `${i + 1}. ${name(l.s)}: ${l.t ? T(l.t) : 'პასი'}${l.pts ? ' +' + l.pts : ''}`; }
function openFlag() {
  const h = S.g.hand; clearTimeout(timer);
  $('fMove').innerHTML = h.log.map((l, i) => `<option value="${i}">${moveText(l, i)}</option>`).reverse().join('') + '<option value="-1">მთლიანად ეს ხელი</option>';
  kind = h.over ? 'end' : 'score'; chips(); flagList(); $('dFlag').showModal();
}
function chips() {
  $('fKind').innerHTML = Object.entries(KINDS).filter(([k]) => k !== 'forced').map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}" aria-pressed="${k === kind}">${v}</button>`).join('');
  $('fPtsRow').hidden = kind !== 'score' || !(S.g.hand.log[+$('fMove').value] || {}).t;
}
function flagList() {
  if (net) { $('flags').innerHTML = ''; return; }
  const wait = S.flags.some(f => !f.sent);
  $('flags').innerHTML = S.flags.length ? `<h2>მონიშნულია ${S.flags.length}</h2>` + (wait ? '<p class="small">ნაწილი ჯერ მხოლოდ ამ მოწყობილობაზეა შენახული.</p><button id="fCopy" type="button">დაკოპირება</button>' : '')
    + S.flags.slice().reverse().map(f => `<div><b>${KINDS[f.kind]}</b>${f.expected != null ? ', სწორია ' + esc(f.expected) : ''}. ${esc(f.note || '')}</div>`).join('') : '';
}
function saveFlag() {
  if (net) {
    const f = { a: 'flag', kind, move: +$('fMove').value, note: $('fNote').value.trim() }; if (kind === 'score' && $('fPts').value !== '') f.expected = +$('fPts').value;
    if (!f.note && f.expected == null) { $('fNote').focus(); return; }
    net.send(f); $('fNote').value = ''; $('fPts').value = ''; $('dFlag').close(); pop('ჩავინიშნე', false); return;
  }
  const i = +$('fMove').value, l = S.g.hand.log[i], f = { kind, move: i, note: $('fNote').value.trim() };
  if (kind === 'score' && l && l.t && $('fPts').value !== '') {
    const n = Math.max(0, Math.round(+$('fPts').value)) || 0; f.expected = n; f.was = l.pts;
    addFlag(f); snap(); S.g.scores[D.team(l.s)] += n - l.pts; l.pts = n; l.fixed = true;
  } else { if (!f.note && kind === 'other') { $('fNote').focus(); return; } addFlag(f); }
  $('fNote').value = ''; $('fPts').value = ''; $('dFlag').close(); pop('ჩავინიშნე', false); render();
}

/* ---------- rules, written out in full ---------- */
const opt = (id, list) => ({ id, list });
const RULES = [
  'თამაშობს 4 კაცი, წყვილები ერთმანეთის პირისპირ სხედან. თითოს 7 ქვა ურიგდება, ბაზარი არ რჩება.',
  'პირველ ხელს 6:6 („დუშაში“) იწყებს. შემდეგი სვლები საათის ისრის მიმართულებით მიდის.',
  'შემდეგ ხელებს სტავკა ნებისმიერი ქვით იწყებს. სტავკა ის არის, ვინც წინა ხელში პირველი მორჩა.',
  'დაკეტილი ხელის მერე სტავკა დამკეტავია. თუ ბოლო ქვა წყვილი იყო, დამკეტავად მის წინა დამდები ითვლება. თუ ისიც წყვილი იყო, მაშინ კიდევ უფრო წინა, სანამ არაწყვილ ქვამდე არ მივალთ.',
  'ქვა ღია ბოლოს იმავე რიცხვით ედება. თუ შესაფერისი ქვა გაქვს, უნდა დადო. თუ არა, პასი.',
  'თუ ხელი წყვილით დაიწყო, ის წყვილი ოთხ მხარეს იშლება: ჯერ ორი გვერდი, მერე დანარჩენი ორი.',
  'თუ ხელი წყვილით არ დაიწყო, ოთხ მხარეს ის წყვილი იშლება, რომელიც პირველი დაიფარება ორივე მხრიდან. მანამდე ასეთი წყვილი არ არის. სხვა წყვილები არ იშლება.',
  'ყოველი სვლის მერე ღია ბოლოები ჯამდება. თუ ჯამი 5-ის ჯერადია, გუნდი ეგრევე იწერს. ბოლოში მდგარი წყვილი სრულად ითვლება: 6:6 და 6:3 არის 15.',
  'ხელის პირველ ქვაზე ქულა არ იწერება, მაგალითად 4:6-ზე ან 4:1-ზე. გამონაკლისი 5:5-ია: მისით დაწყება 10 ქულაა.',
  ['5-იანის დაპატარავება არ შეიძლება: თუ 5:5-ს თავისუფალი მხარე აქვს, 5:1 გარე 5-ზე არ იდება. 5:6 იქ იდება, რადგან ჯამს ზრდის. თუ 5:5-ზე ადგილი აღარ არის:', opt('fiveRule', [['prefer', 'გარე 5-ზე დადება შეიძლება'], ['strict', 'გარე 5-ზე მაინც არ შეიძლება'], ['off', 'ეს წესი საერთოდ გამორთე']])],
  ['მორევა: თუ სტავკამ წყვილით დაიწყო და არც ერთ მეტოქეს ეგ რიცხვი არ ჰყავს, ხელი თავიდან რიგდება. თუ მეწყვილეს ჰყავს:', opt('redealPartnerCounts', [[false, 'მაინც ირევა'], [true, 'აღარ ირევა']])],
  ['თუ 5:5-ით დაიწყო და მორევა გამოვიდა, დაწერილი 10 ქულა:', opt('redealKeepsPoints', [[false, 'უქმდება'], [true, 'რჩება']])],
  ['მორევის მერე იწყებს:', opt('redealSameStarter', [[true, 'იგივე სტავკა'], [false, 'რიგით შემდეგი']])],
  'ვინც მორჩა, მისი გუნდი მოწინააღმდეგე წყვილის დარჩენილ ქვებს იწერს, 5-ის ჯერადამდე ზემოთ დამრგვალებულს: 11 ხდება 15.',
  'დაკეტვისას გუნდების დარჩენილი ქვები დამრგვალების გარეშე დარდება. ნაკლების მქონე მეტოქის ქულებს იწერს, ზემოთ დამრგვალებულს. ტოლობისას არავინ იწერს.',
  ['თამაში 355-მდეა, დაწყებული ხელი ბოლომდე თამაშდება. თუ ორივე გასცდა, მეტქულიანი იგებს. თუ ეს ხელი დაიკეტა:', opt('blockedExtraHand', [[true, 'თამაშდება, სანამ ვინმე არ მორჩება'], [false, 'თამაში იქვე მთავრდება']])],
  ['ვინც ერთ დადებაზე 35-ს დაწერს, პარტია იმის გუნდს აქვს მოგებული, ანგარიშს მნიშვნელობა აღარ აქვს. ხელის ბოლომდე თამაში სურვილზეა. თუ მეტოქეს 205 არ აქვს:', opt('win35Double', [[false, 'ჩვეულებრივი წაგებაა'], [true, 'ორმაგი წაგებაა']])],
  'თუ წაგებულმა 205 ვერ დააგროვა, ორმაგი წაგებაა და დამცინავი მუსიკა ირთვება. <button type="button" id="rMock">მოსმენა</button>',
  ['ქულას თამაში თვითონ ითვლის ან მოთამაშე ამბობს. შეუმჩნეველი ქულა იკარგება და სიგნალი ირთვება.', opt('claim', [[false, 'თამაში თვითონ ითვლის'], [true, 'მოთამაშე ამბობს']])],
  ['ტყუილ პასზე თამაში გაფრთხილებს.', opt('falsePassPenalty', [[0, 'ჯარიმა არ არის'], [50, 'ჯარიმა 50']])],
];
const SURE = ['claim', 'falsePassPenalty'];
function rulesView() {
  $('rules').innerHTML = RULES.map(r => { if (typeof r === 'string') return `<li>${r}</li>`; const [t, o] = r, cur = o.id === 'claim' ? S.claim : S.g.rules[o.id];
    return `<li class="${SURE.includes(o.id) ? '' : 'open'}"><label for="r-${o.id}" style="margin:0;font-weight:400">${t}</label><select id="r-${o.id}"${net && !net.host ? ' disabled' : ''} data-r="${o.id}">${o.list.map(([v, l], i) => `<option value="${i}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select></li>`; }).join('');
}

/* ---------- events ---------- */
$('hand').onclick = e => { const b = e.target.closest('button'); if (b) pickTile(+b.dataset.i); };
const ghost = e => { const b = e.target.closest('.gh'); if (!b || !sel) return; const end = b.dataset.end, m = D.moves(S.g, S.g.hand.turn).find(m => D.same(m.t, sel) && String(m.end) === end); if (m) doPlay(m); };
$('svg').addEventListener('click', ghost); $('svg').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ghost(e); } });
$('msg').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.say) { if (net) net.send({ a: 'claim', said: +b.dataset.say }); else after(D.claim(S.g, +b.dataset.say)); } else if (note && note.run) note.run(); };
$('over').onclick = e => { if (e.target.closest('[data-next]')) nextHand(); if (e.target.closest('[data-on]')) { if (net) net.send({ a: 'playOn' }); else { snap(); D.playOn(S.g); after([]); } } };
$('bPass').onclick = () => { if (net) return net.send({ a: 'pass' }); snap(); after(D.pass(S.g, S.g.hand.turn)); };
$('bUndo').onclick = () => { if (net) return; const u = undo.pop(); if (!u) return; clearTimeout(timer); const p = JSON.parse(u); S.g = p.g; S.handId = p.handId; $('pop').innerHTML = ''; seen = S.g.hand.placed.length; after([]); };
$('bNew').onclick = () => { if (net) return; closeMenu(); snap(); clearTimeout(timer); S.g = D.newGame(S.g.rules); S.handId = uid(); seen = -1; $('pop').innerHTML = ''; after([]); };
const closeMenu = () => { const m = $('dMenu'); if (m && m.open) m.close(); };
$('mSolo').onclick = () => { if (net) return; S.mode = 'solo'; after([]); }; $('mAll').onclick = () => { if (net) return; S.mode = 'all'; clearTimeout(timer); after([]); };
$('bOpen').onclick = () => { if (net) return; S.open = !S.open; render(); }; $('bSound').onclick = () => { S.sound = !S.sound; render(); if (S.sound) sfx.score(); };
$('bRules').onclick = () => { clearTimeout(timer); rulesView(); $('dRules').showModal(); }; $('dRules').onclose = () => { render(); tick(); };
$('rules').onclick = e => { if (e.target.id === 'rMock') sfx.mock(); };
$('rules').onchange = e => { const id = e.target.dataset.r; if (!id) return; const v = RULES.find(r => r[1] && r[1].id === id)[1].list[+e.target.value][0]; if (net) return net.send({ a: 'rule', id, v }); if (id === 'claim') S.claim = v; else S.g.rules[id] = v; keep(); };
$('bFlag').onclick = openFlag; $('fCancel').onclick = () => $('dFlag').close(); $('fSave').onclick = saveFlag; $('dFlag').onclose = tick; $('fMove').onchange = chips;
$('fKind').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; chips(); } };
$('flags').onclick = e => { if (e.target.id !== 'fCopy') return; navigator.clipboard.writeText(JSON.stringify(S.flags)).then(() => { e.target.textContent = 'დაკოპირდა'; }).catch(() => {}); };
$('bMenu').onclick = () => $('dMenu').showModal();
$('dMenu').addEventListener('click', e => { if (e.target === e.currentTarget || e.target.closest('#menuGame button, #bNew')) $('dMenu').close(); });
strip.addEventListener('change', () => render());
Abacus.mount($('abacus'), [0, 1].map(t => $('sc' + t).lastElementChild), () => sfx.bead());
const ro = new ResizeObserver(() => drawBoard(!S.g.hand.over && !S.g.hand.pending && human(S.g.hand.turn))); ro.observe($('board'));
seen = S.g.hand.placed.length; render(); tick();
/* What net.js needs: put a shared table on the screen. ev = what has happened since the last picture. */
window.App = {
  rules: RULES.filter(Array.isArray).map(([text, o]) => ({ text, ...o })), defaults: D.DEFAULTS,
  table(n, g, ev, claim) {
    const fresh = !net || !S.g || g.handNo !== S.g.handNo || g.hand.placed.length < S.g.hand.placed.length;
    net = n; S.g = g; S.claim = claim; S.open = false; clearTimeout(timer); document.body.classList.add('net'); if (fresh) { seen = -1; $('pop').innerHTML = ''; }
    const keepSel = sel, keepNote = note; const quiet = !ev.length; after(ev); if (quiet && keepSel && human(g.hand.turn)) { sel = keepSel; note = keepNote; render(); }
  },
  store(d) { db = d; flush(); }, warn(t) { pop(t, true); sfx.warn(); },
};
(async () => { try { db = window.claude && window.claude.use ? await window.claude.use('db') : db; } catch (e) { db = null; } flush(); })();
}
