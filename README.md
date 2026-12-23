# დომინო 355-მდე

Four-player domino with Georgian house rules, on four phones or alone against the computer.

- `engine.js` rules only, `bot.js` the computer player, `layout.js` where tiles lie, `app.js` the screen
- `room.js`, `server.js` a shared table; run by `supabase/functions/domino`. Other players' tiles never leave the server.
- `net.js` the phone's side of a shared table, `config.js` the server address
- Check the rules: `node tests/test.js 60`, the end-of-hand search: `node tests/ex.js`
