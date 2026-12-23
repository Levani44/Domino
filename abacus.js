/* One big abacus for both teams. A move is counted the way a hand does it: beads slide along one wire at a time,
   and a full count on a wire goes back while one bead is added on the next. The number of a team always equals what its wires show.
   The wires stand upright. The left three are the first team's, the right three the second team's, mirrored: fives outermost, then tens, then hundreds.
   Beads wait at the top and are pulled down to be counted. */
{
// What one bead is worth on each wire, from the middle of the abacus outwards, and how many beads there make one on the wire before.
const WORTH = [100, 10, 5], FULL = [10, 10, 2];
const BEADS = 10, DARK = [4, 5]; // the two middle beads are dark, as on a real one
const STEP = 340;

const slow = matchMedia('(prefers-reduced-motion: reduce)');
let box = null, wires = [], out = [], onBead = () => {};
const at = [null, null], want = [null, null], queue = [[], []], timer = [0, 0];

const wire = (n, cls) => `<div class="wire ${cls}">${Array.from({ length: n }, (_, i) => `<i${DARK.includes(i) ? ' class="dark"' : ''}></i>`).join('')}</div>`;
function mount(el, numbers, bead) {
  box = el; out = numbers; if (bead) onBead = bead;
  el.innerHTML = [0, 1].map(t => WORTH.map(() => wire(BEADS, 't' + t)).join('')).join('<div class="wire gap"></div>')
    + [...[...WORTH].reverse().map(v => `<b class="l0">${v}</b>`), '<b></b>', ...WORTH.map(v => `<b class="l1">${v}</b>`)].join('');
  wires = [[...el.querySelectorAll('.t0')].reverse(), [...el.querySelectorAll('.t1')]]; // both start in the middle, with the hundreds
}
function digits(n) { // beads on each wire, hundreds first
  return WORTH.map((v, i) => { const k = i ? Math.floor(n / v) : Math.min(BEADS, Math.floor(n / v)); n -= k * v; return k; });
}
const worth = d => d.reduce((s, k, i) => s + k * WORTH[i], 0);
function steps(from, add) { // the positions between two numbers when points are added
  const d = from.slice(), res = [], push = () => res.push(d.slice());
  const put = (i, k) => {
    while (k > 0) {
      const n = Math.min(k, FULL[i] - d[i]); d[i] += n; k -= n; if (n) push();
      if (d[i] === FULL[i] && i > 0) { // a full count goes back, one more on the next wire
        d[i] = 0; d[i - 1]++; push(); if (d[i - 1] === FULL[i - 1] && i > 1) { d[i - 1] = 0; d[i - 2]++; push(); }
      } else if (!n) return;
    }
  };
  digits(add).map((k, i) => [i, k]).reverse().forEach(([i, k]) => put(i, k));
  return res;
}
function draw(t, d) {
  at[t] = d;
  wires[t].forEach((w, i) => [...w.children].forEach((b, k) => { b.style.top = k < d[i] ? `calc(100% - ${k + 1} * var(--bead))` : `calc(${BEADS - 1 - k} * var(--bead))`; }));
  out[t].textContent = queue[t].length ? worth(d) : want[t];
}
function run(t) {
  const d = queue[t].shift(); if (!d) { timer[t] = 0; box.classList.toggle('busy', !!(timer[0] || timer[1])); out[t].classList.remove('up'); return; }
  box.classList.add('busy'); draw(t, d); onBead(); timer[t] = setTimeout(run, STEP, t);
}
function set(t, n) {
  if (n === want[t]) return; const was = want[t]; want[t] = n;
  const end = digits(n);
  if (was === null || n < was || slow.matches || document.hidden) { clearTimeout(timer[t]); timer[t] = 0; queue[t] = []; out[t].classList.remove('up'); draw(t, end); return; }
  const last = queue[t].length ? queue[t][queue[t].length - 1] : at[t];
  queue[t].push(...steps(last, Math.max(0, n - worth(last)))); out[t].classList.add('up');
  if (!timer[t]) run(t);
}
window.Abacus = { mount, set, steps, digits, worth };
}
