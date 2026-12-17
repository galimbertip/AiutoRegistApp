// AiutoRegistApp — piccoli attrezzi d'interfaccia (finestre, avvisi, testo, differenze, dettatura)
// (c) GPverse — Paolo Galimberti

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// testo di battuta: (azioni) in corsivo, ricerca evidenziata
export function ricco(testo, cerca) {
  let h = esc(testo);
  if (cerca) { const q = esc(cerca).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); h = h.replace(new RegExp(q, 'gi'), (m) => `<mark class="trovato">${m}</mark>`); }
  return h.replace(/\(([^)]*)\)/g, '<i class="p">($1)</i>');
}

export function toast(msg, ko = false, ms = 2600, azione = null) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (ko ? ' ko' : '') + (azione ? ' azione' : '');
  if (azione) { const b = document.createElement('button'); b.type = 'button'; b.textContent = azione.testo; b.onclick = () => { t.className = 'toast'; azione.fn(); }; t.append(b); ms = Math.max(ms, 6000); }
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = 'toast'), ms);
}

export function quando(iso) {
  if (!iso) return ''; const d = new Date(iso);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}
export const dataIt = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.split('-').reverse().join('/') : s || '');
export const giorno = (iso) => new Date(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// finestra: ritorna una Promise con il valore del pulsante premuto (o null)
// pulsanti: [{ testo, valore, classe }] ; onApri(dlg) per collegare eventi
export function finestra({ titolo, html, pulsanti = [{ testo: 'Chiudi', valore: null }], foglio = false, onApri, larga = false }) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    if (foglio) d.className = 'foglio';
    if (larga) d.style.maxWidth = 'min(980px, 98vw)';
    d.innerHTML = `<div class="testa"><h2>${titolo}</h2><button class="btn piccolo" data-x>✕</button></div><div class="corpo">${html}</div>` +
      (pulsanti.length ? `<div class="piede">${pulsanti.map((p, i) => `<button class="btn ${p.classe || ''}" data-i="${i}">${p.testo}</button>`).join('')}</div>` : '');
    document.body.appendChild(d);
    let esito = null;
    const chiudi = (v) => { esito = v; d.close(); };
    d.addEventListener('close', () => { d.remove(); ok(esito); });
    d.querySelector('[data-x]').onclick = () => chiudi(null);
    d.querySelectorAll('[data-i]').forEach((b) => (b.onclick = async () => {
      const p = pulsanti[+b.dataset.i];
      const v = typeof p.valore === 'function' ? await p.valore(d) : p.valore;
      if (v !== undefined) chiudi(v);
    }));
    d.addEventListener('click', (e) => { if (e.target === d) chiudi(null); });
    d.chiudi = chiudi;
    d.showModal();
    onApri?.(d);
  });
}
export const conferma = (titolo, html, si = 'Conferma', classe = 'oro') =>
  finestra({ titolo, html, pulsanti: [{ testo: 'Annulla', valore: false }, { testo: si, valore: true, classe }] });

export function chiediTesto(titolo, valore = '', { multi = false, etichetta = '', segnaposto = '' } = {}) {
  return finestra({
    titolo,
    html: `${etichetta ? `<label class="campo">${etichetta}</label>` : ''}${multi ? `<textarea id="ct" rows="6" placeholder="${esc(segnaposto)}">${esc(valore)}</textarea>` : `<input type="text" id="ct" value="${esc(valore)}" placeholder="${esc(segnaposto)}">`}`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'OK', classe: 'oro', valore: (d) => d.querySelector('#ct').value }],
    onApri: (d) => d.querySelector('#ct').focus(),
  });
}

// differenza parola per parola (LCS), per l'anteprima "il copione diventa così"
export function diffParole(a, b) {
  const A = String(a || '').split(/(\s+)/), B = String(b || '').split(/(\s+)/);
  if (A.length * B.length > 250000) return { prima: `<del>${esc(a)}</del>`, dopo: `<ins>${esc(b)}</ins>` };
  const m = A.length, n = B.length, L = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0, j = 0, p = '', d = '';
  while (i < m && j < n) {
    if (A[i] === B[j]) { p += esc(A[i]); d += esc(B[j]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) p += `<del>${esc(A[i++])}</del>`;
    else d += `<ins>${esc(B[j++])}</ins>`;
  }
  while (i < m) p += `<del>${esc(A[i++])}</del>`;
  while (j < n) d += `<ins>${esc(B[j++])}</ins>`;
  return { prima: p, dopo: d };
}

// dettatura vocale (Chrome/Edge/Safari; su Firefox non c'è)
export function dettaturaDisponibile() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
export function detta(onTesto, onFine) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
  const r = new SR(); r.lang = 'it-IT'; r.interimResults = true; r.continuous = true;
  let finale = '';
  r.onresult = (e) => {
    let provv = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finale += t + ' '; else provv += t; }
    onTesto((finale + provv).trim());
  };
  r.onerror = (e) => { if (e.error !== 'no-speech') toast('Dettatura: ' + e.error, true); };
  r.onend = () => onFine?.(finale.trim());
  r.start();
  return r;
}

export function scarica(nome, dati, tipo = 'application/octet-stream') {
  const blob = dati instanceof Blob ? dati : new Blob([dati], { type: tipo });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

export function leggiFile(accept, comeTesto = true) { // comeTesto: true = testo, false = dataURL, 'buffer' = ArrayBuffer
  return new Promise((ok) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.onchange = () => { const f = i.files[0]; if (!f) return ok(null); const r = new FileReader(); r.onload = () => ok({ nome: f.name, dati: r.result, file: f }); comeTesto === 'buffer' ? r.readAsArrayBuffer(f) : comeTesto ? r.readAsText(f) : r.readAsDataURL(f); };
    i.click();
  });
}

export const nomeFile = (s) => String(s || 'copione').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, ' ') || 'copione';
