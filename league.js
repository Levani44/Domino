/* My name, the standings, and what only the league's owner may do. Talks to the server through window.Net. */
{
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LOST = 'კავშირი ვერ დამყარდა, სცადე თავიდან.', call = q => window.Net.call(q).catch(() => ({ error: LOST }));
document.body.insertAdjacentHTML('beforeend', `<dialog id="dLeague"><form method="dialog"><button class="x">დახურვა</button></form><h2>ცხრილი</h2><div id="lBody"></div><p id="lErr" class="small" role="alert"></p></dialog>
<dialog id="dName"><h2 id="pHead">მოთამაშეები</h2><div id="pBody"></div><p id="pErr" class="small" role="alert"></p></dialog>`);
const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const day = t => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`; }, pct = (w, l) => w + l ? Math.round(100 * w / (w + l)) + '%' : '';
let data = null, who = 0, bots = false, season;

/* ---------- standings ---------- */
const order = (a, b) => (b.w - b.l) - (a.w - a.l) || b.w - a.w || a.name.localeCompare(b.name, 'ka');
const head = first => `<thead><tr><th scope="col">${first}</th><th scope="col">მოგება</th><th scope="col">წაგება</th><th scope="col">%</th></tr></thead>`;
const row = (name, w, l, id, place) => `<tr${id && data.me && id === data.me.id ? ' class="me"' : ''}><th scope="row">${place ? `<i>${place}</i>` : ''}${id ? `<button data-who="${id}">${esc(name)}</button>` : esc(name)}</th><td>${w}</td><td>${l}</td><td>${pct(w, l)}</td></tr>`;
function pairs(o, title) { // the chosen player's results with, or against, everybody else
  const list = data.players.filter(p => o[who + '-' + p.id]).map(p => { const [w, l] = o[who + '-' + p.id]; return { ...p, w, l }; }).sort(order);
  return list.length ? `<table class="league">${head(title)}<tbody>${list.map(p => row(p.name, p.w, p.l, p.id)).join('')}</tbody></table>` : '';
}
function draw() {
  const d = data, list = d.players.slice().sort(order), me = list.find(p => p.id === who); if (!me) who = 0;
  const when = s => s.to ? `არქივი: ${day(s.from)} – ${day(s.to)}` : 'მიმდინარე';
  $('lBody').innerHTML = `<div class="filters">
    <label>ცხრილი<select id="lSeason">${d.seasons.slice().reverse().map(s => `<option value="${s.n}"${s.n === d.season ? ' selected' : ''}>${when(s)}</option>`).join('')}</select></label>
    <label>მოთამაშე<select id="lWho"><option value="0">ყველა</option>${list.slice().sort((a, b) => a.name.localeCompare(b.name, 'ka')).map(p => `<option value="${p.id}"${p.id === who ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  ${d.withBots || bots ? `<label class="tick"><input type="checkbox" id="lBots"${bots ? ' checked' : ''}> ჩაითვალოს თამაშები, სადაც ტვინი იჯდა</label>` : ''}`
  + (!list.length ? '<p>აქ ჯერ არც ერთი დამთავრებული პარტია არ არის. შედეგი თავისით ჩაიწერება, როცა ოთხი კაცი პარტიას ბოლომდე ითამაშებს.</p>'
    : me && who ? `<p><strong>${esc(me.name)}</strong>: ${me.w} მოგება, ${me.l} წაგება.</p>${pairs(d.vs, 'ვის წინააღმდეგ')}${pairs(d.mate, 'ვისთან წყვილში')}`
      : `<table class="league">${head('მოთამაშე')}<tbody>${list.map((p, i) => row(p.name, p.w, p.l, p.id, i + 1)).join('')}</tbody></table><p class="small">სულ ${d.games} პარტია. ზემოთ ის დგას, ვისაც მოგება წაგებაზე მეტით სჭარბობს. სახელს დააჭირე და ნახავ, ვის რამდენჯერ მოუგო.</p>`);
}
async function load() {
  $('lErr').textContent = ''; const r = await call({ a: 'league', season, bots });
  if (r.error) { $('lErr').textContent = r.error; if (!data) $('lBody').innerHTML = '<button data-l="again">თავიდან ცდა</button>'; return; }
  window.Net.owner(r.me); data = r; season = r.season; draw();
}
function open() { data = null; who = 0; season = undefined; $('lBody').innerHTML = '<p>იტვირთება…</p>'; $('dLeague').showModal(); load(); }

$('dLeague').addEventListener('click', async e => {
  const w = e.target.closest('[data-who]'); if (w) { who = +w.dataset.who; draw(); $('dLeague').scrollTop = 0; return; }
  const b = e.target.closest('[data-l]'); if (!b) return; const l = b.dataset.l;
  if (l === 'again') return load();
});
$('dLeague').addEventListener('change', e => {
  if (e.target.id === 'lSeason') { season = +e.target.value; load(); }
  if (e.target.id === 'lWho') { who = +e.target.value; draw(); }
  if (e.target.id === 'lBots') { bots = e.target.checked; load(); }
});

/* ---------- my name ---------- */
async function share(id, b, box) { // one-use link that joins another phone to the same name
  b.disabled = true; const r = await call({ a: 'link', ...(id ? { id } : {}) }); b.disabled = false; if (r.error) { box.textContent = r.error; return; }
  const url = location.origin + location.pathname + '#k=' + r.key;
  box.innerHTML = `<label for="kLink">ბმული ერთხელ მუშაობს, 24 საათის განმავლობაში. ვინც გახსნის, ის ითამაშებს სახელით „${esc(r.name)}“.</label><input id="kLink" readonly value="${esc(url)}"><button data-copy="1">დაკოპირება</button>`;
}
document.addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return; const i = b.previousElementSibling; try { await navigator.clipboard.writeText(i.value); b.textContent = 'დაკოპირდა'; } catch (x) { i.focus(); i.select(); } });
function nameForm(r) {
  const me = r.me; $('pHead').textContent = 'მოთამაშეები'; $('pErr').textContent = '';
  $('pBody').innerHTML = `<label for="pName">ჩემი სახელი</label><div class="line"><input id="pName" maxlength="14" autocomplete="nickname" value="${esc(me ? me.name : window.Net.name())}"><button class="hot" data-p="save">შენახვა</button></div>
  ${!(me && me.admin) && r.free && r.free.length ? `<p class="small">ან აირჩიე სიიდან:</p><div class="chips">${r.free.map(p => `<button data-p="pick" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>` : ''}
  <p class="small">${me ? 'სახელს რომ შეცვლი, შენი შედეგები მაინც შენთან რჩება.' : 'ერთხელ აირჩევ და ეს ტელეფონი დაიმახსოვრებს.'} ცხრილს ყველა ხედავს, ვინც საიტს გახსნის, ამიტომ გვარი არ არის საჭირო.${me && me.admin ? '' : ' სიაში სახელებს ცხრილის პატრონი ამატებს.'}</p>${me && me.admin ? '<div class="acts left"><button data-p="players">მოთამაშეების სია</button></div>' : ''}
  <div class="acts">${me ? '<button data-p="link">სხვა ტელეფონის დამატება</button>' : ''}<button data-p="close">დახურვა</button></div>`;
}
async function openName() {
  $('pHead').textContent = 'მოთამაშეები'; $('pBody').innerHTML = '<p>იტვირთება…</p>'; $('pErr').textContent = ''; if (!$('dName').open) $('dName').showModal();
  const r = await call({ a: 'me' }); window.Net.owner(r.me); nameForm(r); if (r.error) $('pErr').textContent = r.error;
}
let key = null;
async function welcome() { // opened from a #k= link; nothing happens before the button is pressed
  const m = /^#k=([0-9a-f]{32})$/.exec(location.hash); if (!m) return; key = m[1];
  $('pHead').textContent = 'ამ ტელეფონის დაკავშირება'; $('pErr').textContent = ''; $('pBody').innerHTML = '<p>ეს ბმული ამ ტელეფონს ცხრილში შენს სახელს უკავშირებს.</p><div class="acts"><button data-p="close">არა</button><button class="hot" data-p="redeem">დაკავშირება</button></div>';
  if (!$('dName').open) $('dName').showModal();
}
$('dName').addEventListener('click', async e => {
  const b = e.target.closest('[data-p]'); if (!b) return; const p = b.dataset.p; if (p === 'close') return $('dName').close();
  if (p === 'players') { $('dName').close(); return window.Admin.open('players'); }
  $('pErr').textContent = ''; if (p === 'link') return share(null, b, $('pErr'));
  b.disabled = true; const n = $('pName') ? $('pName').value.trim() : undefined, r = await call(p === 'save' ? { a: 'name', name: n } : p === 'pick' ? { a: 'pick', id: +b.dataset.id } : { a: 'redeem', key, name: n }); b.disabled = false;
  if (r.needName && !$('pName')) { $('pBody').querySelector('p').insertAdjacentHTML('afterend', '<label for="pName">ჯერ შენი სახელი ჩაწერე</label><input id="pName" maxlength="14" autocomplete="nickname">'); $('pName').focus(); return; }
  if (r.error) { $('pErr').textContent = r.error; return; }
  window.Net.name(r.me.name); window.Net.owner(r.me); if (p === 'redeem') { key = null; history.replaceState(null, '', location.pathname); $('pHead').textContent = 'მზადაა'; $('pBody').innerHTML = `<p>შენ ხარ <strong>${esc(r.me.name)}</strong>.${r.me.admin ? ' მენიუში ახლა „მართვა“ გაქვს, რომელსაც სხვა ვერავინ ხედავს.' : ''}</p><div class="acts">${r.me.admin ? '<button data-p="players">მოთამაშეების დამატება</button>' : ''}<button class="hot" data-p="close">კარგი</button></div>`; return; }
  $('dName').close();
});
$('dName').addEventListener('keydown', e => { const b = e.key === 'Enter' && { pName: 'save' }[e.target.id]; if (b) { e.preventDefault(); ($('pBody').querySelector(`[data-p=${b}]`) || $('pBody').querySelector('.hot')).click(); } });
addEventListener('hashchange', welcome);

/* The two buttons live in the page's menu; without one they go to the top bar. */
for (const [id, text, run] of [['bLeague', 'ცხრილი', open], ['bName', 'მოთამაშეები', openName]]) {
  if (!$(id)) document.querySelector('nav').insertAdjacentHTML('beforeend', `<button id="${id}">${text}</button>`);
  $(id).addEventListener('click', () => { const m = $('dMenu'); if (m && m.open) m.close(); run(); });
}
welcome();
}
