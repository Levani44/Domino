/* How the table and the tiles look; every phone keeps its own choice. */
{
const TABLES = [['felt', 'მაუდი', '#0f5a41'], ['night', 'ღამე', '#23233a'], ['wood', 'კაკალი', '#6b4226'], ['sea', 'ზღვა', '#14676f'], ['wine', 'ღვინო', '#6d1f35']];
const TILES = [['ivory', 'სპილოს ძვალი'], ['color', 'ფერადი'], ['ebony', 'შავი']];
const KEY = 'domino-look', $ = id => document.getElementById(id);
let v = { table: 'felt', tiles: 'ivory', ends: true };
try { v = { ...v, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) {}
if (!TABLES.some(x => x[0] === v.table)) v.table = 'felt'; if (!TILES.some(x => x[0] === v.tiles)) v.tiles = 'ivory';
function apply() {
  const r = document.documentElement; r.dataset.table = v.table; r.dataset.tiles = v.tiles; r.dataset.ends = v.ends ? 'on' : 'off';
  document.querySelector('meta[name=theme-color]').content = TABLES.find(x => x[0] === v.table)[2];
}
apply();
window.Look = {
  open(tile) { // tile(t) draws one tile; app.js knows how
    const pick = (kind, id, name, art) => `<button class="pick" data-look="${kind}" data-v="${id}" aria-pressed="${v[kind] === id}">${art}<span>${name}</span></button>`;
    $('lkBody').innerHTML = `<h3>მაგიდა</h3><div class="picks">${TABLES.map(([id, n]) => pick('table', id, n, `<i class="cloth" data-table="${id}"></i>`)).join('')}</div>
    <h3>ქვები</h3><div class="picks three">${TILES.map(([id, n]) => pick('tiles', id, n, `<i class="cloth set" data-tiles="${id}">${tile([6, 5])}${tile([3, 2])}</i>`)).join('')}</div>
    <label class="tick"><input type="checkbox" id="lkEnds"${v.ends ? ' checked' : ''}> ღია ბოლოებთან რიცხვი ეწეროს</label>`;
    if (!$('dLook').open) $('dLook').showModal();
  },
};
const save = () => { apply(); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
$('lkBody').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (!b) return; v[b.dataset.look] = b.dataset.v; save(); $('lkBody').querySelectorAll(`[data-look=${b.dataset.look}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); });
$('lkBody').addEventListener('change', e => { if (e.target.id === 'lkEnds') { v.ends = e.target.checked; save(); } });
}
