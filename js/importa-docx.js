// AiutoRegistApp — importare un copione da Word (.docx), anche esportato da Google Docs
// (c) GPverse — Paolo Galimberti
//
// Riconosce l'impaginazione del copione: RUOLO in grassetto + tab + battuta, titoli 1 = atti,
// titoli 2 = quadri, "(Chi c'è in scena : …)", paragrafi tutti in corsivo = indicazioni di scena,
// elenco "PERSONAGGIO - Interprete" dopo il titolo "Personaggi". Se non trova questa impaginazione,
// legge il testo come formato .gpc ("RUOLO: battuta").

import { nuovoCopione, normalizza } from './model.js';
import { leggiGpc } from './formato.js';

const slug = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'p';
const decXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// ---------------------------------------------------------------- unzip (solo il file che serve)
async function inflate(dati) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Blob([dati]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
export async function leggiDaZip(buf, nome) {
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Non è un file Word valido');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) {
    const metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const fn = new TextDecoder().decode(b.subarray(p + 46, p + 46 + ln));
    if (fn === nome) {
      const inizio = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const raw = b.subarray(inizio, inizio + comp);
      return new TextDecoder().decode(metodo === 0 ? raw : await inflate(raw));
    }
    p += 46 + ln + le + lc;
  }
  throw new Error('Nel file manca ' + nome);
}

// ---------------------------------------------------------------- paragrafi del documento
export function paragrafi(xml) {
  const out = [];
  const corpo = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, ''); // testo cancellato con revisioni: via
  for (const pm of corpo.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const p = pm[0];
    const stile = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1] || '';
    const runs = [];
    for (const rm of p.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)) {
      const r = rm[0]; const rpr = r.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] || '';
      const on = (tag) => new RegExp(`<w:${tag}(?: w:val="(?:1|true|on)")?\\s*/>`).test(rpr);
      let t = '';
      for (const x of r.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g)) t += x[1] !== undefined ? decXml(x[1]) : x[0].startsWith('<w:tab') ? '\t' : '\n';
      if (t) runs.push({ t, b: on('b'), i: on('i'), s: on('strike') });
    }
    out.push({ stile, testo: runs.map((r) => r.t).join(''), runs });
  }
  return out;
}

// ---------------------------------------------------------------- dal Word al copione
export async function leggiDocx(buf) {
  const xml = await leggiDaZip(buf, 'word/document.xml');
  return copioneDaParagrafi(paragrafi(xml));
}

export function copioneDaParagrafi(P) {
  const conTab = P.filter((p) => p.runs[0]?.b && /^[^\t]{1,40}\t/.test(p.testo)).length;
  if (conTab < 5) return leggiGpc(P.map((p) => (/^Heading1|^Titolo1/i.test(p.stile) ? '# ' : /^Heading2|^Titolo2/i.test(p.stile) ? '## ' : '') + p.testo).join('\n'));

  const doc = nuovoCopione(''); let n = 0;
  const nid = (pre) => pre + (++n).toString(36).padStart(4, '0');
  const isH = (p, k) => new RegExp(`^(Heading|Titolo|Title)${k}$`, 'i').test(p.stile);
  const tutto = (p) => p.runs.filter((r) => r.t.trim()).every((r) => r.i);

  // intestazione: titolo, autore, cast, adattamento (tutto prima del primo atto)
  const primoAtto = P.findIndex((p) => isH(p, 1) && p.testo.trim());
  const testa = P.slice(0, primoAtto < 0 ? 0 : primoAtto).map((p) => p.testo.trim()).filter(Boolean);
  doc.titolo = testa[0] || 'Copione importato';
  doc.autore = (testa.find((t) => /^di\s/i.test(t)) || '').replace(/^di\s+/i, '');
  doc.adattamento = (testa.find((t) => /^adattamento/i.test(t)) || '').split(':').slice(1).join(':').trim();
  const iCast = testa.findIndex((t) => /^personaggi/i.test(t));
  const cast = [];
  if (iCast >= 0) for (const t of testa.slice(iCast + 1)) {
    if (/^adattamento|^—/i.test(t)) break;
    const m = t.match(/^(.*?)\s+[-–—]\s*(.*)$/); cast.push({ nome: (m ? m[1] : t).trim(), interprete: (m ? m[2] : '').trim() });
  }

  // battute e blocchi
  const perSigla = new Map();
  const pers = (s) => { s = s.trim().toUpperCase(); if (!perSigla.has(s)) perSigla.set(s, { id: '', sigla: s, nome: s, interprete: '', coro: false }); return perSigla.get(s); };
  const presenti = [];
  let ultima = null;
  for (const p of P.slice(Math.max(0, primoAtto))) {
    const t = p.testo.replace(/\s+$/, '');
    if (!t.trim()) continue;
    if (isH(p, 1)) { doc.blocchi.push({ id: nid('b'), tipo: 'atto', titolo: t.trim() }); ultima = null; continue; }
    if (isH(p, 2)) { doc.blocchi.push({ id: nid('b'), tipo: 'quadro', titolo: t.trim(), presenti: [] }); ultima = null; continue; }
    if (/^(Nota|Firma)$/i.test(p.stile)) continue; // note di regia e firma dell'export dell'app
    const tagliato = p.runs.length && p.runs.filter((r) => r.t.trim()).every((r) => r.s);
    if (/^\(?\s*(chi c.?è in scena|in scena\s*:)/i.test(t) || /^InScena$/i.test(p.stile)) {
      const q = [...doc.blocchi].reverse().find((b) => b.tipo === 'quadro');
      if (q) presenti.push([q, t.replace(/^[^:]*:/, '').replace(/\)\s*$/, '').split(',').map((x) => x.trim()).filter(Boolean)]);
      ultima = null; continue;
    }
    if (p.runs[0]?.b && /^[^\t]{1,40}\t/.test(t)) {
      const [lab, ...resto] = t.split('\t');
      ultima = { id: nid('b'), tipo: 'battuta', pers: pers(lab), testo: resto.join(' ').trim() };
      if (tagliato) ultima.tagliato = true;
      doc.blocchi.push(ultima); continue;
    }
    if (/^Descrizione$/i.test(p.stile) || /^Didascalia$/i.test(p.stile) || tutto(p)) {
      const prec = doc.blocchi.at(-1);
      const tipo = /^Descrizione$/i.test(p.stile) ? 'descrizione' : /^Didascalia$/i.test(p.stile) ? 'didascalia' : prec && (prec.tipo === 'quadro' || prec.tipo === 'atto') ? 'descrizione' : 'didascalia';
      doc.blocchi.push({ id: nid('b'), tipo, testo: t.trim(), ...(tagliato ? { tagliato: true } : {}) });
      ultima = null; continue;
    }
    if (ultima) { ultima.testo += '\n' + t.trim(); continue; }
    const prevB = [...doc.blocchi].reverse().find((b) => b.tipo === 'battuta');
    if (prevB && doc.blocchi.at(-1)?.tipo === 'didascalia') { ultima = { id: nid('b'), tipo: 'battuta', pers: prevB.pers, testo: t.trim(), segue: true }; doc.blocchi.push(ultima); continue; }
    doc.blocchi.push({ id: nid('b'), tipo: 'didascalia', testo: t.trim() });
  }

  // personaggi: prima quelli dell'elenco (abbinati alle sigle usate nel testo), poi le sigle in più
  const pulisci = (s) => s.toUpperCase().replace(/\(.*?\)/g, '').replace(/^(LA|LO|IL|I|GLI|LE|L')\s+/, '').replace(/^L'/, '').trim();
  const usati = [...perSigla.values()];
  const ordinati = [];
  for (const c of cast) {
    const nc = pulisci(c.nome);
    let p = usati.find((x) => x.sigla === nc) || usati.find((x) => nc.startsWith(x.sigla + ' ') && !ordinati.includes(x));
    if (!p) p = pers(nc);
    if (!ordinati.includes(p)) { p.nome = c.nome; p.interprete = c.interprete; p.coro = /\(coro\)/i.test(c.nome); ordinati.push(p); }
    // "LA MORTE (come mendicante)": anche la sigla MENDICANTE prende lo stesso interprete
    const tra = c.nome.match(/\(([^)]*)\)/)?.[1]?.replace(/^come\s+/i, '').toUpperCase();
    const alias = tra && usati.find((x) => x.sigla === tra);
    if (alias && !ordinati.includes(alias)) { alias.nome = `${alias.sigla} (${pulisci(c.nome).toLowerCase()})`; alias.interprete = c.interprete; ordinati.push(alias); }
  }
  for (const p of perSigla.values()) if (!ordinati.includes(p)) ordinati.push(p);
  const ids = new Set();
  for (const p of ordinati) { let id = slug(p.sigla); while (ids.has(id)) id += 'x'; ids.add(id); p.id = id; }
  doc.personaggi = ordinati;
  for (const b of doc.blocchi) if (b.tipo === 'battuta') b.pers = b.pers.id;
  const perNome = (nm) => { const u = nm.toUpperCase(); return ordinati.find((p) => p.sigla === u) || ordinati.find((p) => pulisci(p.nome) === u) || ordinati.find((p) => u.startsWith(p.sigla)) || ordinati.find((p) => u.length > 5 && u.slice(0, -1) === p.sigla.slice(0, -1)) || null; };
  for (const [q, nomi] of presenti) q.presenti = [...new Set(nomi.map((x) => perNome(x.replace(/\s*\(.*\)/, ''))?.id).filter(Boolean))];
  doc.seq = n;
  return normalizza(doc);
}
