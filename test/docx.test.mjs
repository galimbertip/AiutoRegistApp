// import da Word: con il copione esportato dall'app stessa (sempre) e con un .docx passato come argomento
import { leggiDocx } from '../js/importa-docx.js';
import { documentoWord } from '../js/export.js';
import { caricaCopione } from './fixture.mjs';
import { normalizza } from '../js/model.js';
import fs from 'node:fs'; import assert from 'node:assert';
const orig = normalizza(caricaCopione());
// l'export Word dell'app non è compresso (zip "store"): deve rileggersi uguale
const d1 = await leggiDocx(documentoWord(orig));
const sig = (d) => new Map(d.personaggi.map((p) => [p.id, p.sigla]));
const f = (d) => d.blocchi.filter((b) => b.tipo === 'battuta').map((b) => sig(d).get(b.pers) + '|' + b.testo);
assert.deepEqual(f(d1), f(orig));
console.log('rilettura export Word OK:', f(d1).length, 'battute');
if (process.argv[2]) {
  const d = await leggiDocx(fs.readFileSync(process.argv[2]));
  const n = (t) => d.blocchi.filter((b) => b.tipo === t).length;
  console.log(d.titolo, '|', d.autore, '|', d.adattamento);
  console.log('personaggi', d.personaggi.length, d.personaggi.map((p) => `${p.sigla}=${p.interprete}`).join(', '));
  console.log({ atti: n('atto'), quadri: n('quadro'), battute: n('battuta'), didascalie: n('didascalia'), descrizioni: n('descrizione') });
  for (const q of d.blocchi.filter((b) => b.tipo === 'quadro')) console.log(q.titolo, q.presenti.join(','));
  if (process.argv[3]) { // confronto con il JSON di riferimento
    const r = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    const a = f(r), b = f(d); let diff = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { if (diff++ < 3) console.log('DIFF', i, '\n ', a[i], '\n ', b[i]); }
    console.log('differenze battute rispetto al riferimento:', diff);
  }
}
