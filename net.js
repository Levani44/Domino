/* Four phones, one table: sitting down, sending moves, receiving what others did. The tiles of the others never reach this phone. */
{
const API = window.DOMINO_API, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const load = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let token = load('domino-token'); if (!token) { token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); save('domino-token', token); }
let free = []; // names from the owner's list that nobody has taken yet
const known = r => { if (r && r.free) free = r.free; if (r && r.me) save('domino-name', r.me.name); };
let code = null, last = null, busy = false, run = 0, bad = 0, heard = -1; // heard = the last voice message this phone has had

async function call(q, signal) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...q, token, code }), signal });
  if (!r.ok) throw Error('HTTP ' + r.status); return r.json();
}
App.store({ doc: path => ({ set: async data => { const r = await call({ a: 'log', col: path.split('/')[0], data }); if (r.error) throw Error(r.error); } }) });

window.Net = { call, owner(me) { document.body.classList.toggle('owner', !!(me && me.admin)); }, name(v) { if (v) save('domino-name', v); return load('domino-name') || ''; } };
if (!$('bNet')) document.querySelector('nav').insertAdjacentHTML('afterbegin', '<button id="bNet">ოთხი ტელეფონით</button>');
const label = t => { ($('bNet').querySelector('span') || $('bNet')).textContent = t; };
document.body.insertAdjacentHTML('beforeend', `<dialog id="dNet"><h2 id="nHead">ოთხი ტელეფონით</h2><div id="nBody"></div><p id="nErr" class="small" role="alert"></p></dialog>`);
const box = $('dNet'), err = t => { $('nErr').textContent = t || ''; };

function start() {
  $('nHead').textContent = 'ოთხი ტელეფონით';
  $('nBody').innerHTML = `<p>გახსენი მაგიდა და ბმული დანარჩენებს გაუგზავნე. თითოეული თავის ტელეფონში მხოლოდ თავის ქვებს ხედავს.</p>
  <div class="acts left"><button class="hot" data-n="create">მაგიდის გახსნა</button></div>
  <label for="nCode">ან ჩაწერე მაგიდის კოდი</label><input id="nCode" maxlength="6" autocomplete="off" autocapitalize="characters">
  <div class="acts"><button data-n="close">დახურვა</button><button data-n="enter">შესვლა</button></div>`;
}
const link = () => location.origin + location.pathname + '#' + code;
function lobby() {
  const s = last, nm = $('nName') ? $('nName').value : load('domino-name') || '', focus = document.activeElement && document.activeElement.id === 'nName', full = s.seats.every(Boolean);
  $('nHead').textContent = 'მაგიდა ' + s.code;
  const seat = i => { const x = s.seats[i], mine = s.me === i;
    return `<div class="sit${mine ? ' me' : ''}"><b>${x ? esc(x.name) : 'თავისუფალი'}</b>${mine ? '<span>შენ</span>' : ''}
    ${!x || x.bot ? `<button data-n="sit" data-s="${i}">აქ ვჯდები</button>` : ''}${x && x.mine ? `<button data-n="sit" data-s="${i}">აქედან ვითამაშებ</button>` : ''}${s.host && !x ? `<button data-n="bot" data-s="${i}">ტვინი დაჯდეს</button>` : ''}${s.host && x && !mine ? `<button data-n="free" data-s="${i}">გათავისუფლება</button>` : ''}</div>`; };
  $('nBody').innerHTML = `<label for="nName">შენი სახელი</label><input id="nName" maxlength="14" autocomplete="nickname" value="${esc(nm)}">${free.length && s.me < 0 ? `<div class="chips">${free.map(p => `<button data-n="pick" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>` : ''}
  <div class="pairs"><section><h3>პირველი წყვილი</h3>${seat(0)}${seat(2)}</section><section><h3>მეორე წყვილი</h3>${seat(1)}${seat(3)}</section></div>
  <label for="nLink">ეს ბმული გაუგზავნე დანარჩენებს</label><input id="nLink" readonly value="${esc(link())}">
  <div class="acts left"><button data-n="share">ბმულის გაგზავნა</button></div>
  <p class="small">${s.host ? (full ? 'ყველა ადგილი შევსებულია.' : 'დაწყება შეგიძლია, როცა ოთხივე ადგილი შეივსება. ვინც გაკლიათ, მის ადგილას ტვინი დასვი.') : 'თამაშს მაგიდის გამხსნელი იწყებს.'}</p>
  <div class="acts"><button data-n="quit">გასვლა</button>${s.host ? `<button class="hot" data-n="start"${full ? '' : ' disabled'}>დაწყება</button>` : ''}</div>`;
  if (focus) { const e = $('nName'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); }
}
const paint = ev => App.table({ me: last.me, host: last.host && !last.locked, busy, names: last.seats.map(x => x ? x.name : 'ცარიელი'), bots: last.seats.map(x => !!(x && x.bot)), send }, last.g, ev, last.claim);
function show(s) {
  const seen = last ? last.n : null; last = s; bad = 0; err('');
  if (!s.g) { lobby(); if (!box.open) box.showModal(); return; }
  if (box.open && !box.dataset.stay) box.close();
  Voice.table(s.me, s.seats, msgs => call({ a: 'voice', msgs }).catch(() => {}));
  if (box.open) seats();
  paint(seen === null ? [] : s.ev.filter(e => e.n > seen).flatMap(e => e.ev));
  label('მაგიდა ' + s.code);
}
function seats() { lobby(); $('nBody').querySelectorAll('[data-n=start]').forEach(b => b.remove()); $('nBody').insertAdjacentHTML('beforeend', '<div class="acts"><button data-n="close" class="hot">თამაშში დაბრუნება</button></div>'); }

// Newer pictures replace older ones; an answer that arrives late is ignored.
const take = s => { if (!s || s.same) return; if (last && s.v <= last.v && s.code === last.code) return; show(s); };
async function send(q) {
  if (busy) return; busy = true; if (last && last.g) paint([]);
  let r; try { r = await call({ ...q, n: last ? last.n : 0 }); } catch (e) { r = { error: 'კავშირი ვერ დამყარდა, სცადე თავიდან.' }; }
  busy = false;
  if (r.error) { err(r.error); if (last && last.g) { paint([]); App.warn(r.error); } return r; }
  take(r); if (last && last.g) paint([]);
  return r;
}
async function listen() {
  const id = ++run;
  while (id === run && code) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 40000);
    try {
      const r = await call({ a: 'wait', v: last ? last.v : 0, n: last ? last.n : 0, heard }, stop.signal);
      if (id !== run) return;
      if (r.gone) { err(r.error); code = null; last = null; start(); if (!box.open) box.showModal(); return; }
      if (r.error) throw Error(r.error); bad = 0; take(r); if (r.heard != null) { heard = r.heard; if (last && last.g) { Voice.ready(); Voice.got(r.voice); } }
    } catch (e) { if (++bad === 3 && last && last.g) App.warn('კავშირი წყდება, ვცდი თავიდან…'); await new Promise(r => setTimeout(r, Math.min(8000, 800 * bad))); }
    clearTimeout(t);
  }
}
function enter(c) { code = c; last = null; try { history.replaceState(null, '', '#' + c); } catch (e) {} $('nHead').textContent = 'მაგიდა ' + c; $('nBody').innerHTML = '<p>ვუკავშირდები…</p>'; if (!box.open) box.showModal(); listen();
  call({ a: 'me' }).then(r => { known(r); window.Net.owner(r.me); if (last && !last.g) { if ($('nName') && !$('nName').value) $('nName').value = load('domino-name') || ''; lobby(); } }).catch(() => {}); }

$('bNet').onclick = () => { err(''); const m = $('dMenu'); if (m && m.open) m.close(); if (last && last.g) { box.dataset.stay = '1'; seats(); } else if (last) lobby(); else start(); box.showModal(); };
box.onclose = () => { delete box.dataset.stay; }; box.addEventListener('cancel', e => { if (last && !last.g) e.preventDefault(); });
box.addEventListener('click', async e => {
  const b = e.target.closest('[data-n]'); if (!b) return; const n = b.dataset.n, s = +b.dataset.s; err('');
  if (n === 'close') return box.close();
  if (n === 'create') { b.disabled = true; try { code = null; const r = await call({ a: 'create' }); if (r.error) { err(r.error); b.disabled = false; return; } enter(r.code); } catch (x) { err('კავშირი ვერ დამყარდა, სცადე თავიდან.'); b.disabled = false; } return; }
  if (n === 'enter') { const c = $('nCode').value.trim().toUpperCase(); return /^[A-Z2-9]{6}$/.test(c) ? enter(c) : err('კოდი 6 ნიშნისგან შედგება.'); }
  if (n === 'pick') { const r = await call({ a: 'pick', id: +b.dataset.id }).catch(() => ({ error: 'კავშირი ვერ დამყარდა, სცადე თავიდან.' })); if (r.error) err(r.error); known(r); if (r.me) $('nName').value = r.me.name; call({ a: 'me' }).then(x => { known(x); if (last && !last.g) lobby(); }).catch(() => {}); return; }
  if (n === 'sit') { const v = $('nName').value.trim(); if (!v) { err('ჯერ სახელი ჩაწერე.'); $('nName').focus(); return; } const x = await send({ a: 'join', seat: s, name: v }); if (x && !x.error && x.me >= 0) save('domino-name', x.seats[x.me].name); return; }
  if (n === 'share') { try { if (navigator.share) await navigator.share({ title: 'დომინო', url: link() }); else { await navigator.clipboard.writeText(link()); b.textContent = 'ბმული დაკოპირდა'; } } catch (x) {} return; }
  if (n === 'quit') { await send({ a: 'leave' }); run++; code = null; try { history.replaceState(null, '', location.pathname); } catch (x) {} location.reload(); return; }
  send({ a: n, seat: s });
});
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (/^[A-Z2-9]{6}$/.test(c) && c !== code) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && code) listen(); });
const c0 = location.hash.slice(1).toUpperCase(); if (/^[A-Z2-9]{6}$/.test(c0)) enter(c0);
}
