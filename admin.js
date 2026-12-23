/* The owner's page: players, tables, games, rules, standings, marked mistakes. The server checks every request again, hiding this is only tidiness. */
{
const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const call = q => window.Net.call(q).catch(() => ({ error: 'კავშირი ვერ დამყარდა, სცადე თავიდან.' }));
const TABS = { players: 'მოთამაშეები', rooms: 'მაგიდები', games: 'პარტიები', rules: 'წესები', season: 'ცხრილი', flags: 'შეცდომები' };
const KINDS = { score: 'ქულა', place: 'ქვა აქ არ იდება', allow: 'სხვაგანაც შეიძლებოდა', starter: 'სტავკა ან რიგი', end: 'ხელის ბოლო', other: 'სხვა', forced: 'დაშვებული სვლა' };
document.body.insertAdjacentHTML('beforeend', `<dialog id="dAdmin" aria-labelledby="aHead"><form method="dialog"><button class="x">დახურვა</button></form><h2 id="aHead">მართვა</h2><div id="aTabs" role="tablist"></div><p id="aErr" class="small" role="alert"></p><div id="aBody"></div></dialog>`);
let d = null, tab = 'players', edit = 0, sure = ''; // sure = the button that waits for a second press

const two = n => String(n).padStart(2, '0');
function when(t) {
  const x = new Date(t), m = Math.round((Date.now() - x) / 60000), time = two(x.getHours()) + ':' + two(x.getMinutes());
  return m < 1 ? 'ახლა' : m < 60 ? m + ' წუთის წინ' : x.toDateString() === new Date().toDateString() ? 'დღეს ' + time : `${two(x.getDate())}.${two(x.getMonth() + 1)}.${x.getFullYear()} ${time}`;
}
const ask = (a, id, label, really) => `<button data-a="${a}" data-id="${esc(id)}"${sure === a + id ? ' class="hot"' : ''}>${sure === a + id ? really : label}</button>`;
const line = (title, sub, buttons, cls = '') => `<div class="game ${cls}"><span><b>${title}</b><br>${sub}</span>${buttons}</div>`;
const none = t => `<p>${t}</p>`;

const VIEW = {
  players: () => `<p class="small">ჩაწერე, ვინც იცი რომ თამაშობს. ისინი თავის ტელეფონში სიიდან აირჩევენ.</p>
    <div class="line"><input id="aNew" maxlength="14" autocomplete="off" aria-label="ახალი სახელი" placeholder="ახალი სახელი"><button class="hot" data-a="add">დამატება</button></div>`
    + d.players.map(p => p.id === edit ? `<div class="line"><input id="aEdit" maxlength="14" autocomplete="off" aria-label="სახელის შეცვლა" value="${esc(p.name)}"><button class="hot" data-a="edited">შენახვა</button><button data-a="stop">არა</button></div>`
      : line(esc(p.name), p.admin ? 'შენ, ცხრილის პატრონი' : p.claimed ? 'ტელეფონში არჩეულია' : 'ჯერ არავის აურჩევია', `<button data-a="edit" data-id="${p.id}">შეცვლა</button>` + (p.admin ? '' : p.claimed ? ask('unlink', p.id, 'გათავისუფლება', 'ნამდვილად?') : ask('drop', p.id, 'წაშლა', 'ნამდვილად წაიშალოს?')))).join('')
    + '<p class="small">„გათავისუფლება“ მაშინ გჭირდება, როცა ვინმემ ტელეფონი გამოცვალა ან შეცდომით სხვისი სახელი აირჩია. შედეგები სახელთან რჩება.</p>',
  rooms: () => d.rooms.length ? d.rooms.map(r => line(r.code + (r.scores ? `, ხელი ${r.hand}, ${r.scores[0]}:${r.scores[1]}` : ', თამაში არ დაწყებულა'), `${[0, 2, 1, 3].map((s, i) => (i === 2 ? ' – ' : i ? ' და ' : '') + (r.seats[s] ? esc(r.seats[s].name) : 'თავისუფალი')).join('')}<br>ბოლო სვლა: ${when(r.at)}`,
      `<button data-a="see" data-id="${r.code}">გახსნა</button>` + ask('close', r.code, 'მაგიდის დახურვა', 'თამაში გაწყდეს?'))).join('') + '<p class="small">მაგიდა 14 დღის უმოქმედობის მერე თვითონ იშლება. დახურული პარტია ცხრილში არ ჩაითვლება. სხვისი ქვები აქედანაც არ ჩანს.</p>' : none('ღია მაგიდა არ არის.'),
  games: () => d.games.length ? '<p class="small">ბოლო 50 პარტია. თუ პარტია საცდელი იყო, გამორთე და ცხრილში აღარ ჩაითვლება.</p>' + d.games.map(g => line(`${esc(g.names[g.win])} და ${esc(g.names[g.win + 2])}`, `მოუგეს: ${esc(g.names[1 - g.win])} და ${esc(g.names[3 - g.win])}<br>${when(g.at)}`, `<button data-a="hide" data-id="${g.id}" data-v="${g.hidden ? '' : 1}">${g.hidden ? 'ჩაითვალოს' : 'არ ჩაითვალოს'}</button>`, g.hidden ? 'off' : '')).join('') : none('დამთავრებული პარტია ჯერ არ არის.'),
  rules: () => { const cur = id => id in d.set.rules ? d.set.rules[id] : id === 'claim' ? false : window.App.defaults[id];
    return `<p class="small">ეს წესები ახალ მაგიდებზე იმოქმედებს. უკვე გახსნილ მაგიდას არ შეეხება.</p><label class="tick"><input type="checkbox" id="aLock"${d.set.locked ? ' checked' : ''}> მაგიდასთან წესების შეცვლა აიკრძალოს</label>`
      + window.App.rules.map(r => `<label for="a-${r.id}">${r.text}</label><select id="a-${r.id}" data-rule="${r.id}">${r.list.map(([v, l], i) => `<option value="${i}"${v === cur(r.id) ? ' selected' : ''}>${l}</option>`).join('')}</select>`).join(''); },
  season: () => `<p>მიმდინარე ცხრილი დაიწყო: ${when(d.since)}. ჩათვლილი და გამორთული პარტიები „პარტიებშია“.</p><p class="small">განულებისას მიმდინარე ცხრილი არქივში გადავა და ახალი ნულიდან დაიწყება. არაფერი წაიშლება, არქივი „ცხრილში“ ყოველთვის გაიხსნება.</p><div class="acts left">${ask('reset', d.season, 'ცხრილის განულება', 'კი, განულდეს')}<button data-a="table">ცხრილის ნახვა</button></div>`,
  flags: () => d.flags.length ? '<p class="small">რაც მოთამაშეებმა „ეს ასე არ არის“ ღილაკით მონიშნეს. ამით წესები და ტვინი სწორდება.</p>' + d.flags.map(f => line(`${KINDS[f.what] || 'მონიშვნა'}${f.expected != null ? ', სწორია ' + esc(f.expected) : ''}`, `${esc(f.note) || 'ტექსტის გარეშე'}<br><small>${f.by ? esc(f.by) + ', ' : ''}${when(f.at)}</small>`, '')).join('') : none('მონიშნული შეცდომა არ არის.'),
};
function draw() {
  $('aTabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('');
  if (d) $('aBody').innerHTML = VIEW[tab]();
}
async function load() { const r = await call({ a: 'admin' }); if (r.error) { $('aErr').textContent = r.error; if (!d) $('aBody').innerHTML = ''; return false; } d = r; draw(); return true; }
function open(to) { d = null; tab = to || 'players'; edit = 0; sure = ''; $('aErr').textContent = ''; $('aBody').innerHTML = '<p>იტვირთება…</p>'; draw(); $('dAdmin').showModal(); load(); }
async function act(q) { $('aErr').textContent = ''; const r = await call(q); if (r.error) { await load(); $('aErr').textContent = r.error; return false; } edit = 0; return load(); }

$('dAdmin').addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; edit = 0; sure = ''; $('aErr').textContent = ''; draw(); $('dAdmin').scrollTop = 0; load(); return; }
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, id = b.dataset.id;
  if (['unlink', 'drop', 'close', 'reset'].includes(a) && sure !== a + id) { sure = a + id; return draw(); } sure = '';
  if (a === 'edit' || a === 'stop') { edit = a === 'edit' ? +id : 0; draw(); if (edit) { $('aEdit').focus(); $('aEdit').select(); } return; }
  if (a === 'see') { location.hash = id; if (location.hash.slice(1) === id) $('dAdmin').close(); return; }
  if (a === 'table') { $('dAdmin').close(); return $('bLeague').click(); }
  b.disabled = true;
  if (a === 'add') { const n = $('aNew').value, ok = await act({ a: 'add', name: n }); if (!ok) $('aNew').value = n; $('aNew').focus(); }
  if (a === 'edited') await act({ a: 'edit', id: edit, name: $('aEdit').value });
  if (a === 'unlink' || a === 'drop') await act({ a, id: +id });
  if (a === 'close') await act({ a: 'close', table: id });
  if (a === 'hide') await act({ a: 'hide', id, v: !!b.dataset.v });
  if (a === 'reset') await act({ a: 'reset', season: +id });
  b.disabled = false;
});
$('dAdmin').addEventListener('change', async e => {
  const r = e.target.dataset.rule; if (r) await act({ a: 'set', id: r, v: window.App.rules.find(x => x.id === r).list[+e.target.value][0] });
  if (e.target.id === 'aLock') await act({ a: 'set', id: 'locked', v: e.target.checked });
});
$('dAdmin').addEventListener('keydown', e => { const a = e.key === 'Enter' && { aNew: 'add', aEdit: 'edited' }[e.target.id]; if (a) { e.preventDefault(); $('aBody').querySelector(`[data-a=${a}]`).click(); } });
$('bAdmin').addEventListener('click', () => open());
window.Admin = { open };
// Is this the owner's phone? Asked once per visit; everybody else never sees the button.
call({ a: 'me' }).then(r => { if (!r.error) window.Net.owner(r.me); });
}
