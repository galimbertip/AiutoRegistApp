import { caricaCopione } from './fixture.mjs';
import { leggiGpc, scriviGpc } from '../js/formato.js';
import fs from 'node:fs'; import assert from 'node:assert';
const doc = caricaCopione(process.argv[2]);
const gpc = scriviGpc(doc);
const d2 = leggiGpc(gpc);
const sig = (d) => new Map(d.personaggi.map(p => [p.id, p.sigla]));
const s1 = sig(doc), s2 = sig(d2);
const firma = (d, s) => d.blocchi.map(b => [b.tipo, b.testo || b.titolo, b.pers ? s.get(b.pers) : '', !!b.segue].join('|'));
const a = firma(doc, s1), b = firma(d2, s2);
for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { console.log('DIFF', i, '\n', a[i], '\n', b[i]); break; }
assert.deepEqual(a, b); assert.equal(d2.personaggi.length, doc.personaggi.length);
assert.equal(d2.personaggi.find(p => p.sigla === 'SUOCERO').interprete, doc.personaggi.find(p => p.sigla === 'SUOCERO').interprete);
assert.equal(d2.note.length, (doc.note || []).length);
console.log(gpc.split('\n').slice(0, 48).join('\n')); console.log('...', gpc.length, 'caratteri — FORMATO OK');
