// AiutoRegistApp — uscite: Word (.docx), testo e JSON per il Gobbo Digitale, formato .gpc, backup
// (c) GPverse — Paolo Galimberti
// Lo stile dei campi è lo stesso dell'app ("stile GPverse Copione"): atto, quadro, descrizione,
// indicazione di scena, battuta (ruolo in colonna fissa + testo), azione tra parentesi in corsivo.

import { scriviGpc } from './formato.js';
import { titoliDiCoda, TIPI_NOTA, inScena } from './model.js';
import { FIRMA } from './firma.js';

// ---------------------------------------------------------------- testo per il Gobbo Digitale
// Struttura più leggibile possibile per l'AI del Gobbo: titoli, NOME: battuta, (indicazioni di scena)
export function testoGobbo(doc) {
  const sig = new Map(doc.personaggi.map((p) => [p.id, p.sigla]));
  const out = [doc.titolo?.toUpperCase() || '', doc.autore ? 'di ' + doc.autore : '', doc.adattamento ? 'Adattamento e regia: ' + doc.adattamento : '', ''];
  out.push('PERSONAGGI'); for (const p of doc.personaggi) out.push(`${p.sigla}${p.interprete ? ' - ' + p.interprete : ''}`); out.push('');
  for (const b of doc.blocchi) {
    if (b.tagliato) continue;
    if (b.tipo === 'atto') out.push('', b.titolo.toUpperCase(), '');
    else if (b.tipo === 'quadro') out.push('', b.titolo.toUpperCase(), '');
    else if (b.tipo === 'descrizione' || b.tipo === 'didascalia') out.push(`(${b.testo.replace(/\n/g, ' ').replace(/^\(|\)$/g, '')})`, '');
    else if (b.tipo === 'battuta') out.push(`${sig.get(b.pers) || b.pers}: ${b.testo.replace(/\n/g, ' / ')}`, '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// JSON strutturato (schema GPverse): se il Gobbo pubblica il suo formato lo adattiamo qui
export function jsonGobbo(doc) {
  const sig = new Map(doc.personaggi.map((p) => [p.id, p.sigla]));
  const scene = []; let atto = null, cur = null;
  const nuova = (titolo) => { cur = { atto, quadro: titolo, righe: [] }; scene.push(cur); };
  for (const b of doc.blocchi) {
    if (b.tagliato) continue;
    if (b.tipo === 'atto') { atto = b.titolo; cur = null; continue; }
    if (b.tipo === 'quadro') { nuova(b.titolo); continue; }
    if (!cur) nuova(null);
    if (b.tipo === 'battuta') cur.righe.push({ tipo: 'battuta', personaggio: sig.get(b.pers) || b.pers, testo: b.testo });
    else cur.righe.push({ tipo: b.tipo === 'descrizione' ? 'descrizione' : 'didascalia', testo: b.testo });
  }
  return { formato: 'gpverse-copione', versione: 1, generato: FIRMA.app + ' ' + FIRMA.versione, titolo: doc.titolo, autore: doc.autore, regia: doc.adattamento,
    personaggi: doc.personaggi.map((p) => ({ sigla: p.sigla, nome: p.nome, interprete: p.interprete })), scene };
}

export const gpc = (doc, opz) => scriviGpc(doc, opz);
export const backup = (doc) => JSON.stringify(doc, null, 1);

// ---------------------------------------------------------------- Word (.docx) senza librerie
const xe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function runs(testo, base = '') {
  // (azioni) in corsivo grigio; a capo -> <w:br/>
  const out = [];
  for (const pezzo of String(testo).split(/(\([^)]*\))/)) {
    if (!pezzo) continue;
    const az = pezzo.startsWith('(');
    const righe = pezzo.split('\n');
    righe.forEach((r, i) => {
      if (i) out.push('<w:r><w:br/></w:r>');
      if (r) out.push(`<w:r><w:rPr>${base}${az ? '<w:i/><w:color w:val="5C5670"/>' : ''}</w:rPr><w:t xml:space="preserve">${xe(r)}</w:t></w:r>`);
    });
  }
  return out.join('');
}
const par = (stile, contenuto) => `<w:p><w:pPr><w:pStyle w:val="${stile}"/></w:pPr>${contenuto}</w:p>`;

const STILI = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/><w:sz w:val="23"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Titolo"><w:name w:val="Title"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="1800" w:after="200"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:caps/><w:spacing w:val="40"/><w:color w:val="2A2150"/><w:sz w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Sottotitolo"><w:name w:val="Subtitle"/><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr><w:rPr><w:i/><w:color w:val="5C5670"/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Elenco"><w:name w:val="Cast"/><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr><w:rPr><w:sz w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:jc w:val="center"/><w:spacing w:before="240" w:after="120"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="F0B030"/></w:pBdr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:caps/><w:spacing w:val="30"/><w:color w:val="2A2150"/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:jc w:val="center"/><w:spacing w:before="360" w:after="40"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:caps/><w:spacing w:val="40"/><w:color w:val="4A3A9A"/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="InScena"><w:name w:val="In scena"/><w:pPr><w:keepNext/><w:jc w:val="center"/><w:spacing w:after="200"/></w:pPr><w:rPr><w:i/><w:color w:val="5C5670"/><w:sz w:val="21"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Descrizione"><w:name w:val="Descrizione"/><w:pPr><w:spacing w:before="80" w:after="200"/><w:ind w:left="567" w:right="567"/><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="F0B030"/></w:pBdr></w:pPr><w:rPr><w:i/><w:color w:val="3C3650"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Didascalia"><w:name w:val="Indicazione di scena"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="100" w:after="100"/><w:ind w:left="850" w:right="850"/></w:pPr><w:rPr><w:i/><w:color w:val="4C475C"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Battuta"><w:name w:val="Battuta"/><w:pPr><w:tabs><w:tab w:val="left" w:pos="2000"/></w:tabs><w:ind w:left="2000" w:hanging="2000"/><w:spacing w:after="70"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Nota"><w:name w:val="Nota di regia"/><w:pPr><w:ind w:left="2000"/><w:spacing w:after="60"/><w:shd w:val="clear" w:color="auto" w:fill="ECE4F9"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="18"/><w:color w:val="2B2340"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Firma"><w:name w:val="Firma"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="600"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:color w:val="9A94B4"/><w:sz w:val="16"/></w:rPr></w:style>
</w:styles>`;

export function documentoWord(doc, { regia = false } = {}) {
  const sig = new Map(doc.personaggi.map((p) => [p.id, p.sigla]));
  const notePer = new Map(); if (regia) for (const n of doc.note || []) (notePer.get(n.blocco) || notePer.set(n.blocco, []).get(n.blocco)).push(n);
  const corpo = [];
  const pr = doc.produzione || {};
  corpo.push(par('Titolo', runs(pr.titolo || doc.titolo || '')));
  if (pr.sottotitolo || doc.autore) corpo.push(par('Sottotitolo', runs(pr.sottotitolo || 'di ' + doc.autore)));
  if (doc.adattamento) corpo.push(par('Sottotitolo', runs('Adattamento e regia: ' + doc.adattamento)));
  if (regia) corpo.push(par('Sottotitolo', runs('— copione di regia —')));
  corpo.push(par('Heading2', runs('Personaggi e interpreti')));
  for (const p of doc.personaggi) corpo.push(par('Elenco', runs(`${p.nome || p.sigla}${p.interprete ? ' — ' + p.interprete : ''}`)));
  const tag = (b, html) => (b.tagliato ? html.replace(/<w:rPr>/g, '<w:rPr><w:strike/>') : html);
  for (const b of doc.blocchi) {
    if (b.tagliato && !regia) continue;
    if (b.tipo === 'atto') corpo.push(par('Heading1', runs(b.titolo)));
    else if (b.tipo === 'quadro') {
      corpo.push(par('Heading2', runs(b.titolo)));
      const chi = inScena(doc, b.id).map((x) => sig.get(x)).join(', ');
      if (chi) corpo.push(par('InScena', runs('In scena: ' + chi)));
    }
    else if (b.tipo === 'descrizione') corpo.push(tag(b, par('Descrizione', runs(b.testo))));
    else if (b.tipo === 'didascalia') corpo.push(tag(b, par('Didascalia', runs(b.testo))));
    else if (b.tipo === 'battuta') corpo.push(tag(b, par('Battuta', `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:color w:val="2A2150"/><w:sz w:val="20"/></w:rPr><w:t>${xe(sig.get(b.pers) || b.pers)}</w:t></w:r><w:r><w:tab/></w:r>${runs(b.testo)}`)));
    for (const n of notePer.get(b.id) || []) corpo.push(par('Nota', runs(`${TIPI_NOTA[n.tipo]?.icona || ''} ${TIPI_NOTA[n.tipo]?.nome || n.tipo}: ${n.testo}  (${n.chi})`)));
  }
  corpo.push(par('Firma', runs(`${FIRMA.app} ${FIRMA.versione} · GPverse — Paolo Galimberti`)));
  const documento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo.join('')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'word/styles.xml': STILI,
    'word/document.xml': documento,
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xe(doc.titolo || '')}</dc:title><dc:creator>GPverse — AiutoRegistApp (Paolo Galimberti)</dc:creator></cp:coreProperties>`,
  });
}

// ---------------------------------------------------------------- titoli di coda in testo
export function testoTitoliDiCoda(doc) {
  const t = titoliDiCoda(doc); const out = [t.titolo, t.sottotitolo, '', 'INTERPRETI'];
  for (const c of t.cast) out.push(`${c.ruolo} — ${c.nomi}`);
  if (t.troupe.length) { out.push(''); for (const c of t.troupe) out.push(`${c.ruolo}: ${c.nomi}`); }
  if (t.compagnia) out.push('', t.compagnia);
  if (t.ringraziamenti) out.push('', 'Si ringrazia', t.ringraziamenti);
  return out.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim() + '\n';
}

// ---------------------------------------------------------------- zip minimo (metodo "store")
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files) {
  const enc = new TextEncoder(); const parti = []; const centrale = []; let off = 0;
  for (const [nome, cont] of Object.entries(files)) {
    const n = enc.encode(nome), d = typeof cont === 'string' ? enc.encode(cont) : cont, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    parti.push(new Uint8Array(h.buffer), n, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, c, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    centrale.push(new Uint8Array(ch.buffer), n);
    off += 30 + n.length + d.length;
  }
  const lc = centrale.reduce((s, x) => s + x.length, 0);
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, Object.keys(files).length, true); fine.setUint16(10, Object.keys(files).length, true);
  fine.setUint32(12, lc, true); fine.setUint32(16, off, true);
  const tutto = [...parti, ...centrale, new Uint8Array(fine.buffer)];
  const out = new Uint8Array(tutto.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of tutto) { out.set(x, p); p += x.length; }
  return out;
}
