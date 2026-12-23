/* Moving tiles with a finger: sideways puts them in another order in the hand, up onto the table plays them. */
{
// hooks: lift(i) a tile leaves the hand, over(x, y), back() it returns, drop(i, x, y), order(from, to), end()
window.Drag = function (box, hooks) {
  let st = null, ate = -1e9;
  const shift = to => st.all.forEach((b, j) => { if (b === st.b) return; const w = st.step; b.style.transform = to === null ? '' : j > st.from && j <= to ? `translateX(${-w}px)` : j < st.from && j >= to ? `translateX(${w}px)` : ''; });
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b || st || e.button) return; const all = [...box.children], r = all.map(x => x.getBoundingClientRect()), from = all.indexOf(b);
    st = { b, all, from, to: from, x: e.clientX, y: e.clientY, id: e.pointerId, mid: r.map(q => q.left + q.width / 2), top: r[from].top, step: r.length > 1 ? Math.abs(r[1].left - r[0].left) : 0, on: false, out: false };
  });
  addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return; const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) { if (Math.hypot(dx, dy) < 9) return; st.on = Drag.busy = true; st.b.classList.add('drag'); box.classList.add('dragging'); }
    const out = e.clientY < st.top - 14; // the finger is above the hand
    st.b.style.transform = `translate(${dx}px,${dy - (out ? 46 : 0)}px) scale(${out ? .9 : 1.08})`; // stays visible above the finger
    if (out !== st.out) { st.out = out; if (out) { shift(null); hooks.lift(+st.b.dataset.i); } else hooks.back(); }
    if (out) return hooks.over(e.clientX, e.clientY - 46);
    const x = st.mid[st.from] + dx; st.to = st.mid.reduce((n, m, j) => Math.abs(m - x) < Math.abs(st.mid[n] - x) ? j : n, st.from); shift(st.to);
  });
  const finish = (e, ok) => {
    if (!st || e.pointerId !== st.id) return; const s = st; st = null; if (!s.on) return; ate = performance.now(); Drag.busy = false; box.classList.remove('dragging');
    s.all.forEach(b => { b.style.transform = ''; b.classList.remove('drag'); });
    if (ok && s.out) hooks.drop(+s.b.dataset.i, e.clientX, e.clientY - 46); else { if (s.out) hooks.back(); if (ok && s.to !== s.from) hooks.order(s.from, s.to); }
    hooks.end();
  };
  addEventListener('pointerup', e => finish(e, true)); addEventListener('pointercancel', e => finish(e, false));
  addEventListener('pointerdown', () => { ate = -1e9; }, true); // a new touch is a new intention
  document.addEventListener('click', e => { if (e.isTrusted && performance.now() - ate < 350) { ate = -1e9; e.stopPropagation(); e.preventDefault(); } }, true);
};
Drag.busy = false;
}
