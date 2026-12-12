// Worker in locale con KV e GitHub finti, per provare l'app in modalità server
import http from 'node:http';
import worker from '../worker/src/index.js';
const mem = new Map();
const KV = { async get(k, t) { const v = mem.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, async put(k, v) { mem.set(k, v); }, async delete(k) { mem.delete(k); },
  async list({ prefix }) { return { keys: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; } };
const files = new Map(); const commits = []; let n = 0;
const fetchVero = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); if (u.hostname !== 'api.github.com') return fetchVero(url, init);
  const m = init.method || 'GET';
  if (u.pathname.endsWith('/commits')) return Response.json(commits.slice().reverse().slice(0, 50));
  const path = decodeURIComponent(u.pathname.split('/contents/')[1]);
  const ref = u.searchParams.get('ref');
  if (m === 'GET') {
    let f = files.get(path);
    if (ref && ref !== 'main') { const c = commits.find((c) => c.sha === ref); f = c?.snap.get(path); }
    if (!f) return new Response('{}', { status: 404 });
    if ((init.headers?.Accept || '').includes('raw')) return new Response(Buffer.from(f.content, 'base64'));
    return Response.json({ sha: f.sha, encoding: 'base64', content: f.content });
  }
  const b = JSON.parse(init.body); const cur = files.get(path);
  if ((b.sha || null) !== (cur?.sha || null)) return new Response('{}', { status: 409 });
  const f = { sha: 'blob' + (++n), content: b.content }; files.set(path, f);
  commits.push({ sha: 'c0ffee' + n.toString(16).padStart(4, '0'), commit: { message: b.message, committer: { date: new Date().toISOString() } }, snap: new Map(files) });
  return Response.json({ content: { sha: f.sha } });
};
const env = { KV, GITHUB_TOKEN: 't', GITHUB_OWNER: 'o', GITHUB_REPO: 'r', ADMIN_UTENTE: 'paolo', ADMIN_CHIAVE: 'segreta', ORIGINI: 'http://localhost:8765' };
http.createServer(async (req, res) => {
  const body = await new Promise((ok) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => ok(d)); });
  const r = await worker.fetch(new Request('http://localhost:8787' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('worker finto su :8787'));
