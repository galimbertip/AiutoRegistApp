// AiutoRegistApp — viste: accesso, diario e storico, produzione e locandina, esporta, accessi, impostazioni
// (c) GPverse — Paolo Galimberti

import { A, fai, esegui, vai, disegna, differenze, htmlBlocco, nuovaProva, testoConDettatura, inviaCoda, mostraScartate, confrontaVersioni } from './app.js';
import { VERSIONE } from './versione.js';
import { FIRMA, decodificaFirma, firmaIntegra } from './firma.js';
import { blocco, personaggio, dove, RUOLI, RUOLI_TROUPE, titoliDiCoda, TIPI_NOTA } from './model.js';
import { LS, StoreRemoto } from './store.js';
import { leggiGpc } from './formato.js';
import { leggiDocx } from './importa-docx.js';
import { documentoWord, testoGobbo, jsonGobbo, gpc, backup, testoTitoliDiCoda } from './export.js';
import { $, $$, esc, ricco, toast, quando, dataIt, giorno, finestra, conferma, chiediTesto, diffParole, scarica, leggiFile, nomeFile } from './ui.js';

// ================================================================= ACCESSO
export async function accesso(v) {
  const st = A.store;
  const rq = LS.get('richiesta');
  $('#provaBar').hidden = true; $('#fab').hidden = true; $('#fabMic').hidden = true;
  if (rq) {
    v.innerHTML = `<div class="scheda" style="text-align:center"><h2>Richiesta di accesso inviata</h2>
      <p>Comunica questo codice all'admin (Paolo): lo inserirà nel suo pannello e sceglierà il tuo ruolo.</p>
      <div class="codice-grande">${esc(rq.codice)}</div><p class="nota-dim">Nome: <b>${esc(rq.nome)}</b> · utente: <b>${esc(rq.utente)}</b><br>Il codice vale 30 minuti. Questa pagina si aggiorna da sola.</p>
      <button class="btn" id="annulla">Annulla richiesta</button></div>`;
    $('#annulla').onclick = () => { LS.del('richiesta'); accesso(v); };
    const giro = async () => {
      if (!LS.get('richiesta')) return;
      try {
        const r = await st.controllaRichiesta();
        if (r.stato === 'approvata') { toast(`Benvenuto ${r.nome}! Ruolo: ${RUOLI[r.ruolo]?.nome}`); return (await import('./app.js')).avvio(); }
        if (r.stato === 'scaduta' || r.stato === 'rifiutata') { toast(r.stato === 'rifiutata' ? 'Richiesta rifiutata' : 'Codice scaduto: richiedi di nuovo', true); return accesso(v); }
      } catch (e) { toast(e.message, true); }
      setTimeout(giro, 4000);
    };
    setTimeout(giro, 3000);
    return;
  }
  v.innerHTML = `<div class="scheda"><h2>Accedi ad AiutoRegistApp</h2>
    <p class="nota-dim">Scrivi chi sei: riceverai un codice a 6 cifre da comunicare all'admin, che approva l'accesso e sceglie il tuo ruolo.</p>
    <label class="campo">Il tuo nome (come ti conoscono in compagnia)</label><input type="text" id="an" placeholder="es. Lorenza" autocomplete="name">
    <label class="campo">Nome utente (senza spazi)</label><input type="text" id="au" placeholder="es. lorenza" autocapitalize="none" autocomplete="username">
    <label class="toggle" style="margin-top:12px"><input type="checkbox" id="aa"> sono l'admin</label>
    <div id="chiave" hidden><label class="campo">Chiave segreta dell'admin</label><input type="password" id="ak" autocomplete="current-password"></div>
    <div class="riga" style="margin-top:14px"><button class="btn oro" id="vai">Chiedi l'accesso</button><span class="spazio"></span><span class="nota-dim">Server: ${esc(st.url || '')}</span></div></div>
    <div class="scheda"><p class="nota-dim">Vuoi solo provare l'app sul tuo dispositivo, senza server? <button class="btn piccolo" data-azione="locale">Modalità locale</button></p></div>
    <footer class="firma">${esc(FIRMA.testo)} · ${VERSIONE}</footer>`;
  $('#an').oninput = () => { if (!$('#au').dataset.toccato) $('#au').value = $('#an').value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, ''); };
  $('#au').oninput = () => ($('#au').dataset.toccato = 1);
  $('#aa').onchange = () => ($('#chiave').hidden = !$('#aa').checked);
  $('#vai').onclick = async () => {
    try {
      const r = await st.richiediAccesso($('#au').value.trim(), $('#an').value.trim(), $('#aa').checked ? $('#ak').value : undefined);
      if (r.approvato) { toast('Accesso admin ✓'); (await import('./app.js')).avvio(); } else accesso(v);
    } catch (e) { toast(e.message, true, 4000); }
  };
}

// ================================================================= DIARIO, PROVE, STORICO
export function diario(v) {
  const doc = A.doc;
  const filtro = LS.get('f.diario', 'tutto');
  const voci = [];
  for (const d of doc.diario) voci.push({ ts: d.ts, tipo: d.tipo, html: d.tipo === 'versione'
    ? `<div class="voce" style="border-color:var(--acc)"><div class="testa-voce"><b>🔖 ${esc(d.titolo)}</b><span class="tag oro">versione</span><span class="quando">${quando(d.ts)}</span></div>${d.testo ? `<div>${esc(d.testo)}</div>` : ''}<div class="riga" style="margin-top:6px"><span class="nota-dim">${esc(d.chi)}</span><span class="spazio"></span>${d.rif ? `<button class="btn piccolo" data-confronta="${esc(d.rif)}" data-titolo="${esc(d.titolo)}">Confronta / ripristina</button>` : ''}${A.regia ? `<button class="btn piccolo" data-deldiario="${d.id}">🗑</button>` : ''}</div></div>`
    : `<div class="voce" style="border-color:var(--acc2)"><div class="testa-voce"><b>📝 ${esc(d.titolo || 'Nota')}</b><span class="quando">${quando(d.ts)}</span></div><div style="white-space:pre-wrap">${esc(d.testo)}</div><div class="riga"><span class="nota-dim">${esc(d.chi)}</span><span class="spazio"></span>${A.regia ? `<button class="btn piccolo" data-deldiario="${d.id}">🗑</button>` : ''}</div></div>` });
  for (const p of doc.prove) voci.push({ ts: p.data + 'T00:00:00', tipo: 'prova', html: `<div class="voce"><div class="testa-voce"><b>🎭 ${esc(p.titolo)}</b>${p.aperta ? '<span class="tag rosso">in corso</span>' : ''}<span class="quando">${esc(dataIt(p.data))}</span></div>${p.note ? `<div class="nota-dim">${esc(p.note)}</div>` : ''}<div class="nota-dim">${doc.registro.filter((r) => r.prova === p.id).length} modifiche · ${doc.proposte.filter((x) => x.prova === p.id).length} appunti · ${doc.note.filter((x) => x.prova === p.id).length} note</div>
      <div class="riga" style="margin-top:6px"><button class="btn piccolo" data-riepilogo="${p.id}">Riepilogo</button>${A.regia && !p.aperta ? `<button class="btn piccolo" data-riapri="${p.id}">Riapri</button>` : ''}</div></div>` });
  if (filtro === 'tutto') {
    const perGiorno = new Map();
    for (const r of doc.registro) { const g = r.ts.slice(0, 10); (perGiorno.get(g) || perGiorno.set(g, []).get(g)).push(r); }
    for (const [g, rr] of perGiorno) voci.push({ ts: g + 'T23:59:59', tipo: 'registro', html: `<details class="voce"><summary><b>✏️ ${rr.length} modific${rr.length > 1 ? 'he' : 'a'} al copione</b> <span class="nota-dim">${[...new Set(rr.map((x) => x.chi))].map(esc).join(', ')}</span></summary>
      <div class="lista" style="margin-top:6px">${rr.slice().reverse().map((r) => `<div class="nota-dim" style="border-bottom:1px solid var(--line);padding:4px 0"><span style="color:var(--txt)">${esc(r.desc)}</span><br>${esc(r.chi)} · ${quando(r.ts)}${r.blocco && blocco(doc, r.blocco) ? ` · <a href="#" data-vai="${r.blocco}">vai</a>` : ''}</div>`).join('')}</div></details>` });
  }
  voci.sort((a, b) => b.ts.localeCompare(a.ts));
  let ultimoG = ''; const html = [];
  for (const x of voci) { const g = x.ts.slice(0, 10); if (g !== ultimoG) { html.push(`<div class="giorno">${esc(giorno(g + 'T12:00:00'))}</div>`); ultimoG = g; } html.push(x.html); }
  const pr = doc.prove.find((p) => p.id === doc.provaCorrente);
  v.innerHTML = `
    <div class="scheda"><h2>📔 Diario della produzione</h2>
      <p class="nota-dim">La memoria di tutto: prove, modifiche, decisioni e versioni. Da una versione puoi tornare indietro su un solo quadro o una sola battuta.</p>
      <div class="riga">${A.regia ? (pr ? '<button class="btn" data-azione="chiudiProva">■ Chiudi prova</button>' : '<button class="btn blu" data-azione="nuovaProva">▶ Inizia prova</button>') : ''}
        ${A.regia ? '<button class="btn" id="dNota">📝 Nota di diario</button><button class="btn" id="dVers">🔖 Segna versione</button>' : ''}
        <button class="btn" id="dStor">🕘 Versioni e ripristino</button></div>
      <div class="riga" style="margin-top:8px"><span class="toggle ${filtro === 'tutto' ? 'on' : ''}" data-f="tutto">tutto</span><span class="toggle ${filtro === 'note' ? 'on' : ''}" data-f="note">solo prove, note e versioni</span></div></div>
    <div class="lista">${html.join('') || '<div class="vuoto">Il diario è vuoto: inizia una prova o scrivi una nota.</div>'}</div>`;
  v.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-f]')) { LS.set('f.diario', t.closest('[data-f]').dataset.f); return diario(v); }
    if (t.id === 'dNota') {
      const r = await testoConDettatura('📝 Nota di diario', '', 'es. Oggi il regista ha deciso che…', '<label class="campo">Titolo (facoltativo)</label><input type="text" id="dt">', (d) => ({ titolo: d.querySelector('#dt').value }));
      if (r?.testo) esegui([{ op: 'diario.nota', testo: r.testo, titolo: r.titolo }]);
    }
    if (t.id === 'dVers') segnaVersione();
    if (t.id === 'dStor') storico();
    const c = t.closest('[data-confronta]'); if (c) confronto(c.dataset.confronta, c.dataset.titolo);
    const dd = t.closest('[data-deldiario]'); if (dd && await conferma('Elimina voce di diario', '<p>Sicuro?</p>', 'Elimina', 'rosso')) esegui([{ op: 'diario.elimina', id: dd.dataset.deldiario }]);
    const rp = t.closest('[data-riepilogo]'); if (rp) riepilogoProva(rp.dataset.riepilogo);
    const ra = t.closest('[data-riapri]'); if (ra) esegui([{ op: 'prova.riapri', id: ra.dataset.riapri }]);
    const vv = t.closest('[data-vai]'); if (vv) { e.preventDefault(); A.sel = vv.dataset.vai; vai('copione'); setTimeout(() => $('#b-' + A.sel)?.scrollIntoView({ block: 'center' }), 60); }
  };
}

async function segnaVersione() {
  const pr = A.doc.prove.find((p) => p.id === A.doc.provaCorrente);
  const v = await finestra({
    titolo: '🔖 Segna una versione',
    html: `<p class="nota-dim">Fotografa il copione com'è adesso, con un nome: potrai sempre confrontarlo o tornare a com'era.</p>
      <label class="campo">Nome</label><input type="text" id="vn" value="${esc(pr ? 'Dopo ' + pr.titolo : 'Versione del ' + new Date().toLocaleDateString('it-IT'))}">
      <label class="campo">Note (facoltative)</label><input type="text" id="vt">`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Segna', classe: 'oro', valore: (d) => ({ titolo: d.querySelector('#vn').value, testo: d.querySelector('#vt').value }) }],
  });
  if (!v) return;
  try { const rif = await A.store.rifAttuale(); await esegui([{ op: 'diario.versione', ...v, rif }]); toast('Versione segnata 🔖'); }
  catch (e) { toast(e.message, true); }
}

async function storico() {
  let elenco = [];
  try { elenco = await A.store.storico(); } catch (e) { return toast(e.message, true); }
  const nomi = new Map(A.doc.diario.filter((d) => d.tipo === 'versione' && d.rif).map((d) => [d.rif, d.titolo]));
  const k = await finestra({
    titolo: '🕘 Versioni del copione', pulsanti: [],
    html: `<p class="nota-dim">${A.store.tipo === 'remoto' ? 'Ogni salvataggio è una versione (storico del repo dati).' : 'Istantanee salvate su questo dispositivo (prima delle modifiche, al massimo ogni 3 ore, e a ogni inizio/fine prova).'} Scegline una per confrontarla con adesso.</p>
      <div class="lista">${elenco.map((c) => `<button class="btn" style="text-align:left" data-rif="${esc(c.commit)}"><b>${nomi.has(c.commit) ? '🔖 ' + esc(nomi.get(c.commit)) : esc(quando(c.quando))}</b><br><small class="nota-dim">${esc(c.messaggio)}</small></button>`).join('') || '<p class="vuoto">Ancora nessuna versione</p>'}</div>`,
    onApri: (d) => d.querySelectorAll('[data-rif]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.rif))),
  });
  if (k) confronto(k, nomi.get(k) || quando(elenco.find((c) => c.commit === k)?.quando));
}

function parteQuadro(doc, qid) {
  const i = doc.blocchi.findIndex((b) => b.id === qid); if (i < 0) return null;
  let j = i + 1; while (j < doc.blocchi.length && doc.blocchi[j].tipo !== 'quadro' && doc.blocchi[j].tipo !== 'atto') j++;
  return { testata: doc.blocchi[i], blocchi: doc.blocchi.slice(i + 1, j) };
}

async function confronto(rif, titolo) {
  let vecchio;
  try { toast('Carico la versione…'); vecchio = await A.store.versioneVecchia(rif); } catch (e) { return toast(e.message, true); }
  const ora = A.doc;
  const quadri = vecchio.blocchi.filter((b) => b.tipo === 'quadro');
  const righe = quadri.map((q) => {
    const a = parteQuadro(vecchio, q.id), b = parteQuadro(ora, q.id);
    const n = b ? differenze({ ...vecchio, blocchi: [a.testata, ...a.blocchi] }, { ...ora, blocchi: [b.testata, ...b.blocchi] }).blocchi.length : null;
    return `<button class="btn" style="text-align:left" data-q="${q.id}" ${n === 0 ? 'disabled' : ''}><b>${esc(dove(vecchio, q.id))}</b><br><small class="nota-dim">${n === null ? 'questo quadro oggi non esiste più' : n === 0 ? 'identico a oggi' : n + ' differenze'}</small></button>`;
  });
  const k = await finestra({
    titolo: `Confronto con «${esc(titolo || 'versione')}»`, pulsanti: A.ruolo === 'admin' ? [{ testo: 'Ripristina TUTTO il copione', valore: 'tutto', classe: 'rosso' }] : [],
    html: `<p class="nota-dim">Scegli un quadro per vedere com'era e com'è, e ripristinarlo (tutto o una battuta per volta).</p><div class="lista">${righe.join('')}</div>`,
    onApri: (d) => d.querySelectorAll('[data-q]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.q))),
  });
  if (k === 'tutto') {
    const ok = await conferma('Ripristina tutto il copione', `<p>Il copione torna com'era in «${esc(titolo)}». Diario, prove e appunti di oggi restano. Anche questo ripristino finisce nello storico, quindi si può annullare.</p>`, 'Ripristina tutto', 'rosso');
    if (ok) esegui([{ op: 'copione.importa', copione: { ...vecchio, diario: ora.diario, proposte: ora.proposte, prove: ora.prove, provaCorrente: ora.provaCorrente, note: ora.note, produzione: ora.produzione } }]);
    return;
  }
  if (k) confrontoQuadro(vecchio, k, titolo);
}

async function confrontoQuadro(vecchio, qid, titolo) {
  const ora = A.doc, a = parteQuadro(vecchio, qid), b = parteQuadro(ora, qid);
  if (!b) return toast('Il quadro oggi non esiste più: ricrealo prima', true);
  const d = differenze({ ...vecchio, blocchi: [a.testata, ...a.blocchi] }, { ...ora, blocchi: [b.testata, ...b.blocchi] });
  const html = d.blocchi.map(({ a: x, b: y, spostato }) => {
    let pr, dp;
    if (x && y && (x.testo ?? x.titolo) !== (y.testo ?? y.titolo)) { const w = diffParole(x.testo ?? x.titolo, y.testo ?? y.titolo); pr = htmlBlocco(vecchio, x, w.prima); dp = htmlBlocco(ora, y, w.dopo); }
    else { pr = x ? htmlBlocco(vecchio, x) : 'non c\'era'; dp = y ? htmlBlocco(ora, y) + (spostato ? ' <small>(spostata)</small>' : '') : 'tolta'; }
    const rip = x && A.regia ? `<button class="btn piccolo verde" data-rip="${x.id}" style="margin-top:6px">↩ Ripristina com'era</button>` : '';
    return `<div class="coppia"><div class="lato prima ${x ? '' : 'vuoto'}">${pr}${rip ? '<br>' + rip : ''}</div><div class="lato dopo ${y ? '' : 'vuoto'}">${dp}</div></div>`;
  });
  const k = await finestra({
    titolo: `${esc(dove(ora, qid))} · allora / oggi`, larga: true,
    html: `<div class="riga nota-dim" style="margin-bottom:8px"><span>Com'era in «${esc(titolo)}»</span><span class="spazio"></span><span>Com'è oggi</span></div><div class="diff">${html.join('') || '<p>Identico.</p>'}</div>`,
    pulsanti: A.regia ? [{ testo: 'Chiudi', valore: null }, { testo: '↩ Ripristina tutto il quadro', valore: 'quadro', classe: 'oro' }] : [{ testo: 'Chiudi', valore: null }],
    onApri: (dl) => dl.querySelectorAll('[data-rip]').forEach((x) => (x.onclick = () => dl.chiudi('b:' + x.dataset.rip))),
  });
  if (k === 'quadro') return fai([{ op: 'quadro.ripristina', quadro: qid, blocchi: a.blocchi, testata: a.testata, da: titolo }], { titolo: 'Il quadro torna così' });
  if (k?.startsWith('b:')) {
    const id = k.slice(2), vb = vecchio.blocchi.find((x) => x.id === id);
    const iv = vecchio.blocchi.indexOf(vb);
    let dopo = null; for (let j = iv - 1; j >= 0; j--) if (blocco(ora, vecchio.blocchi[j].id)) { dopo = vecchio.blocchi[j].id; break; }
    return fai([{ op: 'blocco.ripristina', blocco: vb, dopo, da: titolo }], { titolo: 'La battuta torna così' });
  }
}

export function storiaBlocco(id) {
  const doc = A.doc, b = blocco(doc, id);
  const voci = doc.registro.filter((r) => r.blocco === id).reverse();
  const note = doc.note.filter((n) => n.blocco === id);
  finestra({
    titolo: '🕘 Storia di questo blocco',
    html: `<div class="anteprima-blocco">${ricco(b?.testo || b?.titolo || '')}</div>
      ${b?.originale !== undefined ? `<p><b>Testo originale:</b> ${ricco(b.originale)}</p>` : ''}
      ${b?.persOriginale ? `<p><b>Personaggio originale:</b> ${esc(personaggio(doc, b.persOriginale)?.sigla || b.persOriginale)}</p>` : ''}
      ${b?.motivoTaglio ? `<p><b>Motivo del taglio:</b> ${esc(b.motivoTaglio)}</p>` : ''}
      <div class="lista">${voci.map((r) => `<div class="voce"><div>${esc(r.desc)}</div><div class="nota-dim">${esc(r.chi)} · ${quando(r.ts)}</div></div>`).join('') || '<p class="nota-dim">Nessuna modifica registrata.</p>'}</div>
      ${note.length ? `<h3>Note</h3>${note.map((n) => `<div class="nota-dim">${TIPI_NOTA[n.tipo].icona} ${esc(n.testo)} — ${esc(n.chi)}</div>`).join('')}` : ''}
      <p class="nota-dim">Per tornare a una versione precedente: Diario → Versioni e ripristino.</p>`,
  });
}

function riepilogoProva(pid) {
  const doc = A.doc, p = doc.prove.find((x) => x.id === pid);
  const reg = doc.registro.filter((r) => r.prova === pid);
  const app = doc.proposte.filter((x) => x.prova === pid);
  const note = doc.note.filter((x) => x.prova === pid);
  const testo = [`${p.titolo} — ${dataIt(p.data)}`, p.note, '', 'MODIFICHE AL COPIONE', ...reg.map((r) => `- ${r.desc}`), '', 'APPUNTI', ...app.map((a) => `- [${a.stato}] ${a.da || a.chi}: ${a.testo}`), '', 'NOTE', ...note.map((n) => `- ${TIPI_NOTA[n.tipo].nome}: ${n.testo} (${dove(doc, n.blocco)})`)].filter((x) => x !== undefined).join('\n');
  finestra({
    titolo: 'Riepilogo · ' + esc(p.titolo),
    html: `<textarea rows="16" readonly id="rt">${esc(testo)}</textarea>`,
    pulsanti: [{ testo: 'Copia', valore: async (d) => { await navigator.clipboard?.writeText(testo); toast('Copiato'); return undefined; } }, { testo: 'Scarica .txt', valore: () => scarica(nomeFile(p.titolo) + '.txt', testo, 'text/plain') }, { testo: 'Chiudi', valore: null }],
  });
}

// ================================================================= ALTRO
let timerAccessi = null;
export function altro(v) {
  const doc = A.doc, io = A.io, admin = A.ruolo === 'admin', R = A.regia;
  const pr = doc.produzione;
  v.innerHTML = `
    <div class="scheda"><h2>👤 ${esc(io?.nome || '')}</h2><p class="nota-dim">Ruolo: <b>${esc(RUOLI[A.ruolo]?.nome)}</b> — ${esc(RUOLI[A.ruolo]?.desc)}${A.store.tipo === 'locale' ? ' · modalità locale' : ''}</p>
      <div class="riga">${A.store.tipo === 'remoto' ? '<button class="btn" id="esci">Esci da questo dispositivo</button>' : '<button class="btn" id="nomeLoc">Il mio nome</button>'}<button class="btn" id="mieiP">★ I miei personaggi</button></div></div>

    <div class="scheda"><h2>🎟 Produzione</h2>
      <p class="nota-dim">Titolo dello spettacolo, titoli di coda e locandina.</p>
      <div class="riga"><button class="btn" id="prodMod" ${R ? '' : 'disabled'}>✏️ Titolo e crediti</button><button class="btn" id="loc">🖼 Locandina</button><button class="btn" id="coda">🎞 Titoli di coda</button></div>
      <p style="margin:10px 0 0"><b>${esc(pr.titolo || doc.titolo)}</b> <span class="nota-dim">${esc(pr.sottotitolo || '')}${pr.compagnia ? ' · ' + esc(pr.compagnia) : ''}${pr.date ? ' · ' + esc(pr.date) : ''}${pr.luogo ? ' · ' + esc(pr.luogo) : ''}</span></p></div>

    <div class="scheda"><h2>⬇ Esporta</h2>
      <div class="azioni">
        <button class="btn" data-x="docxA">📄 Word · copione attori</button><button class="btn" data-x="docxR">📄 Word · copione di regia</button>
        <button class="btn" data-x="pdfA">🖨 PDF · copione attori</button><button class="btn" data-x="pdfR">🖨 PDF · copione di regia</button>
        <button class="btn" data-x="gobboT">🎧 Gobbo · testo (.txt)</button><button class="btn" data-x="gobboJ">🎧 Gobbo · JSON</button>
        <button class="btn" data-x="gpc">✍️ Formato GPverse (.gpc)</button><button class="btn" data-x="coda">🎞 Titoli di coda (.txt)</button>
        <button class="btn" data-x="backup">💾 Backup completo (.json)</button>
      </div><p class="nota-dim">Il Gobbo Digitale accetta .txt, .pdf, .docx e .json: il .txt è il più sicuro, oppure il Word attori.</p></div>

    ${admin ? `<div class="scheda"><h2>⬆ Importa</h2><p class="nota-dim">Sostituisce il copione (il diario resta). File: Word <b>.docx</b> (anche scaricato da Google Docs: File → Scarica → Microsoft Word), .json di AiutoRegistApp, oppure testo .gpc / .txt.</p><button class="btn" id="imp">Importa un copione</button></div>` : ''}

    ${admin && A.store.tipo === 'remoto' ? '<div class="scheda" id="accessi"><h2>🔑 Accessi</h2><p class="nota-dim">Carico…</p></div>' : ''}

    ${A.store.tipo === 'locale' ? `<div class="scheda" style="border-color:var(--acc)"><h2>⚠️ Stai lavorando solo su questo dispositivo</h2><p>In modalità locale PC e telefono hanno <b>due copie separate</b> del copione. Per lavorare sullo stesso copione da qualsiasi dispositivo collega il server: <a href="https://github.com/galimbertip/AiutoRegistApp/blob/main/INSTALLA.md" target="_blank" rel="noopener">guida (15–20 minuti, solo dal browser)</a>.</p></div>` : ''}
    ${A.store.tipo === 'remoto' && (A.store.coda().length || A.store.scartate().length) ? `<div class="scheda" style="border-color:var(--acc)"><h2>📴 Modifiche fatte senza rete</h2>
      ${A.store.coda().length ? `<p><b>${A.store.coda().length}</b> in attesa di invio (restano salvate su questo dispositivo anche se chiudi l'app):</p><ul>${A.store.coda().map((v) => `<li>${esc(v.desc)} <small class="nota-dim">${quando(v.ts)}</small></li>`).join('')}</ul><button class="btn oro" id="inviaOra">📶 Invia ora</button>` : ''}
      ${A.store.scartate().length ? `<p>⚠️ ${A.store.scartate().length} non accettate dal server. <a href="#" id="vediScartate">Vedi quali</a></p>` : ''}</div>` : ''}
    ${A.store.tipo === 'remoto' && admin && A.versioneServer && confrontaVersioni(A.versioneServer, VERSIONE) < 0 ? `<div class="scheda" style="border-color:var(--acc2)"><h2>🛠 Il portinaio è da aggiornare</h2><p>Il server (Cloudflare Worker) è alla <b>${esc(A.versioneServer)}</b>, l'app alla ${VERSIONE}. Finché non lo aggiorni, «↶ Annulla» per la regia resta spento. Come fare: <a href="https://github.com/galimbertip/AiutoRegistApp/blob/main/INSTALLA.md#aggiornare-il-portinaio" target="_blank" rel="noopener">guida, 2 minuti</a>.</p></div>` : ''}
    <div class="scheda"><h2>🔌 Dove sono i dati</h2>
      <p class="nota-dim">${A.store.tipo === 'remoto' ? 'Server: <b>' + esc(A.store.url) + '</b> (copione nel repo GitHub privato, ogni salvataggio è una versione).' : 'Modalità locale: il copione è salvato solo in questo browser. Fai backup ogni tanto.'}</p>
      <label class="campo">Indirizzo del server (Cloudflare Worker)</label><input type="url" id="srv" value="${esc(LS.get('server', ''))}" placeholder="https://aiutoregistapp.tuonome.workers.dev">
      <div class="riga" style="margin-top:8px"><button class="btn blu" id="colleg">Collega al server</button>${A.store.tipo === 'remoto' ? '<button class="btn" id="altroDisp">📱 Collega un altro dispositivo</button>' : ''}${A.store.tipo === 'remoto' ? '<button class="btn" data-azione="locale">Passa alla modalità locale</button>' : ''}
      ${A.store.tipo === 'remoto' && admin && LS.get('copioneLocale') ? '<button class="btn" id="suServer">⬆ Carica sul server il copione locale</button>' : ''}</div></div>

    <div class="scheda"><h2>ℹ️ Info</h2>
      <p><b>AiutoRegistApp ${VERSIONE}</b> · <a href="#" id="nov">novità</a> · <a href="#" id="forzaAgg">forza aggiornamento</a> · <a href="https://github.com/galimbertip/AiutoRegistApp" target="_blank" rel="noopener">GitHub</a></p>
      <p class="nota-dim">${esc(FIRMA.testo)}<br>Firma codificata: ${firmaIntegra() ? '✔ integra' : '✖ alterata'} — «${esc(decodificaFirma())}»</p></div>
    <footer class="firma">GPverse · ${VERSIONE}</footer>`;

  $('#inviaOra') && ($('#inviaOra').onclick = async () => { await inviaCoda(); vai('altro'); });
  $('#vediScartate') && ($('#vediScartate').onclick = async (e) => { e.preventDefault(); await mostraScartate(); vai('altro'); });
  $('#esci') && ($('#esci').onclick = async () => { if (await conferma('Esci', '<p>Per rientrare servirà un nuovo codice approvato dall\'admin.</p>', 'Esci', 'rosso')) { await A.store.esci(); location.reload(); } });
  $('#nomeLoc') && ($('#nomeLoc').onclick = async () => { const n = await chiediTesto('Il tuo nome (firma le modifiche)', LS.get('nomeLocale', 'Io')); if (n) { LS.set('nomeLocale', n); location.reload(); } });
  $('#mieiP').onclick = () => vai('ruoli');
  $('#prodMod').onclick = () => produzione();
  $('#loc').onclick = () => locandina();
  $('#coda').onclick = () => proiettaTitoli();
  $('#nov').onclick = (e) => { e.preventDefault(); $('#versione').click(); };
  $('#forzaAgg').onclick = async (e) => { e.preventDefault(); (await import('./app.js')).aggiornaOra(); };
  $('#imp') && ($('#imp').onclick = () => importa());
  $('#colleg').onclick = async () => {
    const url = $('#srv').value.trim().replace(/\/+$/, ''); if (!/^https:\/\//.test(url)) return toast('Serve un indirizzo https://', true);
    try { const info = await new StoreRemoto(url).info(); if (!info.configurato) toast('Server raggiungibile ma non configurato (token o KV mancanti)', true, 5000); LS.set('server', url); location.reload(); }
    catch (e) { toast('Server non raggiungibile: ' + e.message, true, 5000); }
  };
  $('#altroDisp') && ($('#altroDisp').onclick = async () => {
    const link = location.origin + location.pathname + '?server=' + encodeURIComponent(A.store.url);
    if (navigator.share) { try { await navigator.share({ title: 'AiutoRegistApp', text: 'Apri AiutoRegistApp collegata al server', url: link }); return; } catch { /* annullato */ } }
    finestra({ titolo: '📱 Collega un altro dispositivo', html: `<p>Apri questo link sull'altro dispositivo (mandatelo per messaggio o email): l'app si collega da sola al server, poi entri con il tuo nome utente.</p><input type="text" readonly value="${esc(link)}" onclick="this.select()">`,
      pulsanti: [{ testo: 'Copia link', classe: 'oro', valore: async () => { await navigator.clipboard?.writeText(link); toast('Link copiato'); return true; } }] });
  });
  $('#suServer') && ($('#suServer').onclick = async () => {
    const loc = LS.get('copioneLocale');
    if (await conferma('Carica sul server', `<p>Il copione del server viene sostituito da quello locale (${loc.blocchi.length} blocchi). Lo storico del server lo conserva comunque.</p>`, 'Carica')) esegui([{ op: 'copione.importa', copione: loc }]);
  });
  $$('[data-x]', v).forEach((b) => (b.onclick = () => esporta(b.dataset.x)));
  clearInterval(timerAccessi);
  if ($('#accessi')) { pannelloAccessi(); timerAccessi = setInterval(() => (A.vista === 'altro' && !$('dialog[open]') ? pannelloAccessi() : null), 6000); }
}

// ----------------------------------------------------------------- accessi (admin)
async function pannelloAccessi() {
  const box = $('#accessi'); if (!box) return;
  let rich = [], ut = [];
  try { [rich, ut] = await Promise.all([A.store.richieste(), A.store.utenti()]); } catch (e) { if (box.isConnected) box.innerHTML = `<h2>🔑 Accessi</h2><p class="nota-dim">${esc(e.message)}</p>`; return; }
  if (!box.isConnected || document.activeElement?.id === 'codIn' && $('#codIn').value) return; // vista cambiata, o stai scrivendo il codice
  const ruoliOpz = (sel) => Object.entries(RUOLI).map(([k, r]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(r.nome)}</option>`).join('');
  box.innerHTML = `<h2>🔑 Accessi</h2>
    <div class="riga"><input type="text" id="codIn" inputmode="numeric" maxlength="6" placeholder="Codice a 6 cifre" style="max-width:170px;font-size:20px;letter-spacing:.15em"><select id="ruoloIn" style="max-width:170px">${ruoliOpz('attore')}</select><button class="btn oro" id="approva">Approva</button></div>
    <h3>In attesa (${rich.length})</h3>
    <div class="lista">${rich.map((r) => `<div class="voce attesa"><div class="testa-voce"><b>${esc(r.nome)}</b> <span class="nota-dim">@${esc(r.utente)}</span>${r.ruoloPrima ? `<span class="tag">era ${esc(RUOLI[r.ruoloPrima]?.nome)}</span>` : ''}<span class="quando">${quando(r.ts)}</span></div>
      <div class="riga" style="margin-top:6px"><button class="btn piccolo" data-usa="${r.codice}">Ho il codice: inseriscilo</button><button class="btn piccolo rosso" data-rif="${r.codice}">Rifiuta</button></div></div>`).join('') || '<p class="nota-dim">Nessuna richiesta.</p>'}</div>
    <h3>Utenti (${ut.length})</h3>
    <div class="lista">${ut.map((u) => `<div class="voce"><div class="testa-voce"><b>${esc(u.nome)}</b> <span class="nota-dim">@${esc(u.utente)}</span>${u.revocato ? '<span class="tag rosso">revocato</span>' : ''}<span class="quando">${u.ultimoAccesso ? 'ultimo accesso ' + quando(u.ultimoAccesso) : ''}</span></div>
      <div class="riga" style="margin-top:6px"><select data-ruolo="${esc(u.utente)}" style="max-width:170px">${ruoliOpz(u.ruolo)}</select><button class="btn piccolo" data-pers="${esc(u.utente)}">🎭 Personaggi${u.pers.length ? ' (' + u.pers.length + ')' : ''}</button>${u.utente !== A.io.utente && !u.revocato ? `<button class="btn piccolo rosso" data-revoca="${esc(u.utente)}">Revoca</button>` : ''}<span class="nota-dim">${u.dispositivi} dispositiv${u.dispositivi === 1 ? 'o' : 'i'}</span></div></div>`).join('')}</div>
    <p class="nota-dim">Per non far entrare chi non conosci: approva solo i codici che ti vengono detti di persona o al telefono.</p>`;
  $('#approva').onclick = async () => {
    const codice = $('#codIn').value.trim(); if (!/^\d{6}$/.test(codice)) return toast('Il codice è di 6 cifre', true);
    try { const r = await A.store.approva(codice, $('#ruoloIn').value, []); toast(`✔ ${r.nome} entra come ${RUOLI[r.ruolo].nome}`); pannelloAccessi(); } catch (e) { toast(e.message, true); }
  };
  box.onclick = async (e) => {
    const u = e.target.closest('[data-usa]'); if (u) { $('#codIn').value = ''; $('#codIn').focus(); toast('Scrivi il codice che ti ha detto'); }
    const r = e.target.closest('[data-rif]'); if (r && await conferma('Rifiuta', '<p>Rifiutare la richiesta?</p>', 'Rifiuta', 'rosso')) { await A.store.rifiuta(r.dataset.rif); pannelloAccessi(); }
    const rv = e.target.closest('[data-revoca]'); if (rv && await conferma('Revoca accesso', `<p>${esc(rv.dataset.revoca)} viene scollegato da tutti i dispositivi.</p>`, 'Revoca', 'rosso')) { await A.store.modificaUtente({ utente: rv.dataset.revoca, revoca: true }); pannelloAccessi(); }
    const pp = e.target.closest('[data-pers]'); if (pp) {
      const att = ut.find((x) => x.utente === pp.dataset.pers);
      const scelti = await finestra({ titolo: 'Personaggi di ' + esc(att.nome), html: `<div class="azioni">${A.doc.personaggi.map((p) => `<label class="toggle"><input type="checkbox" value="${p.id}" ${att.pers.includes(p.id) ? 'checked' : ''}> ${esc(p.sigla)}</label>`).join('')}</div>`,
        pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => [...d.querySelectorAll('input:checked')].map((x) => x.value) }] });
      if (scelti) { await A.store.modificaUtente({ utente: att.utente, pers: scelti }); pannelloAccessi(); }
    }
  };
  box.onchange = async (e) => { const s = e.target.closest('[data-ruolo]'); if (s) { try { await A.store.modificaUtente({ utente: s.dataset.ruolo, ruolo: s.value }); toast('Ruolo aggiornato'); } catch (er) { toast(er.message, true); pannelloAccessi(); } } };
}

// ----------------------------------------------------------------- import / export
export async function importa() {
  const f = await leggiFile('.docx,.json,.gpc,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/json,text/plain', 'buffer'); if (!f) return;
  const byte = new Uint8Array(f.dati);
  const testo = () => new TextDecoder().decode(byte);
  let nuovo;
  try {
    if (byte[0] === 0x50 && byte[1] === 0x4b) nuovo = await leggiDocx(f.dati);                // Word (.docx), anche da Google Docs
    else if (byte[0] === 0x25 && byte[1] === 0x50) throw new Error('i PDF non si importano: da Google Docs scarica in formato Word (.docx)');
    else if (/^\s*\{/.test(testo().slice(0, 50))) { nuovo = JSON.parse(testo()); if (!Array.isArray(nuovo.blocchi)) throw new Error('non è un copione di AiutoRegistApp'); }
    else if (byte.slice(0, 2000).some((x) => x === 0)) throw new Error('formato non riconosciuto (usa .docx, .json, .gpc o .txt)');
    else nuovo = leggiGpc(testo());
  } catch (e) { return toast('Import non riuscito: ' + e.message, true, 6000); }
  if (!nuovo.blocchi.some((b) => b.tipo === 'battuta')) return toast('Nel file non ho trovato battute: niente da importare. Per un testo usa il formato "RUOLO: battuta" (vedi FORMATO.md).', true, 7000);
  const nb = nuovo.blocchi.filter((b) => b.tipo === 'battuta').length;
  const ok = await conferma('Importa copione', `<p><b>${esc(nuovo.titolo || f.nome)}</b>: ${nuovo.personaggi.length} personaggi, ${nb} battute, ${nuovo.blocchi.filter((b) => b.tipo === 'quadro').length} quadri.</p><p class="nota-dim">Il copione attuale viene sostituito (resta nello storico).</p>`, 'Importa');
  if (ok) { await esegui([{ op: 'copione.importa', copione: nuovo }]); vai('copione'); }
}

export function scaricaBackup() {
  const doc = A.doc, base = nomeFile(doc.produzione?.titolo || doc.titolo);
  scarica(base + ' - backup ' + new Date().toISOString().slice(0, 10) + '.json', backup(doc), 'application/json');
  LS.set('ultimoBackup', new Date().toISOString()); LS.del('backupRimandato');
}

function esporta(x) {
  const doc = A.doc, base = nomeFile(doc.produzione?.titolo || doc.titolo);
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (x === 'docxA') scarica(base + '.docx', documentoWord(doc), DOCX);
  if (x === 'docxR') scarica(base + ' - regia.docx', documentoWord(doc, { regia: true }), DOCX);
  if (x === 'pdfA' || x === 'pdfR') stampa(x === 'pdfR');
  if (x === 'gobboT') scarica(base + ' - Gobbo.txt', testoGobbo(doc), 'text/plain;charset=utf-8');
  if (x === 'gobboJ') scarica(base + ' - Gobbo.json', JSON.stringify(jsonGobbo(doc), null, 1), 'application/json');
  if (x === 'gpc') scarica(base + '.gpc', gpc(doc), 'text/plain;charset=utf-8');
  if (x === 'coda') scarica(base + ' - titoli di coda.txt', testoTitoliDiCoda(doc), 'text/plain;charset=utf-8');
  if (x === 'backup') scaricaBackup();
}

// PDF: si stampa il copione con il filtro scelto (dal dialogo di stampa: "Salva come PDF")
function stampa(regia) {
  const prima = { ...A.filtri };
  Object.assign(A.filtri, { cerca: '', solo: '', tagli: regia, note: regia });
  const vistaPrima = A.vista; A.vista = 'copione'; disegna();
  document.title = (A.doc.produzione?.titolo || A.doc.titolo) + (regia ? ' - copione di regia' : '');
  setTimeout(() => {
    window.print();
    Object.assign(A.filtri, prima); A.vista = vistaPrima; document.title = 'AiutoRegistApp · GPverse'; disegna();
  }, 200);
}

// ----------------------------------------------------------------- produzione
async function produzione() {
  const pr = A.doc.produzione;
  const riga = (t = {}) => `<div class="riga troupe" style="margin:4px 0"><input type="text" list="ruoliTroupe" class="tr" value="${esc(t.ruolo || '')}" placeholder="Ruolo" style="flex:1"><input type="text" class="tn" value="${esc(t.nomi || '')}" placeholder="Nomi" style="flex:2"><button class="btn piccolo" data-via type="button">✕</button></div>`;
  const v = await finestra({
    titolo: '🎟 Titolo e crediti', larga: true,
    html: `<label class="campo">Titolo dello spettacolo</label><input type="text" id="t1" value="${esc(pr.titolo || A.doc.titolo)}">
      <label class="campo">Sottotitolo</label><input type="text" id="t2" value="${esc(pr.sottotitolo)}" placeholder="di Federico García Lorca">
      <div class="riga"><div class="cresci"><label class="campo">Compagnia</label><input type="text" id="t3" value="${esc(pr.compagnia)}"></div><div class="cresci"><label class="campo">Date</label><input type="text" id="t4" value="${esc(pr.date)}" placeholder="es. 14 e 15 marzo 2027, ore 21"></div></div>
      <label class="campo">Luogo</label><input type="text" id="t5" value="${esc(pr.luogo)}" placeholder="es. Teatro …">
      <label class="campo">Troupe (titoli di coda)</label><div id="troupe">${(pr.troupe.length ? pr.troupe : [{}]).map(riga).join('')}</div>
      <button class="btn piccolo" id="piu" type="button">＋ Aggiungi riga</button>
      <datalist id="ruoliTroupe">${RUOLI_TROUPE.map((r) => `<option>${esc(r)}</option>`).join('')}</datalist>
      <label class="campo">Ringraziamenti</label><textarea id="t6" rows="3">${esc(pr.ringraziamenti)}</textarea>
      <p class="nota-dim">Gli interpreti si prendono dai Ruoli (personaggio — interprete).</p>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => ({ titolo: d.querySelector('#t1').value, sottotitolo: d.querySelector('#t2').value, compagnia: d.querySelector('#t3').value, date: d.querySelector('#t4').value, luogo: d.querySelector('#t5').value, ringraziamenti: d.querySelector('#t6').value, troupe: [...d.querySelectorAll('.troupe')].map((r) => ({ ruolo: r.querySelector('.tr').value, nomi: r.querySelector('.tn').value })) }) }],
    onApri: (d) => {
      d.querySelector('#piu').onclick = () => d.querySelector('#troupe').insertAdjacentHTML('beforeend', riga());
      d.querySelector('#troupe').onclick = (e) => { if (e.target.closest('[data-via]')) e.target.closest('.troupe').remove(); };
    },
  });
  if (v) esegui([{ op: 'produzione.modifica', ...v }]);
}

// ----------------------------------------------------------------- titoli di coda (proiezione)
function proiettaTitoli() {
  const t = titoliDiCoda(A.doc);
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100;background:#000;overflow:hidden;cursor:pointer;color:#f4efe6;font-family:Georgia,serif;text-align:center';
  ov.innerHTML = `<div id="scorre" style="position:absolute;left:0;right:0;top:100%;padding:0 8vw">
    <div style="font:700 clamp(28px,6vw,64px)/1.1 system-ui,sans-serif;letter-spacing:.08em;color:#f0b030;margin-bottom:.3em">${esc(t.titolo)}</div>
    <div style="font-style:italic;font-size:clamp(16px,2.6vw,28px);margin-bottom:2.5em;color:#cfc8e0">${esc(t.sottotitolo || '')}</div>
    <div style="letter-spacing:.3em;font:600 clamp(12px,1.6vw,18px) system-ui;color:#9a94b4;margin-bottom:1em">INTERPRETI</div>
    ${t.cast.map((c) => `<div style="margin:.5em 0;font-size:clamp(16px,2.4vw,26px)"><span style="color:#9a94b4;font-size:.75em;letter-spacing:.05em">${esc(c.ruolo)}</span><br>${esc(c.nomi)}</div>`).join('')}
    ${t.troupe.length ? `<div style="height:2.5em"></div>${t.troupe.map((c) => `<div style="margin:.6em 0;font-size:clamp(16px,2.4vw,26px)"><span style="color:#9a94b4;font-size:.75em;letter-spacing:.05em">${esc(c.ruolo)}</span><br>${esc(c.nomi)}</div>`).join('')}` : ''}
    ${t.compagnia ? `<div style="margin-top:3em;font-size:clamp(18px,3vw,32px);color:#f0b030">${esc(t.compagnia)}</div>` : ''}
    ${t.ringraziamenti ? `<div style="margin-top:2.5em;color:#9a94b4;letter-spacing:.2em;font:600 14px system-ui">SI RINGRAZIA</div><div style="white-space:pre-wrap;margin-top:.6em;font-size:clamp(14px,2vw,22px)">${esc(t.ringraziamenti)}</div>` : ''}
    <div style="margin:5em 0 0;font:12px system-ui;color:#5c5670">${esc(FIRMA.testo)}</div></div>
    <div style="position:absolute;right:12px;bottom:10px;font:12px system-ui;color:#5c5670">tocca per uscire · ↑↓ velocità</div>`;
  document.body.appendChild(ov);
  ov.requestFullscreen?.().catch(() => {});
  const el = ov.querySelector('#scorre'); let y = innerHeight, vel = 0.9, fine = false, ult = performance.now();
  const giro = (t0) => { if (fine) return; const dt = Math.min(50, t0 - ult); ult = t0; y -= vel * dt / 16; if (y < -el.offsetHeight) y = innerHeight; el.style.transform = `translateY(${y - innerHeight}px)`; requestAnimationFrame(giro); };
  requestAnimationFrame(giro);
  const esci = () => { fine = true; ov.remove(); document.fullscreenElement && document.exitFullscreen?.(); removeEventListener('keydown', tasti); };
  const tasti = (e) => { if (e.key === 'Escape') esci(); if (e.key === 'ArrowUp') vel = Math.min(5, vel + 0.3); if (e.key === 'ArrowDown') vel = Math.max(0.2, vel - 0.3); };
  ov.onclick = esci; addEventListener('keydown', tasti);
}

// ----------------------------------------------------------------- locandina
const FONT = { serif: 'Georgia, "Times New Roman", serif', sans: 'system-ui, "Segoe UI", Arial, sans-serif', impatto: 'Impact, "Arial Black", sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', macchina: '"Courier New", Courier, monospace' };

function testiPredefiniti() {
  return [
    { id: 't', tipo: 'titolo', x: 0.5, y: 0.06, w: 0.9, size: 0.072, colore: '#f0b030', font: 'elegante', peso: '700', allinea: 'center', ombra: true, maiuscolo: true, interlinea: 1.05 },
    { id: 's', tipo: 'sottotitolo', x: 0.5, y: 0.235, w: 0.85, size: 0.032, colore: '#ffffff', font: 'serif', peso: '400', allinea: 'center', ombra: true, maiuscolo: false, interlinea: 1.2 },
    { id: 'c', tipo: 'crediti', x: 0.5, y: 0.74, w: 0.86, size: 0.019, colore: '#ffffff', font: 'sans', peso: '400', allinea: 'center', ombra: true, maiuscolo: false, interlinea: 1.35 },
    { id: 'i', tipo: 'info', x: 0.5, y: 0.92, w: 0.9, size: 0.028, colore: '#f0b030', font: 'sans', peso: '700', allinea: 'center', ombra: true, maiuscolo: true, interlinea: 1.2 },
  ];
}
function testoDi(t, doc) {
  const pr = doc.produzione, tc = titoliDiCoda(doc);
  if (t.tipo === 'titolo') return pr.titolo || doc.titolo;
  if (t.tipo === 'sottotitolo') return pr.sottotitolo || '';
  if (t.tipo === 'crediti') return [tc.cast.map((c) => c.nomi).filter((x, i, a) => a.indexOf(x) === i).join(' · '), ...tc.troupe.map((c) => `${c.ruolo}: ${c.nomi}`)].filter(Boolean).join('\n');
  if (t.tipo === 'info') return [pr.compagnia, pr.date, pr.luogo].filter(Boolean).join(' · ');
  return t.testo || '';
}
function righeTesto(ctx, testo, larg) {
  const out = [];
  for (const par of testo.split('\n')) {
    const parole = par.split(/\s+/); let r = '';
    for (const p of parole) { const prova = r ? r + ' ' + p : p; if (ctx.measureText(prova).width > larg && r) { out.push(r); r = p; } else r = prova; }
    out.push(r);
  }
  return out;
}
export function disegnaLocandina(ctx, img, testi, W, H, doc, sel) {
  ctx.clearRect(0, 0, W, H);
  if (img) ctx.drawImage(img, 0, 0, W, H);
  else { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a2150'); g.addColorStop(1, '#0e0b1e'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  const scatole = [];
  for (const t of testi) {
    let testo = testoDi(t, doc); if (t.maiuscolo) testo = testo.toUpperCase();
    const px = t.size * H; ctx.font = `${t.peso} ${px}px ${FONT[t.font] || FONT.serif}`; ctx.textAlign = t.allinea; ctx.textBaseline = 'top';
    const larg = t.w * W, righe = righeTesto(ctx, testo, larg), lh = px * t.interlinea;
    ctx.fillStyle = t.colore;
    if (t.ombra) { ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06; }
    righe.forEach((r, i) => ctx.fillText(r, t.x * W, t.y * H + i * lh));
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const x0 = t.allinea === 'center' ? t.x * W - larg / 2 : t.allinea === 'right' ? t.x * W - larg : t.x * W;
    const box = { id: t.id, x: x0, y: t.y * H, w: larg, h: righe.length * lh };
    scatole.push(box);
    if (sel === t.id) { ctx.save(); ctx.strokeStyle = '#6a8cff'; ctx.setLineDash([8, 6]); ctx.lineWidth = Math.max(2, W / 400); ctx.strokeRect(box.x, box.y, box.w, box.h); ctx.restore(); }
  }
  return scatole;
}

async function locandina() {
  const doc = A.doc, l = doc.produzione.locandina, R = A.regia;
  let testi = l.testi?.length ? JSON.parse(JSON.stringify(l.testi)) : testiPredefiniti();
  let img = null, sel = testi[0]?.id, scatole = [];
  const W0 = l.w || 1240, H0 = l.h || 1754;
  const carica = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  img = await carica(await A.store.urlImmagine(l.immagine).catch(() => null));
  let W = img?.naturalWidth || W0, H = img?.naturalHeight || H0;
  const controlli = (t) => !t ? '' : `
    <div class="riga"><label class="campo" style="margin:0">Testo selezionato: <b>${{ titolo: 'Titolo', sottotitolo: 'Sottotitolo', crediti: 'Crediti', info: 'Compagnia, date, luogo', libero: 'Testo libero' }[t.tipo]}</b></label></div>
    ${t.tipo === 'libero' ? `<textarea id="lt" rows="2">${esc(t.testo || '')}</textarea>` : '<p class="nota-dim" style="margin:2px 0">Il testo arriva da Titolo e crediti.</p>'}
    <div class="riga"><label>Dimensione <input type="range" id="ls" min="0.008" max="0.16" step="0.001" value="${t.size}"></label><label>Larghezza <input type="range" id="lw" min="0.2" max="1" step="0.01" value="${t.w}"></label></div>
    <div class="riga"><input type="color" id="lc" value="${t.colore}" style="width:46px;height:34px;padding:0;border-radius:8px">
      <select id="lf" style="width:auto">${Object.keys(FONT).map((f) => `<option ${f === t.font ? 'selected' : ''}>${f}</option>`).join('')}</select>
      <select id="lp" style="width:auto">${['300', '400', '700', '900'].map((p) => `<option ${p === t.peso ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <select id="la" style="width:auto">${[['left', '⟸'], ['center', '≡'], ['right', '⟹']].map(([a, s]) => `<option value="${a}" ${a === t.allinea ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label class="toggle"><input type="checkbox" id="lo" ${t.ombra ? 'checked' : ''}> ombra</label><label class="toggle"><input type="checkbox" id="lm" ${t.maiuscolo ? 'checked' : ''}> MAIUSCOLO</label>
      <button class="btn piccolo rosso" id="ldel">Togli</button></div>`;
  await finestra({
    titolo: '🖼 Locandina', larga: true,
    html: `<div class="riga" style="margin-bottom:8px">${R ? '<button class="btn" id="lImg">📷 Carica grafica</button><button class="btn" id="lAdd">＋ Testo libero</button><button class="btn" id="lReset">Ripristina impaginazione</button>' : ''}<button class="btn" id="lPng">⬇ PNG</button></div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px"><canvas id="lc0" style="width:100%;max-height:60dvh;object-fit:contain;touch-action:none;border-radius:8px;background:#000"></canvas><div id="lCtrl"></div></div>
      <p class="nota-dim">${R ? 'Trascina i testi con il dito o il mouse. Tocca un testo per cambiarne dimensione, colore e carattere.' : 'Solo la regia può modificare la locandina.'}</p>`,
    pulsanti: R ? [{ testo: 'Chiudi', valore: null }, { testo: 'Salva impaginazione', classe: 'oro', valore: async () => { await esegui([{ op: 'locandina.modifica', testi }]); toast('Locandina salvata'); return true; } }] : [{ testo: 'Chiudi', valore: null }],
    onApri: (d) => {
      const cv = d.querySelector('#lc0'), ctx = cv.getContext('2d');
      const scala = () => { const k = Math.min(1, 1400 / Math.max(W, H)); cv.width = Math.round(W * k); cv.height = Math.round(H * k); };
      const ridisegna = () => { scatole = disegnaLocandina(ctx, img, testi, cv.width, cv.height, doc, R ? sel : null); };
      const pannello = () => {
        const t = testi.find((x) => x.id === sel); d.querySelector('#lCtrl').innerHTML = R ? controlli(t) : '';
        if (!t || !R) return;
        const lega = (id, k, num) => { const el = d.querySelector(id); if (!el) return; el.oninput = el.onchange = () => { t[k] = el.type === 'checkbox' ? el.checked : num ? +el.value : el.value; ridisegna(); }; };
        lega('#lt', 'testo'); lega('#ls', 'size', 1); lega('#lw', 'w', 1); lega('#lc', 'colore'); lega('#lf', 'font'); lega('#lp', 'peso'); lega('#la', 'allinea'); lega('#lo', 'ombra'); lega('#lm', 'maiuscolo');
        d.querySelector('#ldel').onclick = () => { testi = testi.filter((x) => x !== t); sel = testi[0]?.id; pannello(); ridisegna(); };
      };
      scala(); ridisegna(); pannello();
      // trascinamento
      let presa = null;
      const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
      cv.onpointerdown = (e) => {
        if (!R) return; const p = pt(e);
        const box = [...scatole].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
        if (!box) return; sel = box.id; const t = testi.find((x) => x.id === sel);
        presa = { t, dx: p.x / cv.width - t.x, dy: p.y / cv.height - t.y }; cv.setPointerCapture(e.pointerId); pannello(); ridisegna();
      };
      cv.onpointermove = (e) => { if (!presa) return; const p = pt(e); presa.t.x = Math.round((p.x / cv.width - presa.dx) * 1000) / 1000; presa.t.y = Math.round((p.y / cv.height - presa.dy) * 1000) / 1000; ridisegna(); };
      cv.onpointerup = () => (presa = null);
      d.querySelector('#lAdd') && (d.querySelector('#lAdd').onclick = () => { const id = 'l' + Date.now().toString(36); testi.push({ id, tipo: 'libero', testo: 'Testo', x: 0.5, y: 0.5, w: 0.7, size: 0.04, colore: '#ffffff', font: 'serif', peso: '700', allinea: 'center', ombra: true, maiuscolo: false, interlinea: 1.2 }); sel = id; pannello(); ridisegna(); });
      d.querySelector('#lReset') && (d.querySelector('#lReset').onclick = () => { testi = testiPredefiniti(); sel = 't'; pannello(); ridisegna(); });
      d.querySelector('#lPng').onclick = () => {
        const off = document.createElement('canvas'); off.width = W; off.height = H;
        disegnaLocandina(off.getContext('2d'), img, testi, W, H, doc, null);
        off.toBlob((b) => scarica(nomeFile(doc.produzione.titolo || doc.titolo) + ' - locandina.png', b), 'image/png');
      };
      d.querySelector('#lImg') && (d.querySelector('#lImg').onclick = async () => {
        const f = await leggiFile('image/*', false); if (!f) return;
        const i0 = await carica(f.dati); if (!i0) return toast('Immagine non leggibile', true);
        const k = Math.min(1, 2400 / Math.max(i0.naturalWidth, i0.naturalHeight));
        const c2 = document.createElement('canvas'); c2.width = Math.round(i0.naturalWidth * k); c2.height = Math.round(i0.naturalHeight * k);
        c2.getContext('2d').drawImage(i0, 0, 0, c2.width, c2.height);
        const url = c2.toDataURL('image/jpeg', 0.88);
        try {
          toast('Carico la grafica…');
          const percorso = await A.store.caricaImmagine('locandina-' + Date.now().toString(36) + '.jpg', url.split(',')[1]);
          await esegui([{ op: 'locandina.modifica', immagine: percorso, w: c2.width, h: c2.height }]);
          img = await carica(url); W = c2.width; H = c2.height; scala(); ridisegna(); toast('Grafica caricata ✓');
        } catch (e) { toast(e.message, true); }
      });
    },
  });
}
