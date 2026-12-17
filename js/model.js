// AiutoRegistApp — modello dati del copione di regia e operazioni
// (c) GPverse — Paolo Galimberti. Firma GPverse: vedi js/firma.js
//
// Il copione è un oggetto JSON. Ogni modifica è un'OPERAZIONE ({ op: 'nome', ...dati }):
// la stessa funzione applica() gira nel browser (modalità locale) e nel Worker (server),
// così le regole sono una sola. Ogni operazione finisce nel registro, legata alla prova in corso.

export const SCHEMA = 1;

export const RUOLI = {
  admin:   { nome: 'Admin',        desc: 'Tutto, compresi gli accessi' },
  regia:   { nome: 'Regia',        desc: 'Modifica copione, ruoli, prove e note' },
  tecnico: { nome: 'Tecnico',      desc: 'Legge tutto, scrive note luci e audio' },
  attore:  { nome: 'Attore',       desc: 'Legge tutto, scrive le sue note' },
  lettore: { nome: 'Sola lettura', desc: 'Legge soltanto' },
};

export const TIPI_NOTA = {
  regia:     { nome: 'Regia',      icona: '🎬' },
  movimento: { nome: 'Movimento',  icona: '👣' },
  luci:      { nome: 'Luci',       icona: '💡' },
  audio:     { nome: 'Audio',      icona: '🔊' },
  oggetti:   { nome: 'Oggetti',    icona: '🧺' },
  attore:    { nome: 'Attore',     icona: '🎭' },
};

// chi può scrivere quali tipi di nota
const NOTE_PER_RUOLO = {
  admin: Object.keys(TIPI_NOTA), regia: Object.keys(TIPI_NOTA),
  tecnico: ['luci', 'audio', 'oggetti'], attore: ['attore'], lettore: [],
};

export class ErroreOp extends Error {
  constructor(msg, codice = 400) { super(msg); this.codice = codice; }
}

// ---------------------------------------------------------------- utilità
export const clona = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

export function nuovoCopione(titolo = 'Nuovo copione') {
  return { schema: SCHEMA, titolo, autore: '', adattamento: '', personaggi: [], blocchi: [], note: [], prove: [], provaCorrente: null, registro: [], proposte: [], diario: [], seq: 0 };
}

export const RUOLI_TROUPE = ['Regia', 'Aiuto regia', 'Adattamento', 'Scenografia', 'Costumi', 'Trucco', 'Luci', 'Audio', 'Musiche', 'Coreografie', 'Direttore di scena', 'Fotografia', 'Grafica'];

export function produzioneVuota(doc = {}) {
  return {
    titolo: doc.titolo || '', sottotitolo: doc.autore ? 'di ' + doc.autore : '', compagnia: '', date: '', luogo: '',
    troupe: doc.adattamento ? [{ ruolo: 'Adattamento e regia', nomi: doc.adattamento }] : [],
    ringraziamenti: '',
    locandina: { immagine: null, w: 0, h: 0, testi: [] },
  };
}

// testi dei titoli di coda: cast (personaggio — interprete) + troupe + ringraziamenti
export function titoliDiCoda(doc) {
  const pr = doc.produzione || produzioneVuota(doc);
  const cast = doc.personaggi.filter((p) => p.interprete).map((p) => ({ ruolo: p.nome || p.sigla, nomi: p.interprete }));
  return { titolo: pr.titolo || doc.titolo, sottotitolo: pr.sottotitolo, compagnia: pr.compagnia, cast, troupe: pr.troupe || [], ringraziamenti: pr.ringraziamenti || '' };
}

export function normalizza(doc) {
  doc.schema ??= SCHEMA; doc.personaggi ??= []; doc.blocchi ??= []; doc.note ??= [];
  doc.prove ??= []; doc.registro ??= []; doc.proposte ??= []; doc.diario ??= [];
  doc.produzione ??= produzioneVuota(doc); doc.seq ??= doc.blocchi.length; doc.provaCorrente ??= null;
  for (const b of doc.blocchi) if (b.tipo === 'quadro') b.presenti ??= [];
  return doc;
}

// id nuovi: di norma progressivi; se l'operazione porta un idProposto (dato dal dispositivo, es. modifiche fatte offline)
// si usa quello, così le modifiche successive in coda trovano gli stessi id anche sul server
function nuovoId(doc, pref, o) {
  if (o && o.idProposto && _usati && !_usati.has(o) && /^q[a-z0-9]{6,16}$/.test(o.idProposto)) {
    const id = pref + o.idProposto;
    if (!idEsiste(doc, id)) { _usati.add(o); return id; }
  }
  doc.seq = (doc.seq || 0) + 1; return pref + doc.seq.toString(36).padStart(4, '0');
}
let _usati = null; // operazioni che hanno già usato il loro idProposto in questa applica()
const COLLEZIONI = ['blocchi', 'personaggi', 'note', 'proposte', 'prove', 'diario'];
function idEsiste(doc, id) { return COLLEZIONI.some((c) => doc[c].some((x) => x.id === id)); }
export function idProposto() { return 'q' + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 7); }
// assegna un idProposto a ogni operazione (anche a quelle dentro una proposta)
export function conIdProposti(ops) {
  for (const o of [].concat(ops)) { if (!o.idProposto) o.idProposto = idProposto(); if (Array.isArray(o.ops)) conIdProposti(o.ops); }
  return ops;
}
const slug = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'p';

export const indice = (doc, id) => doc.blocchi.findIndex((b) => b.id === id);
export const blocco = (doc, id) => doc.blocchi.find((b) => b.id === id);
export const personaggio = (doc, id) => doc.personaggi.find((p) => p.id === id);

function serveBlocco(doc, id) { const b = blocco(doc, id); if (!b) throw new ErroreOp('Blocco non trovato: ' + id, 404); return b; }
function servePers(doc, id) { const p = personaggio(doc, id); if (!p) throw new ErroreOp('Personaggio non trovato: ' + id, 404); return p; }
const corto = (s, n = 40) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const sigla = (doc, id) => personaggio(doc, id)?.sigla || id;

// posizione nel copione: atto e quadro di ogni blocco
export function mappaPosizioni(doc) {
  const m = new Map(); let atto = null, quadro = null;
  for (const b of doc.blocchi) {
    if (b.tipo === 'atto') { atto = b; quadro = null; }
    if (b.tipo === 'quadro') quadro = b;
    m.set(b.id, { atto: atto?.id || null, quadro: quadro?.id || null });
  }
  return m;
}
export function dove(doc, id) {
  const pos = mappaPosizioni(doc).get(id); if (!pos) return '';
  const a = blocco(doc, pos.atto)?.titolo, q = blocco(doc, pos.quadro)?.titolo;
  return [a, q].filter(Boolean).join(' · ');
}

// chi è in scena in un quadro: chi parla + chi è segnato presente
export function inScena(doc, quadroId) {
  const q = blocco(doc, quadroId); if (!q) return [];
  const ids = new Set(q.presenti || []);
  let dentro = false;
  for (const b of doc.blocchi) {
    if (b.id === quadroId) { dentro = true; continue; }
    if (dentro && (b.tipo === 'quadro' || b.tipo === 'atto')) break;
    if (dentro && b.tipo === 'battuta' && !b.tagliato) ids.add(b.pers);
  }
  return doc.personaggi.filter((p) => ids.has(p.id)).map((p) => p.id);
}

export function statistiche(doc) {
  const s = {};
  for (const p of doc.personaggi) s[p.id] = { battute: 0, parole: 0 };
  for (const b of doc.blocchi) if (b.tipo === 'battuta' && !b.tagliato && s[b.pers]) {
    s[b.pers].battute++; s[b.pers].parole += b.testo.replace(/\([^)]*\)/g, '').split(/\s+/).filter(Boolean).length;
  }
  return s;
}

// ---------------------------------------------------------------- permessi
// operazioni che possono stare dentro una proposta (modifiche al copione)
export const OPS_PROPONIBILI = ['battuta.modifica', 'battuta.personaggio', 'battuta.dividi', 'battuta.unisci', 'blocco.sposta', 'blocco.taglia',
  'blocco.nuovo', 'quadro.modifica', 'pers.modifica', 'pers.accorpa', 'pers.dividi', 'nota.aggiungi'];

export function puo(ruolo, op, doc, utente) {
  if (op.op === 'copione.importa') return ruolo === 'admin';
  if (ruolo === 'admin' || ruolo === 'regia') return true;
  if (op.op === 'proposta.nuova') return ruolo !== 'lettore';
  if (op.op === 'proposta.ritira') { const pr = doc.proposte.find((x) => x.id === op.id); return !!pr && pr.chi === utente; }
  if (!op.op.startsWith('nota.')) return false;
  const consentiti = NOTE_PER_RUOLO[ruolo] || [];
  if (op.op === 'nota.aggiungi') return consentiti.includes(op.tipo);
  const n = doc.note.find((x) => x.id === op.id);
  return !!n && n.chi === utente && consentiti.includes(n.tipo);
}

// ---------------------------------------------------------------- operazioni
// ogni operazione: (doc, op, ctx) => descrizione per il registro (stringa) ; modifica doc sul posto
const OPS = {
  // --- info generali
  'info.modifica'(doc, o) {
    for (const k of ['titolo', 'autore', 'adattamento']) if (o[k] !== undefined) doc[k] = String(o[k]);
    return 'Modificate le informazioni del copione';
  },

  // --- battute e blocchi
  'blocco.nuovo'(doc, o) {
    const tipi = ['battuta', 'didascalia', 'descrizione', 'quadro', 'atto'];
    if (!tipi.includes(o.tipo)) throw new ErroreOp('Tipo di blocco non valido');
    const b = { id: nuovoId(doc, 'b', o), tipo: o.tipo };
    if (o.tipo === 'battuta') { servePers(doc, o.pers); b.pers = o.pers; b.testo = String(o.testo || ''); }
    else if (o.tipo === 'didascalia' || o.tipo === 'descrizione') b.testo = String(o.testo || '');
    else { b.titolo = String(o.titolo || (o.tipo === 'atto' ? 'NUOVO ATTO' : 'NUOVO QUADRO')); if (o.tipo === 'quadro') b.presenti = []; }
    b.nuovo = true;
    const i = o.dopo ? indice(doc, o.dopo) : -1;
    if (o.dopo && i < 0) throw new ErroreOp('Posizione non trovata', 404);
    doc.blocchi.splice(i + 1, 0, b);
    o._id = b.id;
    return o.tipo === 'battuta' ? `Aggiunta battuta di ${sigla(doc, b.pers)}: «${corto(b.testo)}»`
      : o.tipo === 'didascalia' || o.tipo === 'descrizione' ? `Aggiunta ${o.tipo === 'didascalia' ? 'indicazione di scena' : 'descrizione'}: «${corto(b.testo)}»` : `Aggiunto ${o.tipo} ${b.titolo}`;
  },

  'battuta.modifica'(doc, o) {
    const b = serveBlocco(doc, o.id);
    if (!('testo' in b)) throw new ErroreOp('Questo blocco non ha testo');
    const prima = b.testo; b.testo = String(o.testo);
    if (b.tipo !== 'quadro' && b.tipo !== 'atto') { b.originale ??= prima; }
    return `Modificata ${b.tipo === 'battuta' ? 'battuta di ' + sigla(doc, b.pers) : b.tipo === 'descrizione' ? 'descrizione' : 'indicazione di scena'}: «${corto(prima)}» → «${corto(b.testo)}»`;
  },

  'battuta.personaggio'(doc, o) {
    const b = serveBlocco(doc, o.id); if (b.tipo !== 'battuta') throw new ErroreOp('Non è una battuta');
    servePers(doc, o.pers); const da = b.pers; b.pers = o.pers; b.persOriginale ??= da;
    return `Battuta «${corto(b.testo)}» passata da ${sigla(doc, da)} a ${sigla(doc, o.pers)}`;
  },

  'battuta.dividi'(doc, o) {
    const b = serveBlocco(doc, o.id); if (b.tipo !== 'battuta') throw new ErroreOp('Non è una battuta');
    const pos = Math.max(0, Math.min(b.testo.length, o.pos | 0));
    const a = b.testo.slice(0, pos).trim(), c = b.testo.slice(pos).trim();
    if (!a || !c) throw new ErroreOp('Il punto di divisione deve stare dentro la battuta');
    const pers2 = o.pers2 || b.pers; servePers(doc, pers2);
    b.testo = a;
    const nb = { id: nuovoId(doc, 'b', o), tipo: 'battuta', pers: pers2, testo: c, nuovo: true };
    doc.blocchi.splice(indice(doc, b.id) + 1, 0, nb); o._id = nb.id;
    return `Divisa battuta di ${sigla(doc, b.pers)}: seconda parte a ${sigla(doc, pers2)} («${corto(c)}»)`;
  },

  'battuta.unisci'(doc, o) {
    const i = indice(doc, o.id); const b = doc.blocchi[i], c = doc.blocchi[i + 1];
    if (!b || b.tipo !== 'battuta' || !c || c.tipo !== 'battuta') throw new ErroreOp('Si possono unire solo due battute consecutive');
    b.testo = b.testo + '\n' + c.testo;
    doc.blocchi.splice(i + 1, 1);
    for (const n of doc.note) if (n.blocco === c.id) n.blocco = b.id;
    return `Unite due battute in una di ${sigla(doc, b.pers)} (prima di ${sigla(doc, c.pers)})`;
  },

  'blocco.sposta'(doc, o) {
    const i = indice(doc, o.id); if (i < 0) throw new ErroreOp('Blocco non trovato', 404);
    const [b] = doc.blocchi.splice(i, 1);
    const j = o.dopo ? indice(doc, o.dopo) : -1;
    if (o.dopo && j < 0) { doc.blocchi.splice(i, 0, b); throw new ErroreOp('Posizione non trovata', 404); }
    doc.blocchi.splice(j + 1, 0, b);
    return `Spostato ${b.tipo === 'battuta' ? 'battuta di ' + sigla(doc, b.pers) : b.tipo}: «${corto(b.testo || b.titolo)}»`;
  },

  'blocco.taglia'(doc, o) {
    const b = serveBlocco(doc, o.id); b.tagliato = !!o.tagliato;
    if (o.motivo) b.motivoTaglio = String(o.motivo);
    const cosa = b.tipo === 'battuta' ? 'battuta di ' + sigla(doc, b.pers) : b.tipo;
    return `${b.tagliato ? 'Tagliata' : 'Ripristinata'} ${cosa}: «${corto(b.testo || b.titolo)}»`;
  },

  'blocco.elimina'(doc, o) {
    const i = indice(doc, o.id); if (i < 0) throw new ErroreOp('Blocco non trovato', 404);
    const [b] = doc.blocchi.splice(i, 1);
    doc.note = doc.note.filter((n) => n.blocco !== b.id);
    return `Eliminato definitivamente ${b.tipo}: «${corto(b.testo || b.titolo)}»`;
  },

  'quadro.modifica'(doc, o) {
    const b = serveBlocco(doc, o.id); if (b.tipo !== 'quadro' && b.tipo !== 'atto') throw new ErroreOp('Non è un atto o un quadro');
    if (o.titolo !== undefined) b.titolo = String(o.titolo);
    if (o.presenti && b.tipo === 'quadro') { for (const p of o.presenti) servePers(doc, p); b.presenti = [...new Set(o.presenti)]; }
    return `Modificato ${b.tipo} ${b.titolo}`;
  },

  // --- personaggi
  'pers.nuovo'(doc, o) {
    const s = String(o.sigla || '').trim().toUpperCase(); if (!s) throw new ErroreOp('Serve una sigla');
    let id = slug(s); while (personaggio(doc, id)) id += 'x';
    doc.personaggi.push({ id, sigla: s, nome: String(o.nome || s), interprete: String(o.interprete || ''), coro: !!o.coro });
    o._id = id; return `Nuovo personaggio ${s}`;
  },
  'pers.modifica'(doc, o) {
    const p = servePers(doc, o.id); const prima = { ...p };
    if (o.sigla !== undefined) p.sigla = String(o.sigla).trim().toUpperCase();
    for (const k of ['nome', 'interprete']) if (o[k] !== undefined) p[k] = String(o[k]);
    if (o.coro !== undefined) p.coro = !!o.coro;
    const cambi = [];
    if (prima.sigla !== p.sigla) cambi.push(`sigla ${prima.sigla} → ${p.sigla}`);
    if (prima.nome !== p.nome) cambi.push(`nome → ${p.nome}`);
    if (prima.interprete !== p.interprete) cambi.push(`interprete ${prima.interprete || '—'} → ${p.interprete || '—'}`);
    return `Personaggio ${p.sigla}: ${cambi.join(', ') || 'nessun cambiamento'}`;
  },
  'pers.accorpa'(doc, o) {
    const dest = servePers(doc, o.in); const da = (o.da || []).filter((x) => x !== o.in).map((x) => servePers(doc, x));
    if (!da.length) throw new ErroreOp('Scegli almeno un personaggio da accorpare');
    const ids = new Set(da.map((p) => p.id)); let n = 0;
    for (const b of doc.blocchi) {
      if (b.tipo === 'battuta' && ids.has(b.pers)) { b.persOriginale ??= b.pers; b.pers = dest.id; n++; }
      if (b.tipo === 'quadro') b.presenti = [...new Set(b.presenti.map((x) => (ids.has(x) ? dest.id : x)))];
    }
    doc.personaggi = doc.personaggi.filter((p) => !ids.has(p.id));
    return `Accorpati ${da.map((p) => p.sigla).join(', ')} in ${dest.sigla} (${n} battute)`;
  },
  'pers.dividi'(doc, o) {
    const da = servePers(doc, o.id);
    const nuovo = OPS['pers.nuovo'](doc, { ...o.nuovo, _: 0 }) && doc.personaggi[doc.personaggi.length - 1];
    const sel = new Set(o.battute || []); let n = 0;
    for (const b of doc.blocchi) if (b.tipo === 'battuta' && sel.has(b.id) && b.pers === da.id) { b.persOriginale ??= b.pers; b.pers = nuovo.id; n++; }
    o._id = nuovo.id;
    return `Diviso ${da.sigla}: ${n} battute passate al nuovo personaggio ${nuovo.sigla}`;
  },
  'pers.ordina'(doc, o) {
    const ord = o.ordine || []; const pos = new Map(ord.map((id, i) => [id, i]));
    doc.personaggi.sort((a, b) => (pos.get(a.id) ?? 999) - (pos.get(b.id) ?? 999));
    return 'Riordinato l\'elenco dei personaggi';
  },
  'pers.elimina'(doc, o) {
    const p = servePers(doc, o.id);
    if (doc.blocchi.some((b) => b.tipo === 'battuta' && b.pers === p.id)) throw new ErroreOp(`${p.sigla} ha ancora delle battute: accorpalo o riassegnale prima`);
    doc.personaggi = doc.personaggi.filter((x) => x.id !== p.id);
    for (const b of doc.blocchi) if (b.tipo === 'quadro') b.presenti = b.presenti.filter((x) => x !== p.id);
    return `Eliminato personaggio ${p.sigla}`;
  },

  // --- note, movimenti, luci, audio
  'nota.aggiungi'(doc, o, ctx) {
    if (!TIPI_NOTA[o.tipo]) throw new ErroreOp('Tipo di nota non valido');
    serveBlocco(doc, o.blocco);
    const testo = String(o.testo || '').trim(); if (!testo) throw new ErroreOp('La nota è vuota');
    const n = { id: nuovoId(doc, 'n', o), blocco: o.blocco, tipo: o.tipo, testo, chi: ctx.utente, ts: ctx.ora, prova: doc.provaCorrente };
    if (o.pianta) n.pianta = o.pianta;
    doc.note.push(n); o._id = n.id;
    return `Nota ${TIPI_NOTA[o.tipo].nome.toLowerCase()} su «${corto(blocco(doc, o.blocco).testo || blocco(doc, o.blocco).titolo, 30)}»: ${corto(testo, 60)}`;
  },
  'nota.modifica'(doc, o) {
    const n = doc.note.find((x) => x.id === o.id); if (!n) throw new ErroreOp('Nota non trovata', 404);
    if (o.testo !== undefined) n.testo = String(o.testo);
    if (o.tipo !== undefined && TIPI_NOTA[o.tipo]) n.tipo = o.tipo;
    if (o.risolta !== undefined) n.risolta = !!o.risolta;
    return `Modificata nota: ${corto(n.testo, 60)}`;
  },
  'nota.elimina'(doc, o) {
    const n = doc.note.find((x) => x.id === o.id); if (!n) throw new ErroreOp('Nota non trovata', 404);
    doc.note = doc.note.filter((x) => x.id !== o.id);
    return `Eliminata nota: ${corto(n.testo, 60)}`;
  },

  // --- prove
  'prova.nuova'(doc, o, ctx) {
    const p = { id: nuovoId(doc, 'p', o), data: String(o.data || ctx.ora.slice(0, 10)), titolo: String(o.titolo || 'Prova'), note: String(o.note || ''), aperta: true };
    for (const x of doc.prove) x.aperta = false;
    doc.prove.push(p); doc.provaCorrente = p.id; o._id = p.id;
    return `Iniziata prova «${p.titolo}» del ${p.data.split('-').reverse().join('/')}`;
  },
  'prova.modifica'(doc, o) {
    const p = doc.prove.find((x) => x.id === o.id); if (!p) throw new ErroreOp('Prova non trovata', 404);
    for (const k of ['data', 'titolo', 'note']) if (o[k] !== undefined) p[k] = String(o[k]);
    return `Modificata prova «${p.titolo}»`;
  },
  'prova.chiudi'(doc) {
    const p = doc.prove.find((x) => x.id === doc.provaCorrente); if (p) p.aperta = false;
    doc.provaCorrente = null; return `Chiusa prova «${p?.titolo || ''}»`;
  },
  'prova.riapri'(doc, o) {
    const p = doc.prove.find((x) => x.id === o.id); if (!p) throw new ErroreOp('Prova non trovata', 404);
    for (const x of doc.prove) x.aperta = false; p.aperta = true; doc.provaCorrente = p.id;
    return `Riaperta prova «${p.titolo}»`;
  },


  // --- appunti e proposte (es. il regista durante la prova): si applicano solo se confermate
  'proposta.nuova'(doc, o, ctx) {
    const ops = Array.isArray(o.ops) ? o.ops : [];
    for (const x of ops) if (!OPS_PROPONIBILI.includes(x?.op)) throw new ErroreOp('Operazione non ammessa in una proposta: ' + x?.op);
    const testo = String(o.testo || '').trim();
    if (!testo && !ops.length) throw new ErroreOp('Appunto vuoto');
    if (o.blocco) serveBlocco(doc, o.blocco);
    // verifica che le modifiche siano applicabili adesso (senza salvarle)
    if (ops.length) applica(doc, ops, { ...ctx, ruolo: 'admin' });
    const pr = { id: nuovoId(doc, 'x', o), chi: ctx.utente, da: String(o.da || '').slice(0, 60), ts: ctx.ora, prova: doc.provaCorrente, blocco: o.blocco || null, testo, ops, stato: 'attesa' };
    doc.proposte.push(pr); o._id = pr.id;
    const chi = pr.da ? `${pr.da} (appuntato da ${ctx.utente})` : ctx.utente;
    return ops.length ? `Proposta di ${chi}: ${testo || ops.length + ' modifiche'}` : `Appunto di ${chi}: ${corto(testo, 70)}`;
  },
  'proposta.accetta'(doc, o, ctx) {
    const pr = doc.proposte.find((x) => x.id === o.id); if (!pr) throw new ErroreOp('Proposta non trovata', 404);
    if (pr.stato !== 'attesa') throw new ErroreOp('Proposta già gestita');
    const ops = Array.isArray(o.ops) ? o.ops : pr.ops; // l'aiuto regia può correggerla prima di confermare
    let desc = [];
    if (ops.length) {
      const ris = applica(doc, ops, { ...ctx, ruolo: 'admin' });
      const reg = doc.registro;
      Object.assign(doc, ris.doc); doc.registro = reg; // il registro lo scrive applica() esterno
      desc = ris.voci.map((v) => v.desc);
    }
    const pr2 = doc.proposte.find((x) => x.id === o.id);
    Object.assign(pr2, { stato: ops.length ? 'accettata' : 'fatta', esitoDa: ctx.utente, esitoTs: ctx.ora });
    const chi = pr2.da || pr2.chi;
    return ops.length ? `Confermata proposta di ${chi}${pr2.testo ? ' («' + corto(pr2.testo, 50) + '»)' : ''}: ${desc.join(' · ')}` : `Appunto di ${chi} segnato come fatto`;
  },
  'proposta.rifiuta'(doc, o, ctx) {
    const pr = doc.proposte.find((x) => x.id === o.id); if (!pr) throw new ErroreOp('Proposta non trovata', 404);
    if (pr.stato !== 'attesa') throw new ErroreOp('Proposta già gestita');
    Object.assign(pr, { stato: 'rifiutata', esitoDa: ctx.utente, esitoTs: ctx.ora, motivo: String(o.motivo || '') });
    return `Lasciato com'era: proposta di ${pr.chi}${pr.testo ? ' («' + corto(pr.testo, 50) + '»)' : ''}`;
  },
  'proposta.ritira'(doc, o) {
    const pr = doc.proposte.find((x) => x.id === o.id); if (!pr) throw new ErroreOp('Proposta non trovata', 404);
    if (pr.stato !== 'attesa') throw new ErroreOp('Proposta già gestita');
    pr.stato = 'ritirata'; return `Ritirata proposta di ${pr.chi}`;
  },

  // --- diario: memoria della produzione
  'diario.nota'(doc, o, ctx) {
    const testo = String(o.testo || '').trim(); if (!testo) throw new ErroreOp('Nota di diario vuota');
    const d = { id: nuovoId(doc, 'd', o), tipo: 'nota', ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, titolo: String(o.titolo || ''), testo };
    doc.diario.push(d); o._id = d.id; return `Diario: ${corto(d.titolo || testo, 70)}`;
  },
  'diario.versione'(doc, o, ctx) {
    const d = { id: nuovoId(doc, 'd', o), tipo: 'versione', ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, titolo: String(o.titolo || 'Versione'), testo: String(o.testo || ''), rif: o.rif || null };
    doc.diario.push(d); o._id = d.id; return `Segnata versione «${d.titolo}»`;
  },
  'diario.elimina'(doc, o) {
    const d = doc.diario.find((x) => x.id === o.id); if (!d) throw new ErroreOp('Voce non trovata', 404);
    doc.diario = doc.diario.filter((x) => x.id !== o.id); return `Eliminata voce di diario «${corto(d.titolo || d.testo, 50)}»`;
  },

  // --- ripristino di una parte da una versione passata
  'blocco.ripristina'(doc, o) {
    const vecchio = o.blocco; if (!vecchio?.id || !vecchio.tipo) throw new ErroreOp('Blocco da ripristinare non valido');
    if (vecchio.tipo === 'battuta' && !personaggio(doc, vecchio.pers)) throw new ErroreOp('Il personaggio di quella battuta non esiste più: ricrealo prima');
    const i = indice(doc, vecchio.id);
    if (i >= 0) doc.blocchi[i] = clona(vecchio);
    else { const j = o.dopo ? indice(doc, o.dopo) : -1; doc.blocchi.splice(j + 1, 0, clona(vecchio)); }
    return `Ripristinato com'era ${vecchio.tipo === 'battuta' ? 'battuta di ' + sigla(doc, vecchio.pers) : vecchio.tipo}${o.da ? ' (da ' + o.da + ')' : ''}: «${corto(vecchio.testo || vecchio.titolo)}»`;
  },
  'quadro.ripristina'(doc, o) {
    const q = serveBlocco(doc, o.quadro); if (q.tipo !== 'quadro') throw new ErroreOp('Non è un quadro');
    const nuovi = (o.blocchi || []).map(clona);
    for (const b of nuovi) if (b.tipo === 'battuta' && !personaggio(doc, b.pers)) throw new ErroreOp(`Manca il personaggio ${b.pers}: ricrealo prima di ripristinare`);
    const i = indice(doc, q.id); let j = i + 1;
    while (j < doc.blocchi.length && doc.blocchi[j].tipo !== 'quadro' && doc.blocchi[j].tipo !== 'atto') j++;
    const tolti = doc.blocchi.splice(i + 1, j - i - 1, ...nuovi);
    if (o.testata) Object.assign(q, { titolo: o.testata.titolo, presenti: o.testata.presenti || q.presenti });
    const restano = new Set(doc.blocchi.map((b) => b.id));
    for (const n of doc.note) if (!restano.has(n.blocco)) n.blocco = q.id; // le note non si perdono
    return `Ripristinato il ${q.titolo}${o.da ? ' com\'era in «' + o.da + '»' : ''} (${tolti.length} → ${nuovi.length} blocchi)`;
  },

  // --- produzione: titolo, titoli di coda, locandina
  'produzione.modifica'(doc, o) {
    const pr = doc.produzione;
    for (const k of ['titolo', 'sottotitolo', 'compagnia', 'date', 'luogo', 'ringraziamenti']) if (o[k] !== undefined) pr[k] = String(o[k]);
    if (Array.isArray(o.troupe)) pr.troupe = o.troupe.map((t) => ({ ruolo: String(t.ruolo || '').slice(0, 80), nomi: String(t.nomi || '').slice(0, 300) })).filter((t) => t.ruolo || t.nomi);
    if (o.titolo !== undefined) doc.titolo = pr.titolo || doc.titolo;
    return 'Modificati i dati di produzione';
  },
  'locandina.modifica'(doc, o) {
    const l = doc.produzione.locandina;
    if (o.immagine !== undefined) { l.immagine = o.immagine ? String(o.immagine) : null; l.w = o.w | 0; l.h = o.h | 0; }
    if (Array.isArray(o.testi)) l.testi = o.testi.slice(0, 20).map((t) => ({
      id: String(t.id || ''), tipo: String(t.tipo || 'libero'), testo: String(t.testo || '').slice(0, 2000),
      x: +t.x || 0, y: +t.y || 0, w: +t.w || 0.8, size: +t.size || 0.05, colore: String(t.colore || '#ffffff'), font: String(t.font || 'serif'),
      peso: String(t.peso || '700'), allinea: ['left', 'center', 'right'].includes(t.allinea) ? t.allinea : 'center', ombra: !!t.ombra, maiuscolo: !!t.maiuscolo, interlinea: +t.interlinea || 1.2,
    }));
    return o.immagine !== undefined ? 'Caricata la grafica della locandina' : 'Modificata l\'impaginazione della locandina';
  },

  // --- annulla una modifica: rimette com'erano le parti toccate, solo se nessuno le ha cambiate nel frattempo
  'modifica.annulla'(doc, o) {
    const conflitto = () => new ErroreOp('Non posso annullare: nel frattempo qualcuno ha modificato la stessa parte del copione', 409);
    const P = o.prima || {}, D = o.dopo || {};
    for (const c of COLLEZIONI) for (const id of Object.keys(D[c] || {})) {
      if (canonico(doc[c].find((x) => x.id === id) || null) !== canonico(D[c][id])) throw conflitto();
    }
    if (o.ordineDopo && impronta(doc.blocchi.map((b) => b.id)) !== o.ordineDopo) throw conflitto();
    if (o.ordinePersDopo && impronta(doc.personaggi.map((p) => p.id)) !== o.ordinePersDopo) throw conflitto();
    for (const k of Object.keys(D.campi || {})) if (canonico(doc[k] ?? null) !== canonico(D.campi[k])) throw conflitto();
    // note che restano su blocchi che spariscono: le sposto sul blocco precedente che resta
    const ordineOra = doc.blocchi.map((b) => b.id);
    for (const c of COLLEZIONI) for (const id of Object.keys(D[c] || {})) {
      const vecchio = P[c]?.[id] ?? null, i = doc[c].findIndex((x) => x.id === id);
      if (!vecchio) { if (i >= 0) doc[c].splice(i, 1); }
      else if (i >= 0) doc[c][i] = clona(vecchio);
      else doc[c].push(clona(vecchio));
    }
    if (Array.isArray(o.ordinePrima)) { const m = new Map(doc.blocchi.map((b) => [b.id, b])); doc.blocchi = o.ordinePrima.map((id) => m.get(id)).filter(Boolean).concat(doc.blocchi.filter((b) => !o.ordinePrima.includes(b.id))); }
    if (Array.isArray(o.ordinePersPrima)) { const m = new Map(doc.personaggi.map((p) => [p.id, p])); doc.personaggi = o.ordinePersPrima.map((id) => m.get(id)).filter(Boolean).concat(doc.personaggi.filter((p) => !o.ordinePersPrima.includes(p.id))); }
    for (const k of Object.keys(P.campi || {})) doc[k] = clona(P.campi[k]);
    const restano = new Set(doc.blocchi.map((b) => b.id));
    for (const n of doc.note) if (!restano.has(n.blocco)) {
      const j = ordineOra.indexOf(n.blocco); let k = j - 1; while (k >= 0 && !restano.has(ordineOra[k])) k--;
      n.blocco = k >= 0 ? ordineOra[k] : doc.blocchi[0]?.id || n.blocco;
    }
    return 'Annullato: ' + corto(o.desc || 'ultima modifica', 80);
  },

  // --- sostituzione completa (import di un copione)
  'copione.importa'(doc, o) {
    const nuovo = normalizza(clona(o.copione));
    const reg = doc.registro;
    for (const k of Object.keys(doc)) delete doc[k];
    Object.assign(doc, nuovo, { registro: reg }); normalizza(doc);
    return `Importato copione «${doc.titolo}» (${doc.blocchi.length} blocchi)`;
  },
};

export const OPERAZIONI = Object.keys(OPS);

// JSON con le chiavi in ordine: per confrontare due oggetti senza badare all'ordine dei campi
export function canonico(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
}
function impronta(ids) { let h = 2166136261; for (const ch of ids.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + ids.length; }
const CAMPI = ['titolo', 'autore', 'adattamento', 'provaCorrente', 'produzione'];
// costruisce l'operazione che riporta "dopo" a "prima" (null se non c'è niente da annullare)
export function opAnnulla(prima, dopo, desc) {
  const o = { op: 'modifica.annulla', desc, prima: {}, dopo: {} }; let n = 0;
  for (const c of COLLEZIONI) {
    const P = new Map(prima[c].map((x) => [x.id, x])), D = new Map(dopo[c].map((x) => [x.id, x]));
    for (const id of new Set([...P.keys(), ...D.keys()])) {
      const a = P.get(id) || null, b = D.get(id) || null;
      if (canonico(a) !== canonico(b)) { (o.prima[c] ||= {})[id] = a; (o.dopo[c] ||= {})[id] = b; n++; }
    }
  }
  for (const k of CAMPI) if (canonico(prima[k] ?? null) !== canonico(dopo[k] ?? null)) { (o.prima.campi ||= {})[k] = prima[k] ?? null; (o.dopo.campi ||= {})[k] = dopo[k] ?? null; n++; }
  const ip = prima.blocchi.map((b) => b.id), id = dopo.blocchi.map((b) => b.id);
  if (impronta(ip) !== impronta(id)) { o.ordinePrima = ip; o.ordineDopo = impronta(id); n++; }
  const pp = prima.personaggi.map((p) => p.id), pd = dopo.personaggi.map((p) => p.id);
  if (impronta(pp) !== impronta(pd)) { o.ordinePersPrima = pp; o.ordinePersDopo = impronta(pd); }
  return n ? o : null;
}
export const MAX_REGISTRO = 5000;

// applica una lista di operazioni; ctx = { utente, ruolo, ora }
// ritorna { doc, voci } — doc è una copia nuova, l'originale non viene toccato
export function applica(docIn, ops, ctx) {
  const prec = _usati; _usati = new WeakSet();
  try { return applicaDentro(docIn, ops, ctx); } finally { _usati = prec; }
}
function applicaDentro(docIn, ops, ctx) {
  const doc = normalizza(clona(docIn));
  const voci = [];
  ctx = { utente: 'locale', ruolo: 'admin', ora: new Date().toISOString(), ...ctx };
  for (const o of [].concat(ops)) {
    const fn = OPS[o?.op]; if (!fn) throw new ErroreOp('Operazione sconosciuta: ' + o?.op);
    if (!puo(ctx.ruolo, o, doc, ctx.utente)) throw new ErroreOp('Il tuo ruolo non permette questa modifica', 403);
    const desc = fn(doc, o, ctx);
    const voce = { id: nuovoId(doc, 'r'), ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, op: o.op, desc, blocco: o.id || o.blocco || o._id || null };
    doc.registro.push(voce); voci.push(voce);
  }
  if (doc.registro.length > MAX_REGISTRO) doc.registro.splice(0, doc.registro.length - MAX_REGISTRO);
  return { doc, voci, ops };
}
