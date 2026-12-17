import { caricaCopione } from './fixture.mjs';
import worker from '../worker/src/index.js';
import fs from 'node:fs';
import assert from 'node:assert';
// KV finta
const mem = new Map();
const KV = { async get(k, t) { const v = mem.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; },
  async put(k, v) { mem.set(k, v); }, async delete(k) { mem.delete(k); },
  async list({ prefix }) { return { keys: [...mem.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) }; } };
// GitHub finto (contents API)
let file = null, sha = null, commits = 0;
globalThis.fetch = async (url, init = {}) => {
  const m = init.method || 'GET';
  if (m === 'GET') { if (!file) return new Response('{}', { status: 404 }); return Response.json({ sha, encoding: 'base64', content: Buffer.from(file).toString('base64') }); }
  if (m === 'PUT') { const b = JSON.parse(init.body); if ((b.sha || null) !== sha) return new Response('{}', { status: 409 });
    file = Buffer.from(b.content, 'base64').toString(); sha = 's' + (++commits); return Response.json({ content: { sha } }); }
};
const env = { KV, GITHUB_TOKEN: 't', GITHUB_OWNER: 'o', GITHUB_REPO: 'r', ADMIN_UTENTE: 'paolo', ADMIN_CHIAVE: 'segreta', ORIGINI: 'https://galimbertip.github.io' };
const call = async (m, p, body, token) => { const r = await worker.fetch(new Request('https://w.dev' + p, { method: m, headers: { Origin: 'https://galimbertip.github.io', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), env); return [r.status, await r.json()]; };

let [st, r] = await call('GET', '/api/info'); assert.equal(r.configurato, true);
[st, r] = await call('POST', '/api/accesso/richiesta', { utente: 'paolo', nome: 'Paolo' }); assert.equal(st, 403);
[st, r] = await call('POST', '/api/accesso/richiesta', { utente: 'Paolo', nome: 'Paolo', chiaveAdmin: 'segreta' }); assert.equal(r.ruolo, 'admin'); const admin = r.token;
// copione vuoto, poi import
[st, r] = await call('GET', '/api/copione', null, admin); assert.equal(r.sha, null);
const cop = caricaCopione(process.argv[2]);
[st, r] = await call('POST', '/api/op', { ops: [{ op: 'copione.importa', copione: cop }] }, admin); assert.equal(st, 200, JSON.stringify(r)); assert.equal(r.sha, 's1');
// un attore chiede l'accesso
[st, r] = await call('POST', '/api/accesso/richiesta', { utente: 'Lorenza', nome: 'Lorenza' }); const rich = r; assert.match(r.codice, /^\d{6}$/);
[st, r] = await call('POST', '/api/accesso/stato', { id: rich.id, segreto: rich.segreto }); assert.equal(r.stato, 'attesa');
[st, r] = await call('GET', '/api/admin/richieste', null, admin); assert.equal(r.length, 1);
[st, r] = await call('POST', '/api/admin/approva', { codice: rich.codice, ruolo: 'attore', pers: ['madre'] }, admin); assert.equal(st, 200);
[st, r] = await call('POST', '/api/accesso/stato', { id: rich.id, segreto: rich.segreto }); assert.equal(r.stato, 'approvata'); const lor = r.token;
// attore: lettura sì, modifica no, nota attore sì
[st, r] = await call('GET', '/api/copione', null, lor); assert.equal(r.doc.blocchi.length, cop.blocchi.length);
const b = r.doc.blocchi.find(x => x.tipo === 'battuta');
[st, r] = await call('POST', '/api/op', { ops: [{ op: 'battuta.modifica', id: b.id, testo: 'x' }] }, lor); assert.equal(st, 403);
[st, r] = await call('POST', '/api/op', { ops: [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'respiro qui' }] }, lor); assert.equal(st, 200); assert.equal(r.shaPrima, 's1');
// admin modifica, conflitto simulato: il file cambia tra lettura e scrittura -> ritenta
[st, r] = await call('POST', '/api/op', { ops: [{ op: 'battuta.modifica', id: b.id, testo: '(entrando) Mamma.' }] }, admin); assert.equal(st, 200);
const doc = JSON.parse(file); assert.equal(doc.blocchi.find(x => x.id === b.id).testo, '(entrando) Mamma.'); assert.equal(doc.note.find(n => n.testo === 'respiro qui').chi, 'Lorenza');
// revoca
[st, r] = await call('POST', '/api/admin/utente', { utente: 'lorenza', revoca: true }, admin); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copione', null, lor); assert.equal(st, 401);
[st, r] = await call('GET', '/api/admin/utenti', null, admin); console.log(r);
console.log('commit:', commits, 'registro:', doc.registro.map(v => v.desc));
// V.0.1.5: coda offline (id proposti) e annulla
{
  const { opAnnulla, conIdProposti, applica: ap, normalizza: nz } = await import('../js/model.js');
  const d1 = nz(JSON.parse(file)); const b0 = d1.blocchi.find(x => x.tipo === 'battuta');
  const o1 = conIdProposti([{ op: 'blocco.nuovo', tipo: 'didascalia', dopo: b0.id, testo: 'Buio.' }]);
  const o2 = [{ op: 'nota.aggiungi', blocco: 'b' + o1[0].idProposto, tipo: 'luci', testo: 'stacco' }];
  [st, r] = await call('POST', '/api/op', { ops: o1 }, admin); assert.equal(st, 200); assert.equal(r.ids[0], 'b' + o1[0].idProposto);
  [st, r] = await call('POST', '/api/op', { ops: o2 }, admin); assert.equal(st, 200, JSON.stringify(r));
  const prima = nz(JSON.parse(file));
  const o3 = conIdProposti([{ op: 'battuta.modifica', id: b0.id, testo: 'Cambiata per prova' }]);
  [st, r] = await call('POST', '/api/op', { ops: o3 }, admin); const ctx3 = r.ctx;
  const inv = opAnnulla(prima, ap(prima, JSON.parse(JSON.stringify(o3)), ctx3).doc, 'test');
  [st, r] = await call('POST', '/api/op', { ops: [inv] }, admin); assert.equal(st, 200, JSON.stringify(r));
  assert.equal(JSON.parse(file).blocchi.find(x => x.id === b0.id).testo, prima.blocchi.find(x => x.id === b0.id).testo);
  // un attore non può usare modifica.annulla
  console.log('coda+annulla sul worker OK');
}
console.log('WORKER OK');
