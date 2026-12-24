// The server behind the shared tables. What is deployed is one line that imports this file at a fixed commit, see index.ts.
import "../../../engine.js";
import "../../../bot.js";
import "../../../room.js";
import "../../../people.js";
import "../../../server.js";

const url = Deno.env.get("SUPABASE_URL") + "/rest/v1/";
const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(keys!)["default"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };

async function db(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Prefer: prefer };
  if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key;
  const r = await fetch(url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok && r.status !== 409) throw new Error(method + " " + path.split("?")[0] + " " + r.status + " " + text.slice(0, 200));
  return { status: r.status, rows: text ? JSON.parse(text) : [] };
}
const now = () => new Date().toISOString(), ago = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString());

// PostgREST answers with at most 1000 rows at a time.
async function all(path: string) {
  const out = [];
  for (;;) { const { rows } = await db(`${path}&limit=1000&offset=${out.length}`); out.push(...rows); if (rows.length < 1000) return out; }
}

const store = {
  async get(code: string) {
    const { rows } = await db(`domino_rooms?code=eq.${code}&select=v,state,updated_at`);
    return rows[0] ? { v: rows[0].v, state: rows[0].state, at: Date.parse(rows[0].updated_at) } : null;
  },
  // Writes only if nobody else wrote in between.
  async put(code: string, v: number, state: unknown) {
    const { rows } = await db(`domino_rooms?code=eq.${code}&v=eq.${v}&select=v`, "PATCH", { v: v + 1, state, updated_at: now() });
    return rows.length === 1;
  },
  async add(code: string, state: unknown) { return (await db("domino_rooms?select=v", "POST", { code, v: 1, state })).status === 201; },
  async log(rows: { kind: string; data: { code?: string } }[]) {
    await db("domino_log", "POST", rows.map((r) => ({ kind: r.kind, code: r.data?.code ?? null, data: r.data })), "return=minimal");
  },
  async tidy() {
    await db(`domino_rooms?updated_at=lt.${ago(14 * 864e5)}`, "DELETE", undefined, "return=minimal");
    return (await db(`domino_rooms?created_at=gt.${ago(36e5)}&select=code&limit=60`)).rows.length < 60;
  },
  async manyLogs() { return (await db(`domino_log?created_at=gt.${ago(36e5)}&select=id&limit=1000`)).rows.length >= 1000; },
  async manyNew() { return (await db(`domino_players?created_at=gt.${ago(36e5)}&select=id&limit=60`)).rows.length >= 60; },
  async player(hash: string) { return (await db(`domino_devices?hash=eq.${hash}&select=p:domino_players(id,name,admin)`)).rows[0]?.p ?? null; },
  // null when somebody already has that name
  async addPlayer(name: string, name_key: string, claimed: boolean) { const r = await db("domino_players?select=id,name,admin", "POST", { name, name_key, claimed }); return r.status === 201 ? r.rows[0] : null; },
  async delPlayer(id: number) { await db(`domino_players?id=eq.${id}`, "DELETE", undefined, "return=minimal"); },
  async addDevice(hash: string, player: number) { return (await db("domino_devices?select=player", "POST", { hash, player })).status === 201; },
  async moveDevice(hash: string, player: number) { await db(`domino_devices?hash=eq.${hash}`, "PATCH", { player }, "return=minimal"); },
  async rename(id: number, name: string, name_key: string) { return (await db(`domino_players?id=eq.${id}&select=id`, "PATCH", { name, name_key })).status === 200; },
  // Only the call that turns it from false to true gets the row back, so two phones can't take the same name.
  async claim(id: number) { return (await db(`domino_players?id=eq.${id}&claimed=is.false&select=id`, "PATCH", { claimed: true })).rows.length === 1; },
  async unlink(id: number) { await db(`domino_devices?player=eq.${id}`, "DELETE", undefined, "return=minimal"); await db(`domino_players?id=eq.${id}`, "PATCH", { claimed: false }, "return=minimal"); },
  async hasGames(id: number) { return (await db(`domino_games?roster=cs.[${id}]&select=id&limit=1`)).rows.length > 0; },
  async devices(id: number) { return (await db(`domino_devices?player=eq.${id}&select=player`)).rows.length; },
  async setAdmin(id: number) { await db(`domino_players?id=eq.${id}`, "PATCH", { admin: true }, "return=minimal"); },
  async addLink(row: unknown) { await db(`domino_links?expires_at=lt.${ago(0)}`, "DELETE", undefined, "return=minimal"); await db("domino_links", "POST", row, "return=minimal"); },
  async peekLink(hash: string) { return (await db(`domino_links?hash=eq.${hash}&expires_at=gt.${ago(0)}&select=player,admin`)).rows[0] ?? null; },
  // Deleting returns the row to exactly one caller, so a link works once.
  async takeLink(hash: string) { return (await db(`domino_links?hash=eq.${hash}&select=player,admin`, "DELETE")).rows[0] ?? null; },
  async players() { return await all("domino_players?select=id,name,admin,claimed&order=id"); },
  async seasons() { return await all("domino_seasons?select=n,started_at&order=n"); },
  async addSeason(n: number) { return (await db("domino_seasons?select=n", "POST", { n })).status === 201; },
  async games(n: number) { return await all(`domino_games?season=eq.${n}&select=roster,win,hidden&order=ended_at,id`); },
  async recent() { return (await db("domino_games?select=id,roster,win,hidden,ended_at&order=ended_at.desc&limit=50")).rows; },
  async addGame(g: Record<string, unknown>) {
    const season = (await db("domino_seasons?select=n&order=n.desc&limit=1")).rows[0].n;
    await db("domino_games", "POST", { ...g, season }, "return=minimal"); // 409 = already there
  },
  async rooms() { return (await db("domino_rooms?select=code,updated_at,seats:state->seats,scores:state->g->scores,hand:state->g->handNo&order=updated_at.desc&limit=50")).rows; },
  async delRoom(code: string) { await db(`domino_rooms?code=eq.${code}`, "DELETE", undefined, "return=minimal"); },
  async flags() { return (await db("domino_log?kind=eq.flag&select=id,created_at,code,note:data->>note,what:data->>what,kind2:data->>kind,expected:data->expected,names:data->names,by:data->by&order=id.desc&limit=50")).rows; },
  // Short-lived messages with which two phones connect their voice. The columns are from_seat and to_seat because from and to are SQL words.
  async lastVoice(code: string) { return (await db(`domino_voice?code=eq.${code}&select=id&order=id.desc&limit=1`)).rows[0]?.id ?? 0; },
  async voice(code: string, seat: number, after: number) { return (await db(`domino_voice?code=eq.${code}&to_seat=eq.${seat}&id=gt.${after}&select=id,from:from_seat,data&order=id&limit=20`)).rows; },
  async manyVoice(code: string) { return (await db(`domino_voice?code=eq.${code}&created_at=gt.${ago(6e4)}&select=id&limit=200`)).rows.length >= 200; },
  async addVoice(rows: { code: string; from: number; to: number; data: unknown }[]) {
    await db(`domino_voice?created_at=lt.${ago(3e5)}`, "DELETE", undefined, "return=minimal");
    await db("domino_voice", "POST", rows.map((r) => ({ code: r.code, from_seat: r.from, to_seat: r.to, data: r.data })), "return=minimal");
  },
  async setting(key: string) { return (await db(`domino_settings?key=eq.${key}&select=value`)).rows[0]?.value ?? null; },
  async saveSetting(key: string, value: unknown) { await db("domino_settings", "POST", { key, value }, "return=minimal,resolution=merge-duplicates"); },
  async hideGame(id: string, hidden: boolean) { await db(`domino_games?id=eq.${id}`, "PATCH", { hidden }, "return=minimal"); },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const answer = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return answer({ error: "POST" }, 405);
  try {
    const text = await req.text();
    if (text.length > 60000) return answer({ error: "ძალიან დიდია." }, 413);
    // deno-lint-ignore no-explicit-any
    return answer(await (globalThis as any).Server.handle(JSON.parse(text), store));
  } catch (e) {
    console.error(e);
    return answer({ error: "სერვერზე შეცდომა მოხდა." }, 500);
  }
});
