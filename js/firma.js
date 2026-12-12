// ╔══════════════════════════════════════════════════════════════════╗
// ║  GPverse — AiutoRegistApp                                          ║
// ║  ideata e firmata da Paolo Galimberti                              ║
// ║  Copione di regia per il teatro · https://github.com/galimbertip   ║
// ╚══════════════════════════════════════════════════════════════════╝
// La firma è presente due volte: in chiaro (qui sopra e in FIRMA) e codificata (FIRMA_C).
// All'avvio l'app decodifica FIRMA_C e la confronta con quella in chiaro:
// se qualcuno le altera o le toglie, l'app lo segnala.

import { VERSIONE, NOME, MARCHIO } from './versione.js';

export const FIRMA = Object.freeze({
  marchio: MARCHIO, app: NOME, versione: VERSIONE,
  autore: 'Paolo Galimberti', testo: 'GPverse — AiutoRegistApp — ideata e firmata da Paolo Galimberti',
});

const FIRMA_C = 'Cz8EBhNCXBPUQiNnESUaBgwzVF5aRbb2NyBsjfL3QVhdVle21mc1bAkbEQxQTVIWptZnAC0AHgxBdlhfX6/VIiI4Bg==';
const K = 'Lorca1936·GP';

export function decodificaFirma() {
  const b = Uint8Array.from(atob(FIRMA_C), (c) => c.charCodeAt(0));
  const k = new TextEncoder().encode(K);
  return new TextDecoder().decode(b.map((x, i) => x ^ k[i % k.length]));
}

export function firmaIntegra() {
  try { return decodificaFirma() === FIRMA.testo; } catch { return false; }
}

if (typeof globalThis !== 'undefined') globalThis.__GPVERSE__ = FIRMA;
