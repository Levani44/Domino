/* Voice between the phones of one table. Each pair of phones is connected directly (WebRTC); the server only passes the few messages that set it up.
   Nothing starts before somebody turns a microphone on, and the microphone is closed again when it is not used. */
{
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], IDLE = 60000, TRY = 15000, TRIES = 4;
const icon = '<svg class="ic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/></svg>';
document.getElementById('table').insertAdjacentHTML('beforeend', `<div id="voice" role="group" aria-label="ხმა" hidden>
  <button id="vTalk" aria-label="დააჭირე და ილაპარაკე">${icon}</button>
  <button id="vOpen" role="switch" aria-checked="false" aria-label="მიკროფონი სულ ჩართული"><i></i></button></div><div id="vNote" role="status" hidden></div>`);
const $ = id => document.getElementById(id), sid = [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
let post = null, me = -1, seats = [], used = false, greeted = false; // used = voice is on at this table
let mic = null, asking = null, held = false, open = false, idle = 0, note = 0;
const peers = new Map(); // seat -> { sid, pc, sender, chan, audio, n, tries, timer, live }

const say = t => { const e = $('vNote'); e.textContent = t; e.hidden = false; clearTimeout(note); note = setTimeout(() => { e.hidden = true; }, 5000); };
const others = () => seats.map((x, i) => x && !x.bot && i !== me ? i : -1).filter(i => i >= 0);
const talking = () => !!(mic && (held || open));
const mark = (seat, on) => { const el = $('seat' + ((seat - me + 4) % 4)); if (el) el.classList.toggle('talks', on); };

/* ---------- connections ---------- */
function drop(s, forget) {
  const p = peers.get(s); if (!p) return; clearTimeout(p.timer); mark(s, false);
  if (p.pc) { p.pc.onconnectionstatechange = null; p.pc.close(); p.pc = null; } p.audio.srcObject = null; p.live = false; if (forget) peers.delete(s);
}
function peer(s) { let p = peers.get(s); if (!p) { p = { audio: new Audio(), n: 0, tries: 0 }; p.audio.autoplay = true; p.audio.playsInline = true; peers.set(s, p); } return p; }
function build(s) {
  drop(s); const p = peer(s), pc = p.pc = new RTCPeerConnection({ iceServers: ICE });
  pc.ontrack = e => { p.audio.srcObject = new MediaStream([e.track]); play(p); };
  pc.onconnectionstatechange = () => {
    if (p.pc !== pc) return; const st = pc.connectionState;
    if (st === 'connected') { clearTimeout(p.timer); p.tries = 0; p.live = true; tell(p); }
    if (st === 'disconnected') again(s, 5000); if (st === 'failed') again(s, 500);
  };
  const wire = c => { p.chan = c; c.onopen = () => tell(p); c.onmessage = e => { if (p.chan === c) mark(s, e.data === '1'); }; c.onclose = () => mark(s, false); };
  pc.ondatachannel = e => wire(e.channel); again(s, TRY); return { p, pc, wire };
}
// Tries again after a while unless it has connected by then.
function again(s, ms) {
  const p = peer(s); clearTimeout(p.timer); p.timer = setTimeout(() => {
    if (p.pc && p.pc.connectionState === 'connected') return; p.live = false; p.sid = undefined; mark(s, false);
    if (++p.tries >= TRIES) { drop(s); if (seats[s]) say(`${seats[s].name}: ხმა ვერ დაუკავშირდა.`); p.tries = 0; return; }
    connect(s);
  }, ms);
}
// The phone with the lower seat always makes the offer, so two offers never cross.
const connect = s => { if (me < s) return offer(s); send([[s, { hi: 1, need: 1 }]]); again(s, TRY); };
const send = list => { if (post && list.length) post(list.map(([to, data]) => ({ to, data: { ...data, sid } }))); };
const gathered = pc => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
async function offer(s) {
  const { p, pc, wire } = build(s), n = p.n = Date.now();
  try {
    p.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender; wire(pc.createDataChannel('m')); if (mic) await p.sender.replaceTrack(mic);
    await pc.setLocalDescription(await pc.createOffer()); await gathered(pc); if (p.pc === pc) send([[s, { offer: pc.localDescription.sdp, n, to: p.sid }]]);
  } catch (e) { console.error(e); }
}
async function answer(s, d) {
  const { p, pc } = build(s); p.sid = d.sid; p.n = d.n;
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: d.offer }); const t = pc.getTransceivers()[0]; t.direction = 'sendrecv'; p.sender = t.sender; if (mic) await p.sender.replaceTrack(mic);
    await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); if (p.pc === pc) send([[s, { answer: pc.localDescription.sdp, n: d.n }]]);
  } catch (e) { console.error(e); }
}
async function got(from, d) {
  if (me < 0 || from === me || !seats[from] || !d || typeof d !== 'object') return; const p = peer(from);
  if (d.hi) { // a phone has just opened the page, or wants to be connected
    if (!d.need && !used) return; used = true; p.sid = d.sid;
    if (me < from) { if (!p.pc || p.live || Date.now() - p.n > 4000) offer(from); } else if (!d.need) connect(from);
  } else if (typeof d.offer === 'string' && me > from) { if (d.to && d.to !== sid) return; used = true; await answer(from, d); }
  else if (typeof d.answer === 'string' && p.pc && p.n === d.n && p.pc.signalingState === 'have-local-offer') { p.sid = d.sid; await p.pc.setRemoteDescription({ type: 'answer', sdp: d.answer }).catch(console.error); }
}

/* ---------- hearing ---------- */
// Phones may refuse sound before the first touch; then the next touch starts it.
const play = p => { if (p.audio.srcObject) p.audio.play().then(() => { p.wait = false; }, () => { p.wait = true; }); };
for (const t of ['pointerup', 'click', 'keyup']) document.addEventListener(t, () => { for (const p of peers.values()) if (p.wait) play(p); }, true);

/* ---------- speaking ---------- */
const tell = p => { if (p.chan && p.chan.readyState === 'open') p.chan.send(talking() ? '1' : '0'); };
function show() {
  const on = talking(); $('vTalk').classList.toggle('on', on); $('vTalk').classList.toggle('ask', !!asking); $('vTalk').setAttribute('aria-pressed', on); $('vOpen').setAttribute('aria-checked', open);
  if (mic) mic.enabled = on; for (const p of peers.values()) tell(p);
  clearTimeout(idle); if (mic && !on) idle = setTimeout(close, IDLE);
}
function close() { if (!mic) return; mic.onended = null; mic.stop(); mic = null; for (const p of peers.values()) if (p.pc && p.sender) p.sender.replaceTrack(null).catch(() => {}); show(); }
const WHY = { NotAllowedError: 'მიკროფონი აკრძალულია. ნება ბრაუზერის პარამეტრებში მიეცი.', NotFoundError: 'მიკროფონი ვერ ვიპოვე.' };
async function getMic() {
  if (mic) return true; if (asking) return asking;
  if (!navigator.mediaDevices || !window.RTCPeerConnection) { say('ამ ბრაუზერში ხმა არ მუშაობს. გახსენი ბმული Safari-ში ან Chrome-ში.'); return false; }
  asking = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(st => {
    mic = st.getAudioTracks()[0]; mic.enabled = false; mic.onended = () => { mic = null; held = open = false; show(); };
    for (const p of peers.values()) if (p.pc && p.sender) p.sender.replaceTrack(mic).catch(() => {}); return true;
  }, e => { say(WHY[e.name] || 'მიკროფონი ვერ ჩაირთო.'); return false; });
  show(); const ok = await asking; asking = null; return ok;
}
async function start() {
  const first = !mic, ok = await getMic(); if (ok && me < 0) { close(); return false; }
  if (ok) { used = true; for (const s of others()) { const p = peers.get(s); if (!p || !p.pc) connect(s); } } show(); return ok && first;
}
async function press() { held = true; show(); if (await start() && !held && !open) say('ახლა დააჭირე და გეჭიროს, სანამ ლაპარაკობ.'); }
const release = () => { if (held) { held = false; show(); } };
const talk = $('vTalk');
talk.addEventListener('pointerdown', e => { if (e.button) return; try { talk.setPointerCapture(e.pointerId); } catch (x) {} press(); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) talk.addEventListener(t, release);
talk.addEventListener('contextmenu', e => e.preventDefault()); talk.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // no text selection or menu while holding
talk.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(); } });
talk.addEventListener('keyup', release);
$('vOpen').onclick = async () => { open = !open; show(); if (open) { await start(); if (!mic) { open = false; show(); } } };
document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
addEventListener('pagehide', () => { for (const s of [...peers.keys()]) drop(s, true); });

window.Voice = {
  // Called with every picture of the table: who sits where. `f` sends messages to other seats.
  table(m, list, f) {
    post = f; const was = seats; if (m !== me) { for (const s of [...peers.keys()]) drop(s, true); me = m; greeted = false; }
    seats = list; $('voice').hidden = me < 0 || !others().length;
    for (const s of [...peers.keys()]) if (!seats[s] || seats[s].bot || (was[s] && was[s].name !== seats[s].name)) drop(s, true);
    if (me < 0) { held = open = false; close(); show(); }
  },
  ready() { if (!greeted && me >= 0) { greeted = true; send(others().map(s => [s, { hi: 1 }])); } }, // messages can arrive from now on
  got(list) { for (const x of list) got(x.from, x.data); },
  state: () => [...peers].map(([s, p]) => [s, p.pc ? p.pc.connectionState : 'none']),
};
}
