// AiutoRegistApp — formato GPverse Copione (.gpc): leggere e scrivere un copione in testo semplice
// (c) GPverse — Paolo Galimberti
//
//   %% titolo: Nozze di sangue         metadati (titolo, autore, adattamento, compagnia)
//   = SIGLA | Nome esteso | Interprete  personaggio (sezione iniziale, facoltativa)
//   # ATTO PRIMO                        capitolo (atto)
//   ## QUADRO PRIMO                     sottocapitolo (quadro)
//   > Stanza dipinta di giallo.         descrizione del quadro (ambientazione)
//   @ Sposo, Madre                      chi c'è in scena (anche chi non parla)
//   SPOSO: (entrando) Madre.            battuta: SIGLA in maiuscolo + due punti; (…) = azione nella battuta
//       seconda riga                    righe rientrate (spazio o tab) = seguito della battuta / versi
//   SPOSO+: ...                         la stessa persona riprende dopo un'indicazione di scena
//   [Entra la Vicina.]                  indicazione di scena
//   // nota di regia                    nota agganciata al blocco precedente (anche //movimento: … //luci: …)
//   ~~ SPOSO: battuta tagliata          blocco tagliato (resta, barrato)

import { nuovoCopione, normalizza, TIPI_NOTA } from './model.js';

const slug = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'p';
const RE_BATTUTA = /^([A-ZÀÈÉÌÒÙ0-9][A-ZÀÈÉÌÒÙ0-9 '.\-]{0,38}?)(\+)?\s*:\s?(.*)$/;

export function leggiGpc(testo) {
  const doc = nuovoCopione(''); let n = 0;
  const id = (p) => p + (++n).toString(36).padStart(4, '0');
  const perSigla = new Map();
  const pers = (sigla) => {
    sigla = sigla.trim().toUpperCase();
    if (!perSigla.has(sigla)) {
      let pid = slug(sigla); while (doc.personaggi.some((p) => p.id === pid)) pid += 'x';
      const p = { id: pid, sigla, nome: sigla, interprete: '', coro: false }; doc.personaggi.push(p); perSigla.set(sigla, p);
    }
    return perSigla.get(sigla);
  };
  let ultimo = null, quadro = null;
  const righe = testo.replace(/\r\n?/g, '\n').split('\n');
  for (const grezza of righe) {
    if (!grezza.trim()) continue;
    let r = grezza; let tagliato = false;
    if (/^\s*~~\s*/.test(r)) { tagliato = true; r = r.replace(/^\s*~~\s*/, ''); }
    const t = r.trim();
    // seguito della battuta (riga rientrata)
    if (/^[ \t]/.test(r) && ultimo?.tipo === 'battuta' && !/^(#|>|@|\[|\/\/|%%|=)/.test(t)) { ultimo.testo += '\n' + t; continue; }
    let m;
    if ((m = t.match(/^%%\s*([a-zàè]+)\s*:\s*(.*)$/i))) { const k = m[1].toLowerCase(); if (['titolo', 'autore', 'adattamento'].includes(k)) doc[k] = m[2].trim(); continue; }
    if ((m = t.match(/^=\s*([^|]+)\|?([^|]*)\|?(.*)$/))) { const p = pers(m[1]); p.nome = m[2].trim() || p.sigla; p.interprete = m[3].trim(); continue; }
    let b = null;
    if ((m = t.match(/^##\s*(.+)$/))) { b = { id: id('b'), tipo: 'quadro', titolo: m[1].trim(), presenti: [] }; quadro = b; }
    else if ((m = t.match(/^#\s*(.+)$/))) { b = { id: id('b'), tipo: 'atto', titolo: m[1].trim() }; quadro = null; }
    else if ((m = t.match(/^>\s*(.+)$/))) {
      if (ultimo?.tipo === 'descrizione') { ultimo.testo += '\n' + m[1].trim(); continue; }
      b = { id: id('b'), tipo: 'descrizione', testo: m[1].trim() };
    }
    else if ((m = t.match(/^@\s*(.+)$/))) { if (quadro) quadro.presenti.push(...m[1].split(',').map((x) => x.trim()).filter(Boolean).map((x) => pers(x).id)); continue; }
    else if ((m = t.match(/^\/\/\s*(?:([a-z]+)\s*:)?\s*(.+)$/i))) {
      const tipo = TIPI_NOTA[m[1]?.toLowerCase()] ? m[1].toLowerCase() : 'regia';
      if (ultimo) doc.note.push({ id: id('n'), blocco: ultimo.id, tipo, testo: m[2].trim(), chi: 'import', ts: new Date().toISOString(), prova: null });
      continue;
    }
    else if ((m = t.match(/^\[(.*)\]?$/)) && t.startsWith('[')) b = { id: id('b'), tipo: 'didascalia', testo: m[1].replace(/\]$/, '').trim() };
    else if ((m = t.match(RE_BATTUTA))) { b = { id: id('b'), tipo: 'battuta', pers: pers(m[1]).id, testo: m[3].trim() }; if (m[2]) b.segue = true; }
    else if (ultimo?.tipo === 'battuta') { ultimo.testo += '\n' + t; continue; } // riga non riconosciuta: seguito
    else b = { id: id('b'), tipo: 'didascalia', testo: t };
    if (tagliato) b.tagliato = true;
    doc.blocchi.push(b); ultimo = b;
  }
  for (const q of doc.blocchi) if (q.tipo === 'quadro') q.presenti = [...new Set(q.presenti)];
  doc.seq = n; if (!doc.titolo) doc.titolo = 'Copione importato';
  return normalizza(doc);
}

export function scriviGpc(doc, { tagli = true, note = true, personaggi = true } = {}) {
  const out = [];
  out.push(`%% titolo: ${doc.titolo || ''}`);
  if (doc.autore) out.push(`%% autore: ${doc.autore}`);
  if (doc.adattamento) out.push(`%% adattamento: ${doc.adattamento}`);
  out.push('');
  if (personaggi) { for (const p of doc.personaggi) out.push(`= ${p.sigla} | ${p.nome || ''} | ${p.interprete || ''}`); out.push(''); }
  const sig = new Map(doc.personaggi.map((p) => [p.id, p.sigla]));
  const notePer = new Map(); for (const n of doc.note || []) (notePer.get(n.blocco) || notePer.set(n.blocco, []).get(n.blocco)).push(n);
  for (const b of doc.blocchi) {
    if (b.tagliato && !tagli) continue;
    const t = b.tagliato ? '~~ ' : '';
    if (b.tipo === 'atto') out.push('', `${t}# ${b.titolo}`);
    else if (b.tipo === 'quadro') { out.push('', `${t}## ${b.titolo}`); if (b.presenti?.length) out.push('@ ' + b.presenti.map((x) => sig.get(x) || x).join(', ')); }
    else if (b.tipo === 'descrizione') out.push(...b.testo.split('\n').map((r, i) => (i ? '' : t) + '> ' + r));
    else if (b.tipo === 'didascalia') out.push(`${t}[${b.testo.replace(/\n/g, ' ')}]`);
    else if (b.tipo === 'battuta') { const [prima, ...resto] = b.testo.split('\n'); out.push(`${t}${sig.get(b.pers) || b.pers}${b.segue ? '+' : ''}: ${prima}`, ...resto.map((r) => '    ' + r)); }
    if (note) for (const n of notePer.get(b.id) || []) out.push(`// ${n.tipo === 'regia' ? '' : n.tipo + ': '}${n.testo.replace(/\n/g, ' ')}`);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
