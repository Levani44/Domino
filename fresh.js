/* Browsers may keep an old page for ten minutes. Ask for the newest one when the page opens or comes back to the front, and move to it. A game in progress goes on: it lives on the server or in this browser's storage. */
{
const of = html => (/app\.js\?v=([0-9a-f]+)/.exec(html) || [])[1], mine = of(document.documentElement.innerHTML);
let asked = 0;
async function look() {
  if (!mine || document.hidden || Date.now() - asked < 60000 || document.querySelector('dialog[open] input')) return; asked = Date.now();
  try {
    const v = of(await (await fetch(location.pathname + '?t=' + asked, { cache: 'no-store' })).text());
    if (!v || v === mine || sessionStorage.getItem('fresh') === v) return; // once per version, so it can never go round in circles
    sessionStorage.setItem('fresh', v); location.replace(location.pathname + '?v=' + v + location.hash);
  } catch (e) {}
}
look(); document.addEventListener('visibilitychange', look);
}
