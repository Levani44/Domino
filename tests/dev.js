// The whole thing on this computer: `node tests/dev.js`, then open http://localhost:8124. Nothing is kept after it stops.
// FN=http://localhost:8000 sends the requests to a locally running Supabase function instead.
const http = require('http'), fs = require('fs'), path = require('path'), S = require('../server.js'), store = require('./memstore.js')(), root = path.join(__dirname, '..');
const body = q => new Promise(ok => { let b = ''; q.on('data', d => b += d); q.on('end', () => ok(b)); });
http.createServer(async (q, r) => {
  const f = q.url.split('?')[0].slice(1) || 'index.html';
  if (f === 'api') { const b = await body(q); try {
    if (process.env.FN) { const x = await fetch(process.env.FN, { method: 'POST', body: b }); r.statusCode = x.status; return r.end(await x.text()); }
    return r.end(JSON.stringify(await S.handle(JSON.parse(b), store))); } catch (e) { console.error(e); r.statusCode = 500; return r.end('{}'); } }
  if (f === 'test/log') return r.end(process.env.FN ? await (await fetch('http://localhost:8125/rest/v1/domino_log')).text() : JSON.stringify(store.logs));
  if (f === 'test/link') { const l = JSON.parse(await body(q)); if (process.env.FN) await fetch('http://localhost:8125/rest/v1/domino_links', { method: 'POST', body: JSON.stringify(l) }); else await store.addLink(l); return r.end(); }
  if (f === 'config.js') { r.setHeader('content-type', 'text/javascript'); return r.end("window.DOMINO_API = '/api';"); }
  const p = path.join(root, path.normalize('/' + f)); if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' }[path.extname(p)] || 'text/plain'); r.end(fs.readFileSync(p));
}).listen(8124, () => console.log('http://localhost:8124'));
