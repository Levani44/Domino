// The shared tables of the domino page. The code itself is pinned to one commit of the public repository.
import "https://raw.githubusercontent.com/Levani44/domino/11b15f738eb77489cfac3cc58548f48b2c80a5e6/engine.js";
import "https://raw.githubusercontent.com/Levani44/domino/11b15f738eb77489cfac3cc58548f48b2c80a5e6/bot.js";
import "https://raw.githubusercontent.com/Levani44/domino/11b15f738eb77489cfac3cc58548f48b2c80a5e6/room.js";
import "https://raw.githubusercontent.com/Levani44/domino/11b15f738eb77489cfac3cc58548f48b2c80a5e6/server.js";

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
