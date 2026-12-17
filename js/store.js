// AiutoRegistApp — dove vive il copione: server (Worker + repo GitHub privato) o solo questo dispositivo
// (c) GPverse — Paolo Galimberti

import { applica, normalizza, nuovoCopione } from './model.js';

const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('ara.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ara.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('ara.' + k); } catch { /* niente */ } },
};
export { LS };

const clonaOps = (ops) => JSON.parse(JSON.stringify(ops));

export class ErroreRete extends Error { constructor(msg, codice) { super(msg); this.codice = codice; } }

// ---------------------------------------------------------------- server
export class StoreRemoto {
  constructor(url) { this.url = url.replace(/\/+$/, ''); this.sessione = LS.get('sessione'); this.doc = null; this.sha = null; this.tipo = 'remoto'; }
  get io() { return this.sessione; }
  async chiama(metodo, percorso, corpo, conToken = true) {
    let r;
    try {
      r = await fetch(this.url + percorso, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...(conToken && this.sessione?.token ? { Authorization: 'Bearer ' + this.sessione.token } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
    } catch { throw new ErroreRete('Server non raggiungibile: controlla la connessione', 0); }
    let dati = {}; try { dati = await r.json(); } catch { /* niente */ }
    if (r.status === 401 && conToken) { this.sessione = null; LS.del('sessione'); }
    if (!r.ok) throw new ErroreRete(dati.errore || `Errore ${r.status}`, r.status);
    return dati;
  }
  info() { return this.chiama('GET', '/api/info', null, false); }

  // accesso
  async richiediAccesso(utente, nome, chiaveAdmin) {
    const r = await this.chiama('POST', '/api/accesso/richiesta', { utente, nome, chiaveAdmin }, false);
    if (r.approvato) this.salvaSessione(r); else LS.set('richiesta', { ...r, utente, nome });
    return r;
  }
  async controllaRichiesta() {
    const rq = LS.get('richiesta'); if (!rq) return { stato: 'nessuna' };
    const r = await this.chiama('POST', '/api/accesso/stato', { id: rq.id, segreto: rq.segreto }, false);
    if (r.stato === 'approvata') { this.salvaSessione(r); LS.del('richiesta'); }
    if (r.stato === 'scaduta' || r.stato === 'rifiutata') LS.del('richiesta');
    return { ...r, codice: rq.codice };
  }
  salvaSessione(r) { this.sessione = { token: r.token, utente: r.utente, nome: r.nome, ruolo: r.ruolo, pers: r.pers || [] }; LS.set('sessione', this.sessione); }
  async aggiornaIo() { const io = await this.chiama('GET', '/api/io'); this.sessione = { ...this.sessione, ...io }; LS.set('sessione', this.sessione); return io; }
  async esci() { try { await this.chiama('POST', '/api/esci', {}); } catch { /* niente */ } this.sessione = null; LS.del('sessione'); }

  // copione
  // carica = copione del server + le modifiche ancora in coda su questo dispositivo
  async carica() {
    const r = await this.chiama('GET', '/api/copione');
    let doc = normalizza(r.doc);
    for (const v of this.coda()) { try { doc = applica(doc, clonaOps(v.ops), this.ctxLocale()).doc; } catch { /* la scarterà il server all'invio */ } }
    this.doc = doc; this.sha = r.sha; LS.set('cache', { doc: this.doc, sha: this.sha }); return this.doc;
  }
  cache() { const c = LS.get('cache'); if (c) { this.doc = normalizza(c.doc); this.sha = c.sha; } return this.doc; }
  async esegui(ops) {
    if (this.coda().length) return this.accoda(ops); // c'è già roba in attesa: l'ordine va rispettato
    let r;
    try { r = await this.chiama('POST', '/api/op', { ops }); }
    catch (e) { if (e.codice === 0) return this.accoda(ops); throw e; }
    if (this.doc && r.shaPrima === this.sha) { // nessun altro ha salvato: applico qui le stesse operazioni
      this.doc = applica(this.doc, ops, r.ctx).doc; this.sha = r.sha; LS.set('cache', { doc: this.doc, sha: this.sha });
    } else await this.carica();
    return { doc: this.doc, voci: r.voci, ids: r.ids, ctx: r.ctx };
  }
  // ---- modifiche fatte senza rete: restano su questo dispositivo finché il server non risponde
  coda() { return LS.get('coda', []); }
  scartate() { return LS.get('scartate', []); }
  dimenticaScartate() { LS.del('scartate'); }
  ctxLocale() { return { utente: this.sessione?.nome || this.sessione?.utente || 'io', ruolo: this.sessione?.ruolo || 'lettore', ora: new Date().toISOString() }; }
  accoda(ops) {
    const ris = applica(this.doc, ops, this.ctxLocale()); // se non è valida si ferma qui
    const coda = this.coda();
    coda.push({ ops: clonaOps(ops), ts: new Date().toISOString(), desc: ris.voci[0]?.desc || 'modifica' });
    if (!LS.set('coda', coda)) throw new ErroreRete('Memoria del browser piena: non riesco a tenere la modifica in attesa', 507);
    this.doc = ris.doc; LS.set('cache', { doc: this.doc, sha: this.sha });
    return { doc: this.doc, voci: ris.voci, ids: ris.ops.map((o) => o._id || null), inCoda: coda.length };
  }
  // invia la coda in ordine; si ferma al primo problema di rete. Le modifiche che il server rifiuta
  // (es. battuta cancellata da un altro nel frattempo) finiscono tra le "scartate", con il motivo.
  async svuotaCoda() {
    if (this._svuoto || !this.coda().length) return { inviate: 0, scartate: [] };
    this._svuoto = true; let inviate = 0; const scartate = [];
    try {
      for (let v = this.coda()[0]; v; v = this.coda()[0]) {
        try { await this.chiama('POST', '/api/op', { ops: v.ops }); inviate++; }
        catch (e) {
          if (e.codice === 0 || e.codice === 401 || e.codice >= 500) break;
          scartate.push({ ...v, errore: e.message });
        }
        LS.set('coda', this.coda().slice(1));
      }
      if (scartate.length) LS.set('scartate', [...this.scartate(), ...scartate]);
      if (inviate || scartate.length) await this.carica().catch(() => {});
    } finally { this._svuoto = false; }
    return { inviate, scartate };
  }
  async cambiato() { const r = await this.chiama('GET', '/api/versione'); return r.sha !== this.sha; }
  storico(pagina = 1) { return this.chiama('GET', pagina > 1 ? '/api/storico/pagina?n=' + pagina : '/api/storico'); }
  async versioneVecchia(rif) { return normalizza((await this.chiama('GET', '/api/copione?rif=' + encodeURIComponent(rif))).doc); }
  async rifAttuale() { const s = await this.storico(); return s[0]?.commit || null; }
  // immagini
  async caricaImmagine(nome, base64) { return (await this.chiama('POST', '/api/asset', { nome, base64 })).percorso; }
  async urlImmagine(percorso) {
    if (!percorso) return null; if (this._img?.[percorso]) return this._img[percorso];
    const r = await fetch(this.url + '/api/asset?nome=' + encodeURIComponent(percorso), { headers: { Authorization: 'Bearer ' + this.sessione?.token } });
    if (!r.ok) return null; const u = URL.createObjectURL(await r.blob()); (this._img ||= {})[percorso] = u; return u;
  }
  // admin
  richieste() { return this.chiama('GET', '/api/admin/richieste'); }
  approva(codice, ruolo, pers) { return this.chiama('POST', '/api/admin/approva', { codice, ruolo, pers }); }
  rifiuta(codice) { return this.chiama('POST', '/api/admin/rifiuta', { codice }); }
  utenti() { return this.chiama('GET', '/api/admin/utenti'); }
  modificaUtente(dati) { return this.chiama('POST', '/api/admin/utente', dati); }
}

// ---------------------------------------------------------------- solo questo dispositivo
export class StoreLocale {
  constructor() { this.tipo = 'locale'; this.doc = null; const nome = LS.get('nomeLocale', 'Io'); this.sessione = { utente: 'locale', nome, ruolo: 'admin', pers: LS.get('mieiPers', []) }; }
  get io() { return this.sessione; }
  async carica() { this.doc = normalizza(LS.get('copioneLocale') || nuovoCopione('Nuovo copione')); return this.doc; }
  cache() { return this.doc; }
  async esegui(ops) {
    const ctx = { utente: this.sessione.nome, ruolo: 'admin', ora: new Date().toISOString() };
    const ris = applica(this.doc, ops, ctx);
    if (!LS.set('copioneLocale', ris.doc)) throw new ErroreRete('Memoria del browser piena: fai un backup ed elimina il registro vecchio', 507);
    const prima = this.doc;
    this.doc = ris.doc;
    // istantanea dello stato PRECEDENTE (così si può tornare a com'era), al massimo ogni 3 ore o prima dei passaggi chiave
    const chiave = ops.some((o) => ['prova.chiudi', 'prova.nuova', 'copione.importa', 'quadro.ripristina'].includes(o.op));
    if (prima.blocchi.length) this.istantanea('Prima di: ' + (ris.voci[0]?.desc || 'modifiche'), chiave, prima).catch(() => {});
    return { doc: this.doc, voci: ris.voci, ids: ris.ops.map((o) => o._id || null), ctx };
  }
  coda() { return []; }
  scartate() { return []; }
  async svuotaCoda() { return { inviate: 0, scartate: [] }; }
  async cambiato() { return false; }
  async caricaImmagine(nome, base64) { await idbImg('scrivi', { nome: 'assets/' + nome, base64 }); return 'assets/' + nome; }
  async urlImmagine(percorso) { const v = percorso && await idbImg('leggi', percorso); return v ? 'data:image/jpeg;base64,' + v.base64 : null; }
  // istantanee locali in IndexedDB (lo storico del repo qui non c'è)
  async storico() { return (await idb('tutti')).sort((a, b) => b.quando.localeCompare(a.quando)).map(({ commit, quando, messaggio }) => ({ commit, quando, messaggio })); }
  async versioneVecchia(rif) { const v = await idb('leggi', rif); if (!v) throw new ErroreRete('Versione non trovata', 404); return normalizza(v.doc); }
  async rifAttuale() { return (await this.istantanea('Versione segnata', true)).commit; }
  async istantanea(messaggio, forza = false, doc = this.doc) {
    const tutte = await this.storico();
    const ultima = tutte[0];
    if (!forza && ultima && Date.now() - Date.parse(ultima.quando) < 3 * 3600e3) return ultima;
    const v = { commit: 'loc-' + Date.now().toString(36), quando: new Date().toISOString(), messaggio, doc };
    await idb('scrivi', v);
    for (const vecchia of tutte.slice(40)) await idb('cancella', vecchia.commit); // ne tengo 40
    return v;
  }
}

function idbImg(azione, arg) { return idb(azione, arg, 'immagini', 'nome'); }
// mini IndexedDB per le istantanee e le immagini locali
function idb(azione, arg, negozio = 'versioni') {
  return new Promise((ok, ko) => {
    if (typeof indexedDB === 'undefined') return azione === 'tutti' ? ok([]) : ko(new ErroreRete('IndexedDB non disponibile', 0));
    const rq = indexedDB.open('aiutoregistapp', 2);
    rq.onupgradeneeded = () => {
      if (!rq.result.objectStoreNames.contains('versioni')) rq.result.createObjectStore('versioni', { keyPath: 'commit' });
      if (!rq.result.objectStoreNames.contains('immagini')) rq.result.createObjectStore('immagini', { keyPath: 'nome' });
    };
    rq.onerror = () => ko(rq.error);
    rq.onsuccess = () => {
      const tx = rq.result.transaction(negozio, azione === 'tutti' || azione === 'leggi' ? 'readonly' : 'readwrite');
      const st = tx.objectStore(negozio);
      const r = azione === 'tutti' ? st.getAll() : azione === 'leggi' ? st.get(arg) : azione === 'scrivi' ? st.put(arg) : st.delete(arg);
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    };
  });
}

export function creaStore() {
  const url = LS.get('server');
  return url ? new StoreRemoto(url) : new StoreLocale();
}
