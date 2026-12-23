/* One big abacus for both teams. A move is counted the way a hand does it: beads slide over one wire at a time,
   and ten beads on a wire go back while one is added on the next. The number beside a team always equals what its wires show. */
{
// Change the layout here: what one bead on each wire is worth, top to bottom, for each team.
const WIRES = [[100, 10, 1], [100, 10, 1]];
const BEADS = 10, DARK = [4, 5]; // the two middle beads are dark, as on a real one
const STEP = 340;

const slow = matchMedia('(prefers-reduced-motion: reduce)');
let box = null, wires = [], out = [], onBead = () => {};
const at = [null, null], want = [null, null], queue = [[], []], timer = [0, 0];

const wire = (n, cls) => `<div class="wire ${cls}">${Array.from({ length: n }, (_, i) => `<i${DARK.includes(i) ? ' class="dark"' : ''}></i>`).join('')}</div>`;
function mount(el, numbers, bead) {
  box = el; out = numbers; if (bead) onBead = bead;
  el.innerHTML = WIRES.map((w, t) => w.map(() => wire(BEADS, 't' + t)).join('')).join('<div class="wire gap"></div>');
  wires = [0, 1].map(t => [...el.querySelectorAll('.t' + t)]);
}
function digits(t, n) { // beads on each wire, highest value first
  return WIRES[t].map((v, i) => { const k = i ? Math.floor(n / v) : Math.min(BEADS, Math.floor(n / v)); n -= k * v; return k; });
}
const worth = (t, d) => d.reduce((s, k, i) => s + k * WIRES[t][i], 0);
function steps(t, from, add) { // the positions between two numbers when points are added
  const d = from.slice(), res = [], push = () => res.push(d.slice());
  const put = (i, k) => {
    while (k > 0) {
      const n = Math.min(k, BEADS - d[i]); d[i] += n; k -= n; if (n) push();
      if (d[i] === BEADS && i > 0) { // full wire: back it goes, one more on the wire above
        d[i] = 0; d[i - 1]++; push(); if (d[i - 1] === BEADS && i > 1) { d[i - 1] = 0; d[i - 2]++; push(); }
      } else if (!n) return;
    }
  };
  digits(t, add).map((k, i) => [i, k]).reverse().forEach(([i, k]) => put(i, k));
  return res;
}
function draw(t, d) {
  at[t] = d;
  wires[t].forEach((w, i) => [...w.children].forEach((b, k) => { b.style.left = k < d[i] ? `calc(${k} * var(--bead))` : `calc(100% - ${BEADS - k} * var(--bead))`; }));
  out[t].textContent = worth(t, d);
}
function run(t) {
  const d = queue[t].shift(); if (!d) { timer[t] = 0; box.classList.toggle('busy', !!(timer[0] || timer[1])); out[t].classList.remove('up'); return; }
  box.classList.add('busy'); draw(t, d); onBead(); timer[t] = setTimeout(run, STEP, t);
}
function set(t, n) {
  if (n === want[t]) return; const was = want[t]; want[t] = n;
  const end = digits(t, n);
  if (was === null || n < was || slow.matches || document.hidden) { clearTimeout(timer[t]); timer[t] = 0; queue[t] = []; out[t].classList.remove('up'); draw(t, end); return; }
  const last = queue[t].length ? queue[t][queue[t].length - 1] : at[t];
  queue[t].push(...steps(t, last, n - was)); out[t].classList.add('up');
  if (!timer[t]) run(t);
}
window.Abacus = { mount, set, steps, digits, worth };
}
