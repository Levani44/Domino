# დომინო 355-მდე

Four-player domino with Georgian house rules, on four phones or alone against the computer.

- `engine.js` rules only, `bot.js` the computer player, `layout.js` where tiles lie, `app.js` the screen
- `room.js`, `server.js` a shared table; run by `supabase/functions/domino`. Other players' tiles never leave the server.
- `abacus.js` the moving abacus (what a bead on each wire is worth is set at its top, `WORTH` and `FULL`), `fx.js` the knock on a pass and the turn cue
- `net.js` the phone's side of a shared table, `config.js` the server address
- `people.js` names, standings, archive (server); `league.js`, `admin.js`, `league.css` their screens. `admin.js` is the owner's page; the server checks every request of it.
- Put main on the site: `tools/publish.sh`. The server is separate, see `supabase/functions/domino/index.ts`.
- Try it here: `node tests/dev.js`, then `node tests/four.js` (needs Playwright). `tests/fakerest.js` stands in for Supabase when running the real function.
- Check names and standings: `node tests/league.js`
- Check that the deal is even: `node tests/deal.js`
- `voice.js` talking at the table: phones connect directly, the server only passes the setup messages (`domino_voice`). Check: `node tests/voice.js` next to `tests/dev.js`
- Check the rules: `node tests/test.js 60`, the end-of-hand search: `node tests/ex.js`
