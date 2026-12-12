// copione di prova (testo originale, non quello dello spettacolo) per i test
import fs from 'node:fs';
import { leggiGpc } from '../js/formato.js';
export function caricaCopione(arg) {
  if (arg) return JSON.parse(fs.readFileSync(arg, 'utf8'));
  return JSON.parse(JSON.stringify(leggiGpc(fs.readFileSync(new URL('./esempio.gpc', import.meta.url), 'utf8'))));
}
