/* What makes the table feel alive: a knock when somebody passes, a light on the side whose turn it is, a cue for the player it is. */
{
const layer = document.createElement('div'); layer.id = 'fx'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// `el` is the player's place on the screen; `text` is what they say.
function knock(el, text) {
  if (!el || document.hidden) return; const r = el.getBoundingClientRect(), m = 74;
  const x = Math.min(innerWidth - m, Math.max(m, r.left + r.width / 2)), y = Math.min(innerHeight - m, Math.max(m, r.top + r.height / 2));
  const k = document.createElement('div'); k.className = 'knock'; k.style.left = x + 'px'; k.style.top = y + 'px';
  k.innerHTML = '<i></i><i></i><svg><use href="#i-knock"/></svg><b></b>'; k.lastChild.textContent = text; layer.append(k); setTimeout(() => k.remove(), 1500);
  if (calm.matches) return; const t = document.getElementById('table'); t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake');
}
// Points just written, beside the player who made them and never over the tiles on the table.
function points(el, text, team) {
  if (!el || document.hidden) return; const p = document.createElement('div');
  let r = el.getBoundingClientRect(); if (!r.width) r = document.getElementById('sc' + team).getBoundingClientRect(); // the last tile of a hand: the player's row is already gone
  layer.querySelectorAll('.got-pts').forEach(x => x.remove());
  p.className = 'got-pts t' + team; p.textContent = text; p.style.left = r.left + r.width / 2 + 'px'; p.style.top = r.top + r.height / 2 + 'px'; layer.append(p); setTimeout(() => p.remove(), 1500);
}
function party() { // the game is won: tiles rain for a moment
  if (calm.matches || document.hidden) return; const box = document.createElement('div'); box.className = 'party';
  box.innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37 + 5) % 100}%;--d:${(i * 53) % 900}ms;--r:${(i * 97) % 360}deg;--s:${.6 + (i % 5) * .14}" class="c${i % 4}"></i>`).join('');
  layer.append(box); setTimeout(() => box.remove(), 4200);
}
const TITLE = document.title;
let was = null;
// Called on every picture. `key` names the turn, null when it is not this player's. Returns true once for each new turn.
function turn(key, loud) {
  document.body.classList.toggle('mine', key !== null);
  if (loud) document.title = key !== null ? '● შენი სვლაა' : TITLE;
  const fresh = key !== null && key !== was; was = key;
  if (fresh && loud && navigator.vibrate) { try { navigator.vibrate([60, 60, 60]); } catch (e) {} }
  return fresh;
}
window.Fx = { knock, points, party, turn };
}
