import { caricaCopione } from './fixture.mjs';
import { applica, inScena, statistiche, puo, normalizza } from '../js/model.js';
import fs from 'node:fs';
import assert from 'node:assert';
const doc0 = normalizza(caricaCopione(process.argv[2]));
const ctx = { utente: 'paolo', ruolo: 'admin', ora: '2026-12-15T20:00:00Z' };
let { doc } = applica(doc0, [{ op: 'prova.nuova', titolo: 'Prova 1' }], ctx);
const b = doc.blocchi.find(x => x.tipo === 'battuta');
const q = doc.blocchi.find(x => x.tipo === 'quadro');
let r = applica(doc, [
  { op: 'battuta.modifica', id: b.id, testo: '(entrando) Mamma.' },
  { op: 'battuta.dividi', id: doc.blocchi[doc.blocchi.indexOf(b) + 5].id, pos: 6, pers2: 'madre' },
  { op: 'nota.aggiungi', blocco: b.id, tipo: 'movimento', testo: 'Entra da quinta SX' },
  { op: 'blocco.taglia', id: doc.blocchi[doc.blocchi.indexOf(b) + 2].id, tagliato: true },
  { op: 'pers.accorpa', da: ['ragazza3'], in: 'ragazza2' },
  { op: 'pers.modifica', id: 'ragazza2', interprete: 'Cristina' },
], ctx);
doc = r.doc;
assert.equal(doc.blocchi.find(x => x.id === b.id).testo, '(entrando) Mamma.');
assert.ok(!doc.personaggi.find(p => p.id === 'ragazza3'));
assert.equal(doc.note.length, doc0.note.length + 1); assert.equal(doc.note.at(-1).prova, doc.provaCorrente);
console.log(r.voci.map(v => v.desc).join('\n'));
console.log('in scena Q1:', inScena(doc, q.id));
// permessi
assert.equal(puo('attore', { op: 'battuta.modifica' }, doc, 'x'), false);
assert.equal(puo('attore', { op: 'nota.aggiungi', tipo: 'attore' }, doc, 'x'), true);
assert.equal(puo('tecnico', { op: 'nota.aggiungi', tipo: 'regia' }, doc, 'x'), false);
assert.throws(() => applica(doc, [{ op: 'battuta.modifica', id: b.id, testo: 'x' }], { ...ctx, ruolo: 'attore' }), /ruolo/);
// unisci + elimina pers con battute
const i = doc.blocchi.findIndex(x => x.tipo === 'battuta' && doc.blocchi[doc.blocchi.indexOf(x) + 1]?.tipo === 'battuta');
r = applica(doc, [{ op: 'battuta.unisci', id: doc.blocchi[i].id }], ctx);
assert.equal(r.doc.blocchi.length, doc.blocchi.length - 1);
assert.throws(() => applica(doc, [{ op: 'pers.elimina', id: 'madre' }], ctx), /battute/);
// l'originale non viene toccato
assert.equal(doc0.blocchi[0].id, 'b0001'); assert.equal(doc0.registro.length, 0);
console.log('stat suocero', statistiche(doc).suocero, 'OK');
// proposte
{
  const ctxR = { utente: 'Davide', ruolo: 'attore', ora: '2026-12-15T21:00:00Z' };
  const bb = doc.blocchi.filter(x => x.tipo === 'battuta')[3];
  let r = applica(doc, [{ op: 'proposta.nuova', blocco: bb.id, testo: 'più secca', ops: [{ op: 'battuta.modifica', id: bb.id, testo: 'Basta.' }] }], ctxR);
  const pid = r.doc.proposte.at(-1).id;
  assert.equal(r.doc.blocchi.find(x => x.id === bb.id).testo, bb.testo); // non applicata
  assert.throws(() => applica(r.doc, [{ op: 'proposta.accetta', id: pid }], ctxR), /ruolo/);
  const r2 = applica(r.doc, [{ op: 'proposta.accetta', id: pid }], ctx);
  assert.equal(r2.doc.blocchi.find(x => x.id === bb.id).testo, 'Basta.');
  assert.equal(r2.doc.proposte.at(-1).stato, 'accettata');
  console.log(r2.voci.map(v => v.desc));
  assert.throws(() => applica(r.doc, [{ op: 'proposta.nuova', ops: [{ op: 'copione.importa' }] }], ctxR), /ammessa/);
  // ripristino quadro
  const q2 = r2.doc.blocchi.find(x => x.tipo === 'quadro');
  const parte = (d) => { const i = d.blocchi.findIndex(x => x.id === q2.id); let j = i + 1; while (d.blocchi[j] && !['quadro','atto'].includes(d.blocchi[j].tipo)) j++; return d.blocchi.slice(i + 1, j); };
  const r3 = applica(r2.doc, [{ op: 'quadro.ripristina', quadro: q2.id, blocchi: parte(doc0), da: 'originale' }], ctx);
  assert.deepEqual(parte(r3.doc).map(b => b.testo), parte(doc0).map(b => b.testo));
  const r4 = applica(r2.doc, [{ op: 'blocco.ripristina', blocco: doc0.blocchi.find(x => x.id === bb.id) }], ctx);
  assert.equal(r4.doc.blocchi.find(x => x.id === bb.id).testo, bb.testo);
  const r5 = applica(r4.doc, [{ op: 'diario.versione', titolo: 'Dopo prova 1', rif: 'abc' }, { op: 'diario.nota', testo: 'Deciso: Leonardo entra da destra' }], ctx);
  assert.equal(r5.doc.diario.length, 2);
  console.log(r3.voci[0].desc, '|', r4.voci[0].desc, '\nPROPOSTE/DIARIO OK');
}
