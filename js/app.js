// ╔══════════════════════════════════════════════════════════════════╗
// ║  GPverse — AiutoRegistApp · ideata e firmata da Paolo Galimberti  ║
// ╚══════════════════════════════════════════════════════════════════╝
// Avvio, stato, copione, appunti, ruoli. Le altre viste sono in viste.js.

import { VERSIONE, STORIA } from './versione.js';
import { FIRMA, firmaIntegra } from './firma.js';
import { applica, opAnnulla, conIdProposti, inScena, statistiche, mappaPosizioni, dove, blocco, indice, personaggio, TIPI_NOTA, RUOLI, puo, OPS_PROPONIBILI } from './model.js';
import { creaStore, LS, ErroreRete } from './store.js';
import { $, $$, esc, ricco, toast, quando, dataIt, finestra, conferma, chiediTesto, diffParole, dettaturaDisponibile, detta } from './ui.js';
import * as viste from './viste.js';

// ---------------------------------------------------------------- stato
export const A = {
  store: null, doc: null, vista: 'copione', sel: null, annulla: [], versioneServer: null,
  filtri: { cerca: '', tagli: LS.get('f.tagli', true), note: LS.get('f.note', true), solo: LS.get('f.solo', '') },
  get io() { return A.store?.io || null; },
  get ruolo() { return A.io?.ruolo || 'lettore'; },
  get regia() { return ['admin', 'regia'].includes(A.ruolo); },
  get miei() { return new Set(A.io?.pers?.length ? A.io.pers : LS.get('mieiPers', [])); },
};

// ---------------------------------------------------------------- operazioni con anteprima
// fai(ops): se il ruolo non può modificare direttamente, diventa una proposta.
// anteprima: mostra "il copione diventa così" con Conferma / Lascia com'era.
export async function fai(ops, { anteprima = true, titolo = 'Il copione diventa così', propostaId = null, testoProposta = '', blocco: bl = null } = {}) {
  ops = [].concat(ops);
  const contenuto = ops.every((o) => OPS_PROPONIBILI.includes(o.op));
  const diretto = ops.every((o) => puo(A.ruolo, o, A.doc, A.io?.nome));
  let invio = ops;
  if (!diretto) {
    if (!contenuto) return toast('Il tuo ruolo non permette questa modifica', true), null;
    invio = [{ op: 'proposta.nuova', ops, blocco: bl || ops[0].id || ops[0].blocco || null, testo: testoProposta }];
    titolo = 'Proposta: il copione diventerebbe così';
  }
  if (propostaId) invio = [{ op: 'proposta.accetta', id: propostaId, ops }];
  if (anteprima) {
    const ok = await mostraAnteprima(ops, titolo, diretto ? 'Conferma' : 'Invia la proposta');
    if (!ok) { toast('Lasciato com\'era'); return null; }
  }
  return esegui(invio);
}

export async function esegui(ops, { annullabile = true } = {}) {
  ops = conIdProposti([].concat(ops));
  const prima = A.doc;
  try {
    statoRete('...');
    const r = await A.store.esegui(ops);
    A.doc = r.doc; statoRete(r.inCoda ? 'ko' : 'ok'); disegna();
    if (r.inCoda) toast(`📴 Senza rete: modifica tenuta qui, la invio appena torna la connessione (${r.inCoda} in attesa)`, false, 4500);
    else if (annullabile && prima) ricordaAnnulla(prima, ops, r);
    return r;
  } catch (e) {
    statoRete(e instanceof ErroreRete && e.codice === 0 ? 'ko' : 'ok');
    toast(e.message || 'Errore', true, 4500);
    if (e.codice === 401) avvio();
    return null;
  }
}

// ---------------------------------------------------------------- annulla l'ultima modifica
// Regia e admin: si rimettono com'erano le parti toccate (se nessuno le ha cambiate nel frattempo).
// Gli altri ruoli: si può annullare la propria nota o ritirare la propria proposta.
const OP_NON_ANNULLABILI = ['copione.importa', 'modifica.annulla'];
function serverAggiornato() { return A.store.tipo === 'locale' || confrontaVersioni(A.versioneServer, 'V.0.1.5') >= 0; }
export function confrontaVersioni(a, b) {
  const n = (v) => String(v || '0').replace(/^V\./, '').split('.').map((x) => +x || 0);
  const x = n(a), y = n(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0;
}
function ricordaAnnulla(prima, ops, r) {
  if (ops.some((o) => OP_NON_ANNULLABILI.includes(o.op))) return;
  const desc = r.voci?.[0]?.desc + (r.voci?.length > 1 ? ` (+${r.voci.length - 1})` : '');
  let inv = null;
  if (A.regia && r.ctx && serverAggiornato()) {
    try {
      const dopo = applica(prima, JSON.parse(JSON.stringify(ops)), r.ctx).doc;
      inv = opAnnulla(prima, dopo, desc);
      if (inv && JSON.stringify(inv).length > 400_000) inv = null; // troppo grande: c'è il diario per tornare indietro
    } catch { inv = null; }
    inv &&= [inv];
  } else if (ops.length === 1) {
    const o = ops[0], id = r.ids?.[0];
    if (o.op === 'nota.aggiungi' && id) inv = [{ op: 'nota.elimina', id }];
    if (o.op === 'proposta.nuova' && id) inv = [{ op: 'proposta.ritira', id }];
    const n = prima.note.find((x) => x.id === o.id);
    if (o.op === 'nota.modifica' && n) inv = [{ op: 'nota.modifica', id: n.id, testo: n.testo, risolta: !!n.risolta }];
    if (o.op === 'nota.elimina' && n) inv = [{ op: 'nota.aggiungi', blocco: n.blocco, tipo: n.tipo, testo: n.testo }];
  }
  if (!inv) return;
  A.annulla.push({ desc, ops: inv }); if (A.annulla.length > 15) A.annulla.shift();
  aggiornaAnnulla();
  toast('✓ ' + desc, false, 6000, { testo: '↶ Annulla', fn: annullaUltima });
}
function aggiornaAnnulla() { const b = $('#annulla'); if (b) b.hidden = !A.annulla.length; }
export async function annullaUltima() {
  const u = A.annulla.at(-1); if (!u) return toast('Niente da annullare');
  let dopo;
  try { dopo = applica(A.doc, JSON.parse(JSON.stringify(u.ops)), { utente: A.io?.nome, ruolo: A.ruolo }).doc; }
  catch (e) { A.annulla.pop(); aggiornaAnnulla(); return toast(e.message, true, 5000); }
  const ok = await finestra({
    titolo: '↶ Annulla: ' + u.desc, larga: true,
    html: `<p class="nota-dim">Il copione torna com'era prima di questa modifica. Resta comunque scritto nel registro.</p>${htmlDiff(A.doc, dopo)}`,
    pulsanti: [{ testo: 'Lascia così', valore: false }, { testo: '↶ Annulla la modifica', valore: true, classe: 'verde' }],
  });
  if (!ok) return;
  A.annulla.pop(); aggiornaAnnulla();
  const r = await esegui(u.ops, { annullabile: false });
  if (r) toast('↶ Annullato');
}

// ---------------------------------------------------------------- modifiche in attesa (senza rete)
async function inviaCoda({ silenzioso = false } = {}) {
  if (!A.store?.coda().length) return statoRete(A.store?.tipo === 'remoto' ? 'ok' : '');
  const { inviate, scartate } = await A.store.svuotaCoda();
  if (inviate || scartate.length) { A.doc = A.store.doc; disegna(); }
  statoRete(A.store.coda().length ? 'ko' : 'ok');
  if (inviate && !silenzioso) toast(`📶 Rete tornata: ${inviate} modific${inviate === 1 ? 'a inviata' : 'he inviate'} al server ✓`);
  if (scartate.length) mostraScartate();
}
const motivoChiaro = (m) => (/non trovat/i.test(m || '') ? 'la parte a cui si riferiva non c\'è più: qualcuno l\'ha eliminata o spostata nel frattempo'
  : /ruolo/i.test(m || '') ? 'il tuo ruolo non permette questa modifica' : m || 'motivo sconosciuto');
export async function mostraScartate() {
  const sc = A.store.scartate(); if (!sc.length) return;
  const testo = sc.map((v) => `${quando(v.ts)} — ${v.desc}\n  motivo: ${motivoChiaro(v.errore)}`).join('\n');
  const r = await finestra({
    titolo: '⚠️ Modifiche non salvate',
    html: `<p>Queste modifiche le avevi fatte senza rete, ma quando le ho inviate il server non le ha accettate (di solito perché nel frattempo qualcuno aveva cambiato la stessa parte). Rifalle a mano se servono ancora:</p>
      <ul>${sc.map((v) => `<li><b>${esc(v.desc)}</b> <small class="nota-dim">${quando(v.ts)}</small><br><small>${esc(motivoChiaro(v.errore))}</small></li>`).join('')}</ul>`,
    pulsanti: [{ testo: 'Copia l\'elenco', valore: async () => { await navigator.clipboard?.writeText(testo); toast('Copiato'); return undefined; } }, { testo: 'Ho visto, togli l\'avviso', valore: 'ok', classe: 'verde' }, { testo: 'Dopo', valore: null }],
  });
  if (r === 'ok') A.store.dimenticaScartate();
}
export { inviaCoda };

export function differenze(prima, dopo) {
  const P = new Map(prima.blocchi.map((b) => [b.id, b])), D = new Map(dopo.blocchi.map((b) => [b.id, b]));
  const chiave = (b) => JSON.stringify([b.tipo, b.testo, b.titolo, b.pers, !!b.tagliato, b.presenti]);
  const out = [];
  const mossi = spostati(prima, dopo);
  for (const b of dopo.blocchi) {
    const a = P.get(b.id);
    if (!a) out.push({ a: null, b });
    else if (chiave(a) !== chiave(b)) out.push({ a, b });
    else if (mossi.has(b.id)) out.push({ a, b, spostato: true });
  }
  for (const a of prima.blocchi) if (!D.has(a.id)) out.push({ a, b: null });
  const pers = [];
  for (const p of dopo.personaggi) { const q = prima.personaggi.find((x) => x.id === p.id); if (!q) pers.push({ q: null, p }); else if (JSON.stringify(q) !== JSON.stringify(p)) pers.push({ q, p }); }
  for (const q of prima.personaggi) if (!dopo.personaggi.find((x) => x.id === q.id)) pers.push({ q, p: null });
  return { blocchi: out, pers };
}
// blocchi spostati: quelli fuori dalla più lunga sottosequenza che mantiene l'ordine di prima
function spostati(prima, dopo) {
  const pos = new Map(prima.blocchi.map((b, i) => [b.id, i]));
  const seq = dopo.blocchi.filter((b) => pos.has(b.id)).map((b) => ({ id: b.id, p: pos.get(b.id) }));
  const code = [], prec = new Array(seq.length), idx = [];
  seq.forEach((x, i) => {
    let lo = 0, hi = code.length; while (lo < hi) { const m = (lo + hi) >> 1; if (code[m] < x.p) lo = m + 1; else hi = m; }
    code[lo] = x.p; idx[lo] = i; prec[i] = lo ? idx[lo - 1] : -1;
  });
  const fermi = new Set(); for (let k = idx[code.length - 1]; k !== undefined && k >= 0; k = prec[k]) fermi.add(seq[k].id);
  return new Set(seq.filter((x) => !fermi.has(x.id)).map((x) => x.id));
}

export function htmlBlocco(doc, b, testoHtml) {
  if (!b) return '<i>—</i>';
  const s = b.tipo === 'battuta' ? (personaggio(doc, b.pers)?.sigla || b.pers) : b.tipo === 'didascalia' ? 'Indicazione di scena' : b.tipo === 'descrizione' ? 'Descrizione' : b.tipo.toUpperCase();
  return `<b>${esc(s)}${b.tagliato ? ' · tagliata' : ''}</b>${testoHtml ?? esc(b.testo || b.titolo || '')}`;
}

export function htmlDiff(prima, dopo, limite = 40) {
  const d = differenze(prima, dopo);
  if (!d.blocchi.length && !d.pers.length) return '<p class="nota-dim">Nessuna differenza nel testo (cambiano solo note o registro).</p>';
  const righe = d.blocchi.slice(0, limite).map(({ a, b, spostato: sp }) => {
    if (a && b && (a.testo ?? a.titolo) !== (b.testo ?? b.titolo)) {
      const x = diffParole(a.testo ?? a.titolo, b.testo ?? b.titolo);
      return `<div class="coppia"><div class="lato prima">${htmlBlocco(prima, a, x.prima)}</div><div class="lato dopo">${htmlBlocco(dopo, b, x.dopo)}</div></div>`;
    }
    return `<div class="coppia"><div class="lato prima ${a ? '' : 'vuoto'}">${a ? htmlBlocco(prima, a) : 'non c\'era'}</div><div class="lato dopo ${b ? '' : 'vuoto'}">${b ? htmlBlocco(dopo, b) + (sp ? ' <small>(spostata)</small>' : '') : 'tolta'}</div></div>`;
  });
  if (d.blocchi.length > limite) righe.push(`<p class="nota-dim">…e altre ${d.blocchi.length - limite} differenze.</p>`);
  for (const { q, p } of d.pers) righe.push(`<div class="coppia"><div class="lato prima ${q ? '' : 'vuoto'}">${q ? `<b>Personaggio</b>${esc(q.sigla)} · ${esc(q.nome)} · ${esc(q.interprete || '—')}` : 'non c\'era'}</div><div class="lato dopo ${p ? '' : 'vuoto'}">${p ? `<b>Personaggio</b>${esc(p.sigla)} · ${esc(p.nome)} · ${esc(p.interprete || '—')}` : 'tolto'}</div></div>`);
  return `<div class="diff">${righe.join('')}</div>`;
}

async function mostraAnteprima(ops, titolo, si) {
  let dopo;
  try { dopo = applica(A.doc, ops, { utente: A.io?.nome, ruolo: 'admin' }).doc; }
  catch (e) { toast(e.message, true); return false; }
  return finestra({
    titolo, larga: true,
    html: `<div class="riga nota-dim" style="margin-bottom:8px"><span>Prima</span><span class="spazio"></span><span>Dopo</span></div>${htmlDiff(A.doc, dopo)}`,
    pulsanti: [{ testo: 'Lascia com\'era', valore: false }, { testo: si, valore: true, classe: 'verde' }],
  });
}

// ---------------------------------------------------------------- testata, barra prova, schede
function statoRete(s) {
  const el = $('#rete'); const n = A.store?.coda?.().length || 0;
  el.className = 'stato-rete ' + (A.store?.tipo === 'locale' ? 'loc' : n ? 'coda' : s === 'ok' ? 'ok' : s === 'ko' ? 'ko' : '');
  el.textContent = n ? '⏳' + n : '';
  el.title = A.store?.tipo === 'locale' ? 'Modalità locale (solo questo dispositivo)' : n ? `${n} modifiche in attesa di invio (tocca per inviare ora)` : s === 'ko' ? 'Server non raggiungibile' : 'Collegato al server';
}

function disegnaTestata() {
  $('#versione').textContent = VERSIONE;
  $('#sottotitolo').textContent = (A.doc?.produzione?.titolo || A.doc?.titolo || 'Copione di regia') + ' · GPverse';
  $('#io').textContent = A.io ? `${A.io.nome} · ${RUOLI[A.ruolo]?.nome || A.ruolo}` : 'Accedi';
  const pr = A.doc?.prove?.find((p) => p.id === A.doc.provaCorrente);
  const bar = $('#provaBar');
  const attesa = (A.doc?.proposte || []).filter((p) => p.stato === 'attesa').length;
  const num = $('#numAppunti'); num.hidden = !attesa; num.textContent = attesa;
  if (!A.doc) { bar.hidden = true; return; }
  bar.hidden = false;
  if (pr) {
    const n = A.doc.registro.filter((r) => r.prova === pr.id).length;
    bar.className = 'prova-bar';
    bar.innerHTML = `<span class="pallino"></span><b>${esc(pr.titolo)}</b> <span class="nota-dim">${esc(dataIt(pr.data))} · ${n} modifiche</span>${A.regia ? '<button class="btn piccolo cassetta" data-azione="chiudiProva">Chiudi prova</button>' : ''}`;
  } else {
    bar.className = 'prova-bar off';
    bar.innerHTML = `<span>Nessuna prova in corso</span>${A.regia ? '<button class="btn piccolo blu cassetta" data-azione="nuovaProva">▶ Inizia prova</button>' : ''}`;
  }
  const puoAppunti = A.ruolo !== 'lettore' && A.doc;
  $('#fab').hidden = !(puoAppunti && A.vista === 'copione');
  $('#fabMic').hidden = !(puoAppunti && A.vista === 'copione' && dettaturaDisponibile());
}

export async function nuovaProva() {
  const oggi = new Date().toISOString().slice(0, 10);
  const n = (A.doc.prove?.length || 0) + 1;
  const v = await finestra({
    titolo: 'Inizia una prova',
    html: `<label class="campo">Titolo</label><input type="text" id="pt" value="Prova ${n}"><label class="campo">Data</label><input type="date" id="pd" value="${oggi}">
      <label class="campo">Note (facoltative)</label><input type="text" id="pn" placeholder="es. solo Atto II, senza costumi"><p class="nota-dim">Da adesso ogni modifica e ogni appunto finiscono nel registro di questa prova.</p>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: '▶ Inizia', classe: 'oro', valore: (d) => ({ titolo: d.querySelector('#pt').value, data: d.querySelector('#pd').value, note: d.querySelector('#pn').value }) }],
  });
  if (v) await esegui([{ op: 'prova.nuova', ...v }]);
}

export function vai(vista) {
  A.vista = vista;
  $$('#schede button').forEach((b) => b.classList.toggle('on', b.dataset.vista === vista));
  disegna(); window.scrollTo(0, 0);
}

export function disegna() {
  disegnaTestata();
  const v = $('#vista');
  if (!A.doc) return;
  if (A.vista === 'copione') disegnaCopione(v);
  else if (A.vista === 'appunti') disegnaAppunti(v);
  else if (A.vista === 'ruoli') disegnaRuoli(v);
  else if (A.vista === 'diario') viste.diario(v);
  else viste.altro(v);
}

// ---------------------------------------------------------------- COPIONE
function disegnaCopione(v) {
  const doc = A.doc, f = A.filtri, miei = A.miei;
  const sig = new Map(doc.personaggi.map((p) => [p.id, p.sigla]));
  const notePer = new Map(); for (const n of doc.note) (notePer.get(n.blocco) || notePer.set(n.blocco, []).get(n.blocco)).push(n);
  for (const p of doc.proposte) if (p.stato === 'attesa' && p.blocco) (notePer.get(p.blocco) || notePer.set(p.blocco, []).get(p.blocco)).push({ id: p.id, tipo: 'appunto', testo: (p.ops.length ? '✎ Proposta: ' : '✎ ') + (p.testo || p.ops.length + ' modifiche'), chi: p.da || p.chi, proposta: true });
  const q = f.cerca.trim().toLowerCase();
  // filtro "solo le battute di X (con l'attacco)"
  let visibili = null;
  if (f.solo) {
    visibili = new Set();
    doc.blocchi.forEach((b, i) => {
      if (b.tipo === 'atto' || b.tipo === 'quadro') visibili.add(b.id);
      if (b.tipo === 'battuta' && b.pers === f.solo) { visibili.add(b.id); for (let k = i - 1; k >= 0; k--) { const c = doc.blocchi[k]; if (c.tipo === 'battuta' && !c.tagliato) { visibili.add(c.id); break; } if (c.tipo === 'quadro') break; } }
    });
  }
  const html = [];
  const quadri = [];
  for (const b of doc.blocchi) {
    if (b.tagliato && !f.tagli) continue;
    if (visibili && !visibili.has(b.id)) continue;
    if (q && b.tipo !== 'atto' && b.tipo !== 'quadro' && !(b.testo || '').toLowerCase().includes(q) && !(sig.get(b.pers) || '').toLowerCase().includes(q)) continue;
    const cl = [b.tagliato ? 'tagliato' : '', b.originale !== undefined || b.persOriginale ? 'modificata' : '', b.nuovo ? 'nuovo' : '', b.id === A.sel ? 'sel' : ''].join(' ');
    if (b.tipo === 'atto') html.push(`<div class="atto indice-salto ${cl}" id="b-${b.id}" data-id="${b.id}">${esc(b.titolo)}</div>`);
    else if (b.tipo === 'quadro') {
      quadri.push(b);
      const chi = inScena(doc, b.id).map((x) => sig.get(x)).join(', ');
      html.push(`<div class="quadro indice-salto ${cl}" id="b-${b.id}" data-id="${b.id}">${esc(b.titolo)}</div><div class="inscena" data-presenti="${b.id}">${chi ? 'In scena: ' + esc(chi) : 'In scena: —'}</div>`);
    } else if (b.tipo === 'descrizione') html.push(`<div class="descr ${cl}" id="b-${b.id}" data-id="${b.id}">${ricco(b.testo, q)}</div>`);
    else if (b.tipo === 'didascalia') html.push(`<div class="did ${cl}" id="b-${b.id}" data-id="${b.id}">${ricco(b.testo, q)}</div>`);
    else {
      const mia = miei.has(b.pers) ? ' mia' : '';
      html.push(`<div class="bat${mia} ${cl}" id="b-${b.id}" data-id="${b.id}"><div class="sig${b.segue ? ' segue' : ''}">${esc(sig.get(b.pers) || b.pers)}</div><div class="txt">${ricco(b.testo, q)}</div>`);
      if (f.note) pushNote(html, notePer.get(b.id));
      html.push('</div>');
      continue;
    }
    if (f.note && b.tipo !== 'battuta' && notePer.get(b.id)) { html.push('<div class="bat"><div></div>'); pushNote(html, notePer.get(b.id)); html.push('</div>'); }
  }
  const opzPers = doc.personaggi.map((p) => `<option value="${p.id}" ${f.solo === p.id ? 'selected' : ''}>${esc(p.sigla)}</option>`).join('');
  const opzVai = doc.blocchi.filter((b) => b.tipo === 'atto' || b.tipo === 'quadro').map((b) => `<option value="${b.id}">${b.tipo === 'quadro' ? '  ' : ''}${esc(b.titolo)}${b.tipo === 'quadro' ? ' (' + esc(dove(doc, b.id).split(' · ')[0]) + ')' : ''}</option>`).join('');
  v.innerHTML = `
    <div class="strumenti">
      <input type="search" id="cerca" placeholder="Cerca nel copione…" value="${esc(f.cerca)}">
      <select id="vaiA"><option value="">Vai a…</option>${opzVai}</select>
      <select id="solo"><option value="">Tutti i ruoli</option>${opzPers}</select>
      <span class="toggle ${f.tagli ? 'on' : ''}" data-filtro="tagli">✂ tagli</span>
      <span class="toggle ${f.note ? 'on' : ''}" data-filtro="note">📝 note</span>
    </div>
    ${doc.blocchi.length ? `<div class="copione" id="copione">${html.join('') || '<p class="vuoto">Nessun risultato</p>'}</div>` : vuotoCopione()}
    <footer class="firma">${esc(FIRMA.testo)} · ${VERSIONE}</footer>`;
  const c = $('#cerca'); c.oninput = () => { A.filtri.cerca = c.value; clearTimeout(c._t); c._t = setTimeout(() => { const pos = c.selectionStart; disegnaCopione(v); const n = $('#cerca'); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
  $('#vaiA').onchange = (e) => { const el = $('#b-' + e.target.value); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); e.target.value = ''; };
  $('#solo').onchange = (e) => { A.filtri.solo = e.target.value; LS.set('f.solo', A.filtri.solo); disegnaCopione(v); };
  $$('[data-filtro]', v).forEach((t) => (t.onclick = () => { const k = t.dataset.filtro; A.filtri[k] = !A.filtri[k]; LS.set('f.' + k, A.filtri[k]); disegnaCopione(v); }));
  const cop = $('#copione');
  if (cop) cop.onclick = (e) => {
    const nota = e.target.closest('[data-nota]'); if (nota) return azioniNota(nota.dataset.nota, nota.dataset.proposta === '1');
    const pres = e.target.closest('[data-presenti]'); if (pres) return modificaPresenti(pres.dataset.presenti);
    const el = e.target.closest('[data-id]'); if (el) azioniBlocco(el.dataset.id);
  };
  if (A.sel) { const el = $('#b-' + A.sel); if (el && !disegnaCopione._fatto) { /* niente scroll automatico */ } }
}
function pushNote(html, note) {
  if (!note?.length) return;
  html.push('<div class="note">');
  for (const n of note) html.push(`<div class="nota ${n.tipo}${n.risolta ? ' risolta' : ''}" data-nota="${n.id}" data-proposta="${n.proposta ? 1 : 0}">${TIPI_NOTA[n.tipo]?.icona || ''} ${esc(n.testo)} <small>— ${esc(n.chi)}</small></div>`);
  html.push('</div>');
}
function vuotoCopione() {
  return `<div class="scheda vuoto"><h2>Il copione è vuoto</h2><p>${A.ruolo === 'admin' ? 'Importa il copione (file .json di AiutoRegistApp, oppure testo in formato .gpc) da <b>Altro → Importa</b>.' : 'L\'admin non ha ancora caricato il copione.'}</p>
    ${A.ruolo === 'admin' ? '<button class="btn oro" data-azione="importa">Importa un copione</button>' : ''}</div>`;
}

// blocco "di riferimento" per l'appunto rapido: il selezionato, o il primo visibile in alto
function bloccoVisibile() {
  if (A.sel && blocco(A.doc, A.sel)) { const el = $('#b-' + A.sel); if (el) { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) return A.sel; } }
  for (const el of $$('#copione [data-id]')) { const r = el.getBoundingClientRect(); if (r.top >= 105) return el.dataset.id; }
  return A.doc.blocchi[0]?.id || null;
}

function seleziona(id) {
  $$('#copione .sel').forEach((e) => e.classList.remove('sel'));
  A.sel = id; $('#b-' + id)?.classList.add('sel');
}

async function azioniBlocco(id) {
  const doc = A.doc, b = blocco(doc, id); if (!b) return;
  seleziona(id);
  const i = indice(doc, id), succ = doc.blocchi[i + 1];
  const R = A.regia, prop = !R && A.ruolo !== 'lettore';
  const az = [];
  const add = (k, t, ok = true) => ok && az.push(`<button class="btn" data-k="${k}">${t}</button>`);
  add('appunto', '✎ Appunto');
  if ('testo' in b) add('modifica', R ? '✏️ Modifica testo' : '✏️ Proponi modifica', R || prop);
  add('titolo', '✏️ Rinomina', (b.tipo === 'atto' || b.tipo === 'quadro') && (R || prop));
  add('personaggio', '🎭 Cambia personaggio', b.tipo === 'battuta' && (R || prop));
  add('dividi', '✂️ Dividi battuta', b.tipo === 'battuta' && (R || prop));
  add('unisci', '🔗 Unisci con la successiva', b.tipo === 'battuta' && succ?.tipo === 'battuta' && (R || prop));
  add('su', '⬆️ Sposta su', i > 0 && (R || prop));
  add('giu', '⬇️ Sposta giù', !!succ && (R || prop));
  add('taglia', b.tagliato ? '♻️ Ripristina (togli taglio)' : '✂ Taglia', R || prop);
  for (const [t, d] of Object.entries(TIPI_NOTA)) add('nota:' + t, `${d.icona} Nota ${d.nome.toLowerCase()}`, puo(A.ruolo, { op: 'nota.aggiungi', tipo: t }, doc, A.io?.nome));
  add('inserisci', '➕ Inserisci dopo…', R || prop);
  add('storia', '🕘 Storia di questo blocco');
  add('elimina', '🗑 Elimina definitivamente', A.ruolo === 'admin');
  const k = await finestra({
    titolo: b.tipo === 'battuta' ? personaggio(doc, b.pers)?.sigla || 'Battuta' : b.tipo === 'didascalia' ? 'Indicazione di scena' : b.tipo === 'descrizione' ? 'Descrizione' : b.titolo,
    foglio: true, pulsanti: [],
    html: `<div class="anteprima-blocco">${ricco(b.testo || b.titolo || '')}</div><p class="nota-dim" style="margin:-4px 0 10px">${esc(dove(doc, id))}${b.originale !== undefined ? ' · modificata (originale: «' + esc(b.originale.slice(0, 80)) + '»)' : ''}</p><div class="azioni">${az.join('')}</div>`,
    onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))),
  });
  if (!k) return;
  await eseguiAzione(k, b);
}

async function eseguiAzione(k, b, opz = {}) {
  const doc = A.doc, i = indice(doc, b.id);
  if (k === 'appunto') return appunto(b.id);
  if (k === 'modifica') {
    const t = await chiediTesto(b.tipo === 'battuta' ? 'Modifica battuta' : 'Modifica testo', b.testo, { multi: true, etichetta: 'A capo = nuova riga (versi). Le azioni dentro la battuta vanno tra parentesi.' });
    if (t != null && t !== b.testo) return fai([{ op: 'battuta.modifica', id: b.id, testo: t }], opz);
  }
  if (k === 'titolo') { const t = await chiediTesto('Rinomina', b.titolo); if (t) return fai([{ op: 'quadro.modifica', id: b.id, titolo: t }], opz); }
  if (k === 'personaggio') { const p = await scegliPersonaggio('Chi dice questa battuta?', b.pers); if (p && p !== b.pers) return fai([{ op: 'battuta.personaggio', id: b.id, pers: p }], opz); }
  if (k === 'dividi') {
    const v = await finestra({
      titolo: 'Dividi la battuta',
      html: `<p class="nota-dim">Metti il cursore dove vuoi dividere, poi scegli a chi va la seconda parte.</p><textarea id="dv" rows="7">${esc(b.testo)}</textarea>
        <label class="campo">Seconda parte a</label><select id="dp">${doc.personaggi.map((p) => `<option value="${p.id}" ${p.id === b.pers ? 'selected' : ''}>${esc(p.sigla)}</option>`).join('')}</select>`,
      pulsanti: [{ testo: 'Annulla', valore: null }, { testo: '✂ Dividi qui', classe: 'oro', valore: (d) => ({ pos: d.querySelector('#dv').selectionStart, pers2: d.querySelector('#dp').value }) }],
    });
    if (v) return fai([{ op: 'battuta.dividi', id: b.id, ...v }], opz);
  }
  if (k === 'unisci') return fai([{ op: 'battuta.unisci', id: b.id }], opz);
  if (k === 'su') return fai([{ op: 'blocco.sposta', id: b.id, dopo: doc.blocchi[i - 2]?.id || null }], { ...opz, anteprima: false });
  if (k === 'giu') return fai([{ op: 'blocco.sposta', id: b.id, dopo: doc.blocchi[i + 1].id }], { ...opz, anteprima: false });
  if (k === 'taglia') {
    let motivo = '';
    if (!b.tagliato) { motivo = await chiediTesto('Perché si taglia? (facoltativo)', '', { segnaposto: 'es. deciso dal regista in prova' }); if (motivo === null) return; }
    return fai([{ op: 'blocco.taglia', id: b.id, tagliato: !b.tagliato, motivo }], opz);
  }
  if (k.startsWith('nota:')) {
    const tipo = k.slice(5);
    const t = await testoConDettatura(`${TIPI_NOTA[tipo].icona} Nota ${TIPI_NOTA[tipo].nome.toLowerCase()}`, '', tipo === 'movimento' ? 'es. entra da quinta SX, va al tavolo, si siede' : '');
    if (t) return esegui([{ op: 'nota.aggiungi', blocco: b.id, tipo, testo: t }]);
  }
  if (k === 'inserisci') {
    const tipo = await finestra({ titolo: 'Inserisci dopo', pulsanti: [], html: `<div class="azioni">${[['battuta', '💬 Battuta'], ['didascalia', '🎬 Indicazione di scena'], ['descrizione', '📍 Descrizione'], ['quadro', '## Quadro'], ['atto', '# Atto']].map(([v, t]) => `<button class="btn" data-k="${v}">${t}</button>`).join('')}</div>`, onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))) });
    if (!tipo) return;
    if (tipo === 'battuta') {
      const p = await scegliPersonaggio('Chi parla?'); if (!p) return;
      const t = await chiediTesto('Testo della battuta', '', { multi: true }); if (t) return fai([{ op: 'blocco.nuovo', tipo, pers: p, testo: t, dopo: b.id }], opz);
    } else if (tipo === 'quadro' || tipo === 'atto') {
      const t = await chiediTesto('Titolo', tipo === 'atto' ? 'ATTO ' : 'QUADRO '); if (t) return fai([{ op: 'blocco.nuovo', tipo, titolo: t, dopo: b.id }], opz);
    } else { const t = await chiediTesto(tipo === 'didascalia' ? 'Indicazione di scena' : 'Descrizione', '', { multi: true }); if (t) return fai([{ op: 'blocco.nuovo', tipo, testo: t, dopo: b.id }], opz); }
  }
  if (k === 'storia') return viste.storiaBlocco(b.id);
  if (k === 'elimina') {
    if (await conferma('Elimina definitivamente', '<p>Il blocco sparisce dal copione (resta comunque nello storico). Di solito è meglio <b>tagliare</b>, così si può ripristinare.</p>', 'Elimina', 'rosso')) return fai([{ op: 'blocco.elimina', id: b.id }], opz);
  }
}

export async function scegliPersonaggio(titolo, attuale) {
  return finestra({
    titolo, pulsanti: [],
    html: `<div class="azioni">${A.doc.personaggi.map((p) => `<button class="btn ${p.id === attuale ? 'blu' : ''}" data-p="${p.id}"><b>${esc(p.sigla)}</b><br><small class="nota-dim">${esc(p.interprete || '')}</small></button>`).join('')}</div>`,
    onApri: (d) => d.querySelectorAll('[data-p]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.p))),
  });
}

async function modificaPresenti(qid) {
  const q = blocco(A.doc, qid); const parla = new Set(inScena({ ...A.doc, blocchi: A.doc.blocchi.map((b) => (b.id === qid ? { ...b, presenti: [] } : b)) }, qid));
  if (!A.regia) return toast('In scena: ' + inScena(A.doc, qid).map((x) => personaggio(A.doc, x)?.sigla).join(', '));
  const v = await finestra({
    titolo: `Chi c'è in scena · ${esc(q.titolo)}`,
    html: `<p class="nota-dim">Chi parla è già incluso. Segna anche chi è in scena senza battute.</p><div class="azioni">${A.doc.personaggi.map((p) => `<label class="toggle ${parla.has(p.id) || q.presenti.includes(p.id) ? 'on' : ''}"><input type="checkbox" value="${p.id}" ${q.presenti.includes(p.id) || parla.has(p.id) ? 'checked' : ''} ${parla.has(p.id) ? 'disabled' : ''}> ${esc(p.sigla)}</label>`).join('')}</div>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => [...d.querySelectorAll('input:checked:not(:disabled)')].map((x) => x.value) }],
  });
  if (v) await fai([{ op: 'quadro.modifica', id: qid, presenti: v }], { anteprima: false });
}

async function azioniNota(id, proposta) {
  if (proposta) { vai('appunti'); return; }
  const n = A.doc.note.find((x) => x.id === id); if (!n) return;
  const mia = n.chi === A.io?.nome;
  const k = await finestra({
    titolo: `${TIPI_NOTA[n.tipo].icona} Nota ${TIPI_NOTA[n.tipo].nome.toLowerCase()}`, foglio: true, pulsanti: [],
    html: `<p>${esc(n.testo)}</p><p class="nota-dim">${esc(n.chi)} · ${quando(n.ts)}</p><div class="azioni">
      ${A.regia || mia ? '<button class="btn" data-k="mod">✏️ Modifica</button>' : ''}
      ${A.regia || mia ? `<button class="btn" data-k="ris">${n.risolta ? '↩ Riapri' : '✔ Fatta / risolta'}</button>` : ''}
      ${A.regia || mia ? '<button class="btn rosso" data-k="del">🗑 Elimina</button>' : ''}</div>`,
    onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))),
  });
  if (k === 'mod') { const t = await chiediTesto('Modifica nota', n.testo, { multi: true }); if (t) esegui([{ op: 'nota.modifica', id, testo: t }]); }
  if (k === 'ris') esegui([{ op: 'nota.modifica', id, risolta: !n.risolta }]);
  if (k === 'del' && await conferma('Elimina nota', `<p>${esc(n.testo)}</p>`, 'Elimina', 'rosso')) esegui([{ op: 'nota.elimina', id }]);
}

// ---------------------------------------------------------------- APPUNTI (al volo, con dettatura)
export async function testoConDettatura(titolo, valore = '', segnaposto = '', extraHtml = '', leggiExtra = null) {
  let rec = null;
  const v = await finestra({
    titolo,
    html: `<textarea id="ap" rows="5" placeholder="${esc(segnaposto || 'Scrivi o detta…')}">${esc(valore)}</textarea>
      ${dettaturaDisponibile() ? '<button class="btn blu" id="mic" type="button" style="margin-top:6px">🎙 Detta</button>' : '<p class="nota-dim">Dettatura non disponibile in questo browser: usa il microfono della tastiera.</p>'}${extraHtml}`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => { rec?.stop(); const t = d.querySelector('#ap').value.trim(); return leggiExtra ? { testo: t, ...leggiExtra(d) } : t; } }],
    onApri: (d) => {
      const ta = d.querySelector('#ap'); ta.focus();
      const mic = d.querySelector('#mic'); if (!mic) return;
      const base = () => ta.value ? ta.value.replace(/\s*$/, ' ') : '';
      mic.onclick = () => {
        if (rec) { rec.stop(); return; }
        const pre = base();
        rec = detta((t) => (ta.value = pre + t), () => { rec = null; mic.classList.remove('ascolto'); mic.textContent = '🎙 Detta'; });
        if (rec) { mic.classList.add('ascolto'); mic.textContent = '■ Stop'; }
      };
      if (d.dataset.subito) mic.click();
      d._mic = mic;
    },
  });
  rec?.stop();
  return v;
}

export async function appunto(bloccoId, { subitoMic = false } = {}) {
  bloccoId ||= bloccoVisibile();
  const b = blocco(A.doc, bloccoId);
  const chi = LS.get('dettoDa', 'Regista');
  const opz = ['Regista', 'Io', 'Aiuto regia', 'Luci', 'Audio', 'Attore'];
  if (!opz.includes(chi)) opz.unshift(chi);
  const extra = `<label class="campo">Detto da</label><div class="riga"><select id="dd" class="cresci">${opz.map((o) => `<option ${o === chi ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="__altro">Altro…</option></select></div>
    <p class="nota-dim" style="margin-top:8px">📌 Si aggancia a: <b>${b ? esc(b.tipo === 'battuta' ? personaggio(A.doc, b.pers)?.sigla + ' — ' : '') + esc((b.testo || b.titolo || '').slice(0, 70)) : 'inizio copione'}</b><br>Tocca una battuta prima di premere ✎ per agganciarlo lì.</p>`;
  const p = testoConDettatura('✎ Appunto al volo', '', 'Cosa ha detto? es. "Leonardo entra più lento, taglia da qui a fine scena"', extra, (d) => ({ da: d.querySelector('#dd').value }));
  if (subitoMic) setTimeout(() => $('dialog #mic')?.click(), 150);
  const v = await p;
  if (!v || !v.testo) return;
  let da = v.da; if (da === '__altro') { da = await chiediTesto('Detto da', ''); if (!da) da = 'Regista'; }
  LS.set('dettoDa', da);
  const r = await esegui([{ op: 'proposta.nuova', blocco: bloccoId, testo: v.testo, da: da === 'Io' ? '' : da }]);
  if (r) toast('Appunto salvato ✓');
}

function disegnaAppunti(v) {
  const doc = A.doc;
  const attesa = doc.proposte.filter((p) => p.stato === 'attesa').reverse();
  const gestite = doc.proposte.filter((p) => p.stato !== 'attesa').reverse().slice(0, 60);
  const riga = (p) => {
    const b = p.blocco && blocco(doc, p.blocco);
    const stato = { attesa: '<span class="tag oro">da decidere</span>', accettata: '<span class="tag verde">confermata</span>', fatta: '<span class="tag verde">fatto</span>', rifiutata: '<span class="tag rosso">lasciato com\'era</span>', ritirata: '<span class="tag">ritirata</span>' }[p.stato];
    return `<div class="voce ${p.stato}" data-pr="${p.id}">
      <div class="testa-voce"><b>${esc(p.da || p.chi)}</b>${p.da ? `<span class="nota-dim">appuntato da ${esc(p.chi)}</span>` : ''} ${stato}<span class="quando">${quando(p.ts)}</span></div>
      ${p.testo ? `<div style="margin:4px 0">${esc(p.testo)}</div>` : ''}
      ${p.ops.length ? `<div class="nota-dim">✎ contiene ${p.ops.length} modific${p.ops.length > 1 ? 'he' : 'a'} al copione</div>` : ''}
      ${b ? `<div class="anteprima-blocco" data-vai="${b.id}" style="cursor:pointer;margin:6px 0 4px">${b.tipo === 'battuta' ? '<b>' + esc(personaggio(doc, b.pers)?.sigla || '') + '</b> ' : ''}${ricco((b.testo || b.titolo || '').slice(0, 160))} <small>· ${esc(dove(doc, b.id))}</small></div>` : ''}
      ${p.stato === 'attesa' ? `<div class="riga" style="margin-top:6px">
        ${A.regia && p.ops.length ? '<button class="btn piccolo verde" data-k="vedi">Vedi e conferma</button>' : ''}
        ${A.regia && !p.ops.length && b ? '<button class="btn piccolo oro" data-k="applica">Applica al copione</button>' : ''}
        ${A.regia && !p.ops.length ? '<button class="btn piccolo" data-k="fatto">✔ Fatto</button>' : ''}
        ${A.regia ? '<button class="btn piccolo" data-k="rifiuta">Lascia com\'era</button>' : ''}
        ${!A.regia && p.chi === A.io?.nome ? '<button class="btn piccolo" data-k="ritira">Ritira</button>' : ''}
      </div>` : p.esitoDa ? `<div class="nota-dim">${esc(p.esitoDa)} · ${quando(p.esitoTs)}</div>` : ''}
    </div>`;
  };
  v.innerHTML = `
    <div class="scheda"><div class="riga"><h2 class="cresci" style="margin:0">✎ Appunti e proposte</h2>${A.ruolo !== 'lettore' ? '<button class="btn oro" data-k="nuovo">✎ Nuovo appunto</button>' : ''}</div>
      <p class="nota-dim">Gli appunti presi al volo durante la prova. Quelli con modifiche mostrano l'anteprima: confermi o lasci com'era. Quelli scritti li applichi al copione quando vuoi.</p></div>
    <div class="lista">${attesa.map(riga).join('') || '<div class="vuoto">Nessun appunto da decidere 🎭</div>'}</div>
    ${gestite.length ? `<h3 class="giorno">Già gestiti</h3><div class="lista">${gestite.map(riga).join('')}</div>` : ''}`;
  v.onclick = async (e) => {
    const vaiEl = e.target.closest('[data-vai]'); if (vaiEl) { A.sel = vaiEl.dataset.vai; vai('copione'); setTimeout(() => $('#b-' + A.sel)?.scrollIntoView({ block: 'center' }), 60); return; }
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'nuovo') return appunto(null);
    const p = doc.proposte.find((x) => x.id === e.target.closest('[data-pr]').dataset.pr);
    if (k === 'vedi') {
      const ok = await mostraAnteprima(p.ops, `Proposta di ${esc(p.da || p.chi)}${p.testo ? ': «' + esc(p.testo) + '»' : ''}`, 'Conferma');
      if (ok) await esegui([{ op: 'proposta.accetta', id: p.id }]); else if (ok === false) await esegui([{ op: 'proposta.rifiuta', id: p.id }]);
    }
    if (k === 'applica') {
      const b = blocco(doc, p.blocco);
      const az = await finestra({ titolo: 'Applica l\'appunto', pulsanti: [], html: `<p>«${esc(p.testo)}»</p><div class="anteprima-blocco">${ricco(b.testo || b.titolo || '')}</div><div class="azioni">
        ${'testo' in b ? '<button class="btn" data-k="modifica">✏️ Modifica testo</button>' : ''}${b.tipo === 'battuta' ? '<button class="btn" data-k="personaggio">🎭 Cambia personaggio</button><button class="btn" data-k="dividi">✂️ Dividi</button>' : ''}
        <button class="btn" data-k="taglia">✂ Taglia</button><button class="btn" data-k="nota:movimento">👣 Diventa nota movimento</button><button class="btn" data-k="nota:regia">🎬 Diventa nota regia</button></div>`,
        onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))) });
      if (!az) return;
      if (az.startsWith('nota:')) return esegui([{ op: 'nota.aggiungi', blocco: b.id, tipo: az.slice(5), testo: p.testo }, { op: 'proposta.accetta', id: p.id, ops: [] }]);
      return eseguiAzione(az, b, { propostaId: p.id });
    }
    if (k === 'fatto') esegui([{ op: 'proposta.accetta', id: p.id, ops: [] }]);
    if (k === 'rifiuta') esegui([{ op: 'proposta.rifiuta', id: p.id }]);
    if (k === 'ritira') esegui([{ op: 'proposta.ritira', id: p.id }]);
  };
}

// ---------------------------------------------------------------- RUOLI
function disegnaRuoli(v) {
  const doc = A.doc, st = statistiche(doc), miei = A.miei;
  v.innerHTML = `
    <div class="scheda"><div class="riga"><h2 class="cresci" style="margin:0">🎭 Ruoli e interpreti</h2>${A.regia ? '<button class="btn" data-k="nuovo">＋ Nuovo</button><button class="btn" data-k="accorpa">🔗 Accorpa</button>' : ''}</div>
      <p class="nota-dim">Rinomina, accorpa o dividi un ruolo: le battute si aggiornano da sole in tutto il copione. ★ = i tuoi personaggi (evidenziati nel copione).</p></div>
    <div class="lista">${doc.personaggi.map((p) => `<div class="voce pers-riga" data-p="${p.id}">
      <div><span class="sigla">${miei.has(p.id) ? '★ ' : ''}${esc(p.sigla)}</span> <span class="nota-dim">${esc(p.nome !== p.sigla ? p.nome : '')}</span><br>
      <span>${p.interprete ? '👤 ' + esc(p.interprete) : '<span class="nota-dim">nessun interprete</span>'}</span> <span class="tag">${st[p.id]?.battute || 0} battute · ${st[p.id]?.parole || 0} parole</span></div>
      <button class="btn piccolo" data-k="apri">⋯</button></div>`).join('')}</div>`;
  v.onclick = async (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k; const el = e.target.closest('[data-p]');
    if (k === 'nuovo') {
      const r = await finestraPersonaggio({}); if (r) fai([{ op: 'pers.nuovo', ...r }], { anteprima: false });
    } else if (k === 'accorpa') accorpa();
    else if (el) azioniPersonaggio(el.dataset.p);
  };
}
function finestraPersonaggio(p) {
  return finestra({
    titolo: p.id ? 'Modifica ' + esc(p.sigla) : 'Nuovo personaggio',
    html: `<label class="campo">Sigla (come appare nel copione)</label><input type="text" id="ps" value="${esc(p.sigla || '')}" placeholder="es. SPOSO">
      <label class="campo">Nome esteso (elenco personaggi)</label><input type="text" id="pn" value="${esc(p.nome || '')}" placeholder="es. LO SPOSO">
      <label class="campo">Interprete</label><input type="text" id="pi" value="${esc(p.interprete || '')}">
      <label class="toggle ${p.coro ? 'on' : ''}" style="margin-top:10px"><input type="checkbox" id="pc" ${p.coro ? 'checked' : ''}> coro / gruppo</label>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => ({ sigla: d.querySelector('#ps').value.trim(), nome: d.querySelector('#pn').value.trim(), interprete: d.querySelector('#pi').value.trim(), coro: d.querySelector('#pc').checked }) }],
  });
}
async function azioniPersonaggio(id) {
  const p = personaggio(A.doc, id), miei = A.miei;
  const k = await finestra({
    titolo: esc(p.sigla), foglio: true, pulsanti: [],
    html: `<div class="azioni">${A.regia ? '<button class="btn" data-k="mod">✏️ Modifica / interprete</button><button class="btn" data-k="div">✂️ Dividi in due ruoli</button><button class="btn" data-k="acc">🔗 Accorpa altri qui</button><button class="btn rosso" data-k="del">🗑 Elimina</button>' : ''}
      <button class="btn" data-k="mio">${miei.has(id) ? '☆ Non è più mio' : '★ È un mio personaggio'}</button><button class="btn" data-k="solo">📜 Solo le sue battute</button></div>`,
    onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))),
  });
  if (k === 'mod') { const r = await finestraPersonaggio(p); if (r) fai([{ op: 'pers.modifica', id, ...r }]); }
  if (k === 'acc') accorpa(id);
  if (k === 'del') { if (await conferma('Elimina ' + esc(p.sigla), '<p>Si può eliminare solo un personaggio senza battute.</p>', 'Elimina', 'rosso')) fai([{ op: 'pers.elimina', id }], { anteprima: false }); }
  if (k === 'mio') { const s = new Set(LS.get('mieiPers', [...miei])); s.has(id) ? s.delete(id) : s.add(id); LS.set('mieiPers', [...s]); if (A.io) A.io.pers = [...s]; disegna(); }
  if (k === 'solo') { A.filtri.solo = id; LS.set('f.solo', id); vai('copione'); }
  if (k === 'div') {
    const battute = A.doc.blocchi.filter((b) => b.tipo === 'battuta' && b.pers === id);
    const v = await finestra({
      titolo: 'Dividi ' + esc(p.sigla), larga: true,
      html: `<label class="campo">Sigla del nuovo ruolo</label><input type="text" id="ns" placeholder="es. ${esc(p.sigla)} 2"><label class="campo">Interprete</label><input type="text" id="ni">
        <label class="campo">Battute che passano al nuovo ruolo</label><div style="max-height:45dvh;overflow:auto">${battute.map((b) => `<label style="display:flex;gap:8px;padding:5px 0;border-bottom:1px solid var(--line)"><input type="checkbox" value="${b.id}"><span><small class="nota-dim">${esc(dove(A.doc, b.id))}</small><br>${ricco(b.testo.slice(0, 140))}</span></label>`).join('')}</div>`,
      pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Dividi', classe: 'oro', valore: (d) => ({ sigla: d.querySelector('#ns').value.trim(), interprete: d.querySelector('#ni').value.trim(), battute: [...d.querySelectorAll('input[type=checkbox]:checked')].map((x) => x.value) }) }],
    });
    if (v?.sigla && v.battute.length) fai([{ op: 'pers.dividi', id, nuovo: { sigla: v.sigla, nome: v.sigla, interprete: v.interprete }, battute: v.battute }]);
    else if (v) toast('Serve una sigla e almeno una battuta', true);
  }
}
async function accorpa(dest) {
  const doc = A.doc;
  const v = await finestra({
    titolo: 'Accorpa ruoli',
    html: `<label class="campo">Diventano tutti</label><select id="ad">${doc.personaggi.map((p) => `<option value="${p.id}" ${p.id === dest ? 'selected' : ''}>${esc(p.sigla)}</option>`).join('')}</select>
      <label class="campo">Ruoli da accorpare</label><div class="azioni">${doc.personaggi.map((p) => `<label class="toggle"><input type="checkbox" value="${p.id}"> ${esc(p.sigla)}</label>`).join('')}</div>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Accorpa', classe: 'oro', valore: (d) => ({ in: d.querySelector('#ad').value, da: [...d.querySelectorAll('input:checked')].map((x) => x.value) }) }],
  });
  if (v?.da.length) fai([{ op: 'pers.accorpa', ...v }]);
}

// ---------------------------------------------------------------- novità di versione
function novita(forza = false) {
  const vista = LS.get('versioneVista');
  if (!forza && vista === VERSIONE) return;
  const nuove = forza || !vista ? STORIA : STORIA.slice(0, Math.max(1, STORIA.findIndex((s) => s.versione === vista)));
  LS.set('versioneVista', VERSIONE);
  finestra({
    titolo: forza || !vista ? `AiutoRegistApp ${VERSIONE}` : `Novità: ${VERSIONE}`,
    html: nuove.map((s) => `<h3 style="margin:4px 0">${s.versione} — ${esc(s.titolo)} <small class="nota-dim">${s.data}</small></h3><ul>${s.novita.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`).join('') + `<p class="nota-dim">${esc(FIRMA.testo)}</p>`,
    pulsanti: [{ testo: 'Andiamo in scena 🎭', valore: true, classe: 'oro' }],
  });
}
// scarica di nuovo tutti i file dell'app saltando la cache del browser, poi ricarica
export async function aggiornaOra() {
  toast('Aggiorno l\'app…', false, 8000);
  const file = ['./', 'index.html', 'sw.js', 'manifest.webmanifest', 'css/app.css', 'assets/icon.svg',
    ...['app', 'viste', 'ui', 'model', 'store', 'formato', 'export', 'importa-docx', 'versione', 'firma'].map((f) => `js/${f}.js`)];
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    await Promise.all(file.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
  } catch { /* pazienza, ricarico comunque */ }
  location.replace(location.pathname + '?agg=' + Date.now());
}
// controlla se sul sito è uscita una versione nuova mentre l'app è aperta
async function controllaAggiornamento() {
  try {
    const t = await (await fetch('js/versione.js?t=' + Date.now(), { cache: 'no-store' })).text();
    const v = t.match(/VERSIONE\s*=\s*'([^']+)'/)?.[1];
    if (v && v !== VERSIONE && !controllaAggiornamento._detto) {
      controllaAggiornamento._detto = true;
      if (await conferma('Nuova versione disponibile', `<p>È uscita la <b>${esc(v)}</b> (tu hai la ${VERSIONE}). Aggiorno l'app? Ti mostrerò cosa è cambiato.</p>`, 'Aggiorna ora')) aggiornaOra();
    }
  } catch { /* offline */ }
}

// ---------------------------------------------------------------- avvio
let timerSync = null;
async function sincronizza() {
  if (document.hidden || !A.doc || A.store.tipo !== 'remoto' || $('dialog[open]')) return;
  if (A.store.coda().length) return inviaCoda().catch(() => {});
  try {
    if (await A.store.cambiato()) {
      const prima = A.doc; A.doc = await A.store.carica(); statoRete('ok');
      const nuoviAppunti = A.doc.proposte.filter((p) => p.stato === 'attesa' && !prima.proposte.some((q) => q.id === p.id));
      disegna(); toast(nuoviAppunti.length ? `✎ Nuovo appunto da ${nuoviAppunti[0].da || nuoviAppunti[0].chi}` : 'Copione aggiornato da un altro dispositivo');
      if (nuoviAppunti.length && navigator.vibrate) navigator.vibrate(120);
    } else statoRete('ok');
  } catch (e) { statoRete(e.codice === 0 ? 'ko' : 'ok'); if (e.codice === 401) avvio(); }
}
function pianificaSync() {
  clearInterval(timerSync);
  const veloce = !!A.doc?.provaCorrente;
  timerSync = setInterval(sincronizza, veloce ? 8000 : 25000);
}

export async function avvio() {
  // link "collega un altro dispositivo": ?server=https://...
  if (location.search.includes('agg=')) history.replaceState(null, '', location.pathname);
  const q = new URLSearchParams(location.search).get('server');
  if (q && /^https:\/\/[^\s]+$/.test(q)) { LS.set('server', q.replace(/\/+$/, '')); history.replaceState(null, '', location.pathname); }
  A.store = creaStore();
  statoRete('');
  disegnaTestata();
  if (A.store.tipo === 'remoto' && !A.store.io) { A.doc = null; return viste.accesso($('#vista')); }
  try {
    if (A.store.tipo === 'remoto') { A.doc = A.store.cache(); if (A.doc) disegna(); }
    if (A.store.tipo === 'remoto' && A.store.coda().length) await inviaCoda({ silenzioso: false }).catch(() => {});
    A.doc = await A.store.carica(); statoRete('ok');
    if (A.store.tipo === 'remoto') {
      A.store.aggiornaIo().then(disegnaTestata).catch(() => {});
      A.store.info().then((i) => { A.versioneServer = i.versione; }).catch(() => {});
      if (A.store.scartate().length) setTimeout(mostraScartate, 1500);
    }
  } catch (e) {
    statoRete('ko');
    if (e.codice === 401) return viste.accesso($('#vista'));
    if (!A.doc) { $('#vista').innerHTML = `<div class="scheda vuoto"><h2>Server non raggiungibile</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Riprova</button> <button class="btn" data-azione="locale">Usa la modalità locale</button></div>`; return; }
    toast(A.store.coda?.().length ? `Offline: ${A.store.coda().length} modifiche in attesa, le invio quando torna la rete` : 'Offline: stai vedendo l\'ultima copia salvata (puoi lavorare lo stesso)', true, 4500);
  }
  disegna(); pianificaSync(); statoRete(A.store.coda?.().length ? 'ko' : 'ok');
  setTimeout(promemoriaBackup, 2500);
  // server ancora vuoto ma su questo dispositivo c'è un copione locale: proponi di caricarlo
  const loc = LS.get('copioneLocale');
  if (A.store.tipo === 'remoto' && A.ruolo === 'admin' && !A.doc.blocchi.length && loc?.blocchi?.length) {
    const nb = loc.blocchi.filter((b) => b.tipo === 'battuta').length;
    if (await conferma('Il server è ancora vuoto', `<p>Su questo dispositivo c'è il copione <b>${esc(loc.titolo || '')}</b> (${nb} battute) che avevi in modalità locale.</p><p>Lo carico sul server? Da quel momento lo vedranno tutti i dispositivi collegati.</p>`, '⬆ Carica sul server')) {
      const r = await esegui([{ op: 'copione.importa', copione: loc }]);
      if (r) toast('Copione caricato sul server ✓');
    }
  }
}

// promemoria backup: in modalità locale ogni 7 giorni (il copione è solo in questo browser);
// col server, per l'admin, una copia fuori dal server una volta al mese
async function promemoriaBackup() {
  if (!A.doc?.blocchi.length || $('dialog[open]')) return;
  const locale = A.store.tipo === 'locale';
  if (!locale && A.ruolo !== 'admin') return;
  const giorni = locale ? 7 : 30, adesso = Date.now();
  const data = (k) => { const v = LS.get(k); const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : 0; };
  const ultimo = data('ultimoBackup'), rimandato = data('backupRimandato');
  if (adesso - rimandato < 86400e3) return;
  if (!ultimo) { if (!data('primoAvvioBackup')) return LS.set('primoAvvioBackup', new Date().toISOString()); if (adesso - data('primoAvvioBackup') < giorni * 86400e3) return; }
  else if (adesso - ultimo < giorni * 86400e3) return;
  const da = ultimo ? `L'ultimo backup è di ${Math.floor((adesso - ultimo) / 86400e3)} giorni fa.` : 'Non hai ancora mai scaricato un backup.';
  const r = await finestra({
    titolo: '💾 È ora di un backup',
    html: `<p>${da}</p><p>${locale ? 'In modalità locale il copione esiste <b>solo in questo browser</b>: se si cancellano i dati del browser, lo perdi.' : 'Il copione è al sicuro sul server, ma una copia sul tuo computer non fa mai male.'}</p><p class="nota-dim">Il backup è un file .json con tutto: copione, note, prove, diario. Si reimporta da Altro → Importa.</p>`,
    pulsanti: [{ testo: 'Domani', valore: 'dopo' }, { testo: '💾 Scarica il backup', valore: 'si', classe: 'verde' }],
  });
  if (r === 'si') viste.scaricaBackup(); else LS.set('backupRimandato', new Date().toISOString());
}

// eventi globali
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-azione]')?.dataset.azione; if (!a) return;
  if (a === 'nuovaProva') { await nuovaProva(); pianificaSync(); }
  if (a === 'chiudiProva') { if (await conferma('Chiudi la prova', '<p>La prova resta nel diario con tutte le sue modifiche.</p>', 'Chiudi prova')) { await esegui([{ op: 'prova.chiudi' }]); pianificaSync(); } }
  if (a === 'importa') { vai('altro'); viste.importa(); }
  if (a === 'locale') { LS.del('server'); location.reload(); }
});
$('#schede').onclick = (e) => { const b = e.target.closest('[data-vista]'); if (b) vai(b.dataset.vista); };
$('#versione').onclick = () => novita(true);
$('#io').onclick = () => (A.store?.tipo === 'remoto' && !A.io ? viste.accesso($('#vista')) : vai('altro'));
$('#fab').onclick = () => appunto(null);
$('#annulla').onclick = () => annullaUltima();
$('#rete').onclick = () => { if (A.store?.coda().length) inviaCoda(); };
window.addEventListener('online', () => setTimeout(() => inviaCoda(), 1500));
window.addEventListener('offline', () => statoRete('ko'));
$('#fabMic').onclick = () => appunto(null, { subitoMic: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizza(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.closest('input,textarea,[contenteditable]') && !$('dialog[open]')) { e.preventDefault(); annullaUltima(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { A.sel = null; $$('#copione .sel').forEach((x) => x.classList.remove('sel')); } });

if (!firmaIntegra()) $('#firmaKo').hidden = false;
console.info('%cGPverse%c AiutoRegistApp ' + VERSIONE + ' — ' + FIRMA.testo, 'background:#f0b030;color:#1a1208;font-weight:800;padding:2px 6px;border-radius:4px', 'color:#9a94b4');
avvio().then(() => { novita(); setInterval(controllaAggiornamento, 15 * 60e3); setTimeout(controllaAggiornamento, 4e3); });

export { mappaPosizioni };
