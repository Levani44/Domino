/* Looking at the table: two fingers, the wheel or the buttons. Smaller than 1 gives the line of tiles more room, so it unfolds;
   bigger than 1 magnifies, and one finger moves the picture. */
{
const svg = document.getElementById('svg'), board = document.getElementById('board'), MIN = .5, MAX = 2.6;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let z = 1, cx = 0, cy = 0, fit = [-7, -4, 14, 8], now = null, raf = 0, whole = false, redraw = () => {};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function goal() {
  const k = whole ? 1 : Math.max(1, z), w = fit[2] / k, h = fit[3] / k, mx = fit[0] + fit[2] / 2, my = fit[1] + fit[3] / 2;
  cx = clamp(cx, -(fit[2] - w) / 2, (fit[2] - w) / 2); cy = clamp(cy, -(fit[3] - h) / 2, (fit[3] - h) / 2);
  return [mx + cx - w / 2, my + cy - h / 2, w, h];
}
const put = v => { now = v; svg.setAttribute('viewBox', v.map(x => x.toFixed(3)).join(' ')); };
function go(quick) {
  cancelAnimationFrame(raf); const to = goal(); if (quick || !now || document.hidden || calm.matches) return put(to);
  if (to.every((x, i) => Math.abs(x - now[i]) < .001)) return;
  const from = now, t0 = performance.now(), step = t => { const k = clamp((t - t0) / 320, 0, 1), e = 1 - (1 - k) ** 3; put(from.map((x, i) => x + (to[i] - x) * e)); if (k < 1) raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
}
const unit = () => { const r = svg.getBoundingClientRect(), v = now || fit; return Math.max(v[2] / (r.width || 1), v[3] / (r.height || 1)); }; // table units in one pixel
function zoomTo(n, x, y, quick) { // x, y: the point on the screen that should stay where it is
  const was = z; n = clamp(n, MIN, MAX); if (Math.abs(n - 1) < .04) n = 1; if (n === was) return; const r = svg.getBoundingClientRect(), u = unit();
  z = n;
  if (n > 1 && x != null) { const k = 1 - Math.max(1, was) / n; cx += (x - r.left - r.width / 2) * u * k; cy += (y - r.top - r.height / 2) * u * k; }
  if (n <= 1) cx = cy = 0;
  document.body.classList.toggle('zoomed', z !== 1); if (Math.min(1, was) !== Math.min(1, n)) redraw(); go(quick);
}
const reset = () => { cx = cy = 0; zoomTo(1); go(); };

/* fingers */
const pts = new Map(); let pinch = null, moved = false;
board.addEventListener('pointerdown', e => { if (e.target.closest('#over,#zoom')) return; pts.set(e.pointerId, e); if (pts.size === 1) moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, z }; moved = true; } });
addEventListener('pointermove', e => {
  const old = pts.get(e.pointerId); if (!old) return;
  if (pts.size === 2 && pinch) { pts.set(e.pointerId, e); const [a, b] = [...pts.values()]; zoomTo(pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, true); return; }
  if (pts.size === 1 && z > 1 && (moved || Math.hypot(e.clientX - old.clientX, e.clientY - old.clientY) > 6)) { moved = true; const u = unit(); cx -= (e.clientX - old.clientX) * u; cy -= (e.clientY - old.clientY) * u; pts.set(e.pointerId, e); go(true); }
});
const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
board.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true); // the end of a drag is not a tap
board.addEventListener('wheel', e => { e.preventDefault(); zoomTo(z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY, true); }, { passive: false });
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault()); // Safari would enlarge the whole page
document.getElementById('zoom').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.z === '0') return reset(); const r = svg.getBoundingClientRect(); zoomTo(z * (b.dataset.z === '+' ? 1.3 : 1 / 1.3), r.left + r.width / 2, r.top + r.height / 2); });

window.View = {
  room: () => Math.min(1, z), // below 1 the line may use more of the table
  show(box, all) { fit = box; whole = !!all; go(); }, // all: the places to choose from must be seen, however big the picture was
  hand() { if (z > 1) reset(); }, // a new hand starts with the whole table in sight
  onroom(f) { redraw = f; },
};
}
