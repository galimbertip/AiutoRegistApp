import { caricaCopione } from './fixture.mjs';
import { applica, normalizza, opAnnulla, conIdProposti, canonico } from '../js/model.js';
import assert from 'node:assert';
const d0 = normalizza(caricaCopione());
const ctx = { utente: 'paolo', ruolo: 'admin', ora: '2026-12-17T20:00:00Z' };
const b = d0.blocchi.find(x => x.tipo === 'battuta');
const ops = conIdProposti([{ op: 'blocco.nuovo', tipo: 'battuta', dopo: b.id, pers: b.pers, testo: 'nuova' }]);
let r = applica(d0, ops, ctx); const nuovo = r.ops[0]._id; assert.match(nuovo, /^bq/);
// seconda op in coda che usa l'id
const ops2 = conIdProposti([{ op: 'nota.aggiungi', blocco: nuovo, tipo: 'regia', testo: 'x' }, { op: 'blocco.sposta', id: b.id, dopo: nuovo }, { op: 'battuta.modifica', id: b.id, testo: 'cambiata' }]);
const r2 = applica(r.doc, ops2, ctx);
const an = opAnnulla(r.doc, r2.doc, 'prova');
const r3 = applica(r2.doc, [an], ctx);
const strip = d => canonico({ ...d, registro: 0, seq: 0 });
assert.equal(strip(r3.doc), strip(r.doc));
// annulla anche la prima
const an1 = opAnnulla(d0, r.doc, 'ins');
const r4 = applica(r3.doc, [an1], ctx); assert.equal(strip(r4.doc), strip(d0));
// conflitto
const altro = applica(r2.doc, [{ op: 'battuta.modifica', id: b.id, testo: 'altri' }], ctx).doc;
assert.throws(() => applica(altro, [an], ctx), /nel frattempo/);
// stesso idProposto su preview e su invio reale
const o = conIdProposti([{ op: 'blocco.nuovo', tipo: 'didascalia', dopo: b.id, testo: 'z' }]);
applica(d0, o, ctx); const rr = applica(d0, JSON.parse(JSON.stringify(o)), ctx); assert.equal(rr.ops[0]._id, 'b' + o[0].idProposto);
console.log('OK annulla/idProposti', r.voci[0].desc, '|', r3.voci[0].desc);
