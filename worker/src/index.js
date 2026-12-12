// AiutoRegistApp — "portinaio" (Cloudflare Worker)
// (c) GPverse — Paolo Galimberti
//
// - accessi: chi entra chiede l'accesso, riceve un codice a 6 cifre, l'admin lo inserisce e sceglie il ruolo
// - sessioni e utenti in Workers KV
// - il copione è un file JSON in un repo GitHub PRIVATO: ogni salvataggio è un commit (storico gratis)
// - le operazioni sul copione sono applicate qui con lo stesso modello dell'app (js/model.js)

import { applica, normalizza, nuovoCopione, ErroreOp, RUOLI } from '../../js/model.js';
import { VERSIONE } from '../../js/versione.js';

const FIRMA = 'GPverse — Paolo Galimberti · AiutoRegistApp';
const DURATA_RICHIESTA = 30 * 60;          // secondi: il codice vale 30 minuti
const DURATA_SESSIONE = 180 * 24 * 3600;   // 180 giorni, poi si rifà l'accesso

// ---------------------------------------------------------------- utilità
const enc = new TextEncoder();
const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
const hexb = (a) => [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hexb(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
const codice6 = () => String(100000 + (new DataView(rnd(4).buffer).getUint32(0) % 900000));
const ora = () => new Date().toISOString();
const pulisci = (s, n = 60) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const nomeUtente = (s) => pulisci(s, 40).toLowerCase().replace(/[^a-z0-9._-]/g, '');

function b64enc(str) { const b = enc.encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(b64) { const s = atob(b64.replace(/\n/g, '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); }

class Http extends Error { constructor(codice, msg) { super(msg); this.codice = codice; } }

function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const ok = (env.ORIGINI || '').split(',').map((x) => x.trim()).filter(Boolean);
  const vale = ok.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {
    'Access-Control-Allow-Origin': vale ? o : (ok[0] || '*'),
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400', Vary: 'Origin',
  };
}
const json = (dati, codice, h) => new Response(JSON.stringify(dati), { status: codice || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-GPverse': 'GPverse - Paolo Galimberti - AiutoRegistApp', ...h } });

// ---------------------------------------------------------------- GitHub (repo dati privato)
async function gh(env, metodo, percorso, corpo, accept) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}${percorso}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: accept || 'application/vnd.github+json', 'User-Agent': 'AiutoRegistApp-GPverse', 'X-GitHub-Api-Version': '2022-11-28', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return r;
}
const percorsoFile = (env) => `/contents/${(env.PERCORSO || 'copione.json').split('/').map(encodeURIComponent).join('/')}`;
const ramo = (env) => env.GITHUB_BRANCH || 'main';

async function leggiCopione(env, rif) {
  const ref = rif && /^[0-9a-f]{7,40}$/i.test(rif) ? rif : ramo(env);
  const r = await gh(env, 'GET', `${percorsoFile(env)}?ref=${ref}`);
  if (r.status === 404) return { doc: nuovoCopione('Nuovo copione'), sha: null };
  if (!r.ok) throw new Http(502, `GitHub non risponde (${r.status}): controlla token e repo dati`);
  const meta = await r.json();
  let testo;
  if (meta.content && meta.encoding === 'base64') testo = b64dec(meta.content);
  else { // file oltre 1 MB: si scarica grezzo
    const r2 = await gh(env, 'GET', `${percorsoFile(env)}?ref=${ref}`, null, 'application/vnd.github.raw+json');
    if (!r2.ok) throw new Http(502, 'GitHub: lettura del copione fallita');
    testo = await r2.text();
  }
  return { doc: normalizza(JSON.parse(testo)), sha: meta.sha };
}

async function scriviCopione(env, doc, sha, messaggio, autore) {
  const corpo = { message: messaggio, content: b64enc(JSON.stringify(doc, null, 1)), branch: ramo(env), committer: { name: `AiutoRegistApp (${autore})`, email: 'aiutoregistapp@gpverse.local' } };
  if (sha) corpo.sha = sha;
  const r = await gh(env, 'PUT', percorsoFile(env), corpo);
  if (r.status === 409 || r.status === 422) return null; // qualcun altro ha salvato nel frattempo
  if (!r.ok) throw new Http(502, `GitHub: salvataggio fallito (${r.status})`);
  return (await r.json()).content.sha;
}

// ---------------------------------------------------------------- sessioni e utenti
async function chiSei(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) throw new Http(401, 'Accesso necessario');
  const s = await env.KV.get('sess:' + await sha256(t), 'json');
  if (!s) throw new Http(401, 'Sessione scaduta o revocata: chiedi di nuovo l\'accesso');
  const u = await env.KV.get('ut:' + s.utente, 'json');
  if (!u || u.revocato) throw new Http(401, 'Accesso revocato');
  return { utente: s.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [] };
}
const soloAdmin = (io) => { if (io.ruolo !== 'admin') throw new Http(403, 'Solo l\'admin può farlo'); };

async function creaSessione(env, utente) {
  const token = hexb(rnd(32)); const h = await sha256(token);
  await env.KV.put('sess:' + h, JSON.stringify({ utente, ts: ora() }), { expirationTtl: DURATA_SESSIONE });
  const u = await env.KV.get('ut:' + utente, 'json');
  u.sessioni = [...(u.sessioni || []).slice(-9), h]; u.ultimoAccesso = ora();
  await env.KV.put('ut:' + utente, JSON.stringify(u));
  return token;
}

async function limite(env, chiave, max, finestra) {
  const k = 'lim:' + chiave; const n = Number(await env.KV.get(k)) || 0;
  if (n >= max) throw new Http(429, 'Troppe richieste, riprova più tardi');
  await env.KV.put(k, String(n + 1), { expirationTtl: finestra });
}

// ---------------------------------------------------------------- rotte
const ROTTE = {
  'GET /api/info': async (req, env) => ({ app: 'AiutoRegistApp', versione: VERSIONE, firma: FIRMA, ruoli: RUOLI, configurato: !!(env.GITHUB_TOKEN && env.GITHUB_REPO && env.KV) }),

  // 1) chi vuole entrare chiede l'accesso
  'POST /api/accesso/richiesta': async (req, env, corpo) => {
    await limite(env, 'rich:' + (req.headers.get('CF-Connecting-IP') || 'x'), 10, 3600);
    const utente = nomeUtente(corpo.utente), nome = pulisci(corpo.nome) || utente;
    if (utente.length < 2) throw new Http(400, 'Scegli un nome utente (almeno 2 lettere, senza spazi)');
    const esiste = await env.KV.get('ut:' + utente, 'json');
    // l'admin entra con la sua chiave segreta (impostata con wrangler secret put ADMIN_CHIAVE)
    if (utente === nomeUtente(env.ADMIN_UTENTE)) {
      if (!env.ADMIN_CHIAVE || corpo.chiaveAdmin !== env.ADMIN_CHIAVE) throw new Http(403, 'Per l\'admin serve la chiave segreta');
      await env.KV.put('ut:' + utente, JSON.stringify({ ...(esiste || {}), utente, nome, ruolo: 'admin', revocato: false, creato: esiste?.creato || ora() }));
      return { approvato: true, token: await creaSessione(env, utente), utente, nome, ruolo: 'admin' };
    }
    if (esiste && !esiste.revocato && esiste.nome && nome.toLowerCase() !== esiste.nome.toLowerCase()) {
      // stesso nome utente ma persona diversa? l'admin vedrà la richiesta e deciderà
    }
    let codice; for (let i = 0; i < 5; i++) { codice = codice6(); if (!(await env.KV.get('cod:' + codice))) break; }
    const id = hexb(rnd(12)), segreto = hexb(rnd(24));
    const r = { id, segretoH: await sha256(segreto), codice, utente, nome, ts: ora(), stato: 'attesa', ruoloPrima: esiste?.ruolo || null };
    await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    await env.KV.put('cod:' + codice, id, { expirationTtl: DURATA_RICHIESTA });
    return { id, segreto, codice, scade: DURATA_RICHIESTA };
  },

  // 2) il telefono di chi aspetta controlla se l'admin ha approvato
  'POST /api/accesso/stato': async (req, env, corpo) => {
    const r = await env.KV.get('rich:' + corpo.id, 'json');
    if (!r || r.segretoH !== await sha256(String(corpo.segreto || ''))) return { stato: 'scaduta' };
    if (r.stato === 'rifiutata') { await env.KV.delete('rich:' + r.id); return { stato: 'rifiutata' }; }
    if (r.stato !== 'approvata') return { stato: 'attesa', codice: r.codice };
    await env.KV.delete('rich:' + r.id); await env.KV.delete('cod:' + r.codice);
    const u = await env.KV.get('ut:' + r.utente, 'json');
    return { stato: 'approvata', token: await creaSessione(env, r.utente), utente: r.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [] };
  },

  'GET /api/io': async (req, env) => chiSei(req, env),
  'POST /api/esci': async (req, env) => {
    const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (t) await env.KV.delete('sess:' + await sha256(t)); return { ok: true };
  },

  // 3) pannello admin
  'GET /api/admin/richieste': async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const l = await env.KV.list({ prefix: 'rich:' }); const out = [];
    for (const k of l.keys) { const r = await env.KV.get(k.name, 'json'); if (r && r.stato === 'attesa') out.push({ codice: r.codice, utente: r.utente, nome: r.nome, ts: r.ts, ruoloPrima: r.ruoloPrima }); }
    return out.sort((a, b) => a.ts.localeCompare(b.ts));
  },
  'POST /api/admin/approva': async (req, env, c) => {
    soloAdmin(await chiSei(req, env));
    if (!RUOLI[c.ruolo]) throw new Http(400, 'Ruolo non valido');
    const id = await env.KV.get('cod:' + String(c.codice || '').trim());
    const r = id && await env.KV.get('rich:' + id, 'json');
    if (!r || r.stato !== 'attesa') throw new Http(404, 'Codice non trovato o scaduto');
    const u = (await env.KV.get('ut:' + r.utente, 'json')) || { utente: r.utente, creato: ora() };
    Object.assign(u, { nome: r.nome, ruolo: c.ruolo, pers: Array.isArray(c.pers) ? c.pers.slice(0, 10) : (u.pers || []), revocato: false, approvatoDa: 'admin', approvato: ora() });
    await env.KV.put('ut:' + r.utente, JSON.stringify(u));
    r.stato = 'approvata'; await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    return { ok: true, utente: u.utente, nome: u.nome, ruolo: u.ruolo };
  },
  'POST /api/admin/rifiuta': async (req, env, c) => {
    soloAdmin(await chiSei(req, env));
    const id = await env.KV.get('cod:' + String(c.codice || '').trim()); const r = id && await env.KV.get('rich:' + id, 'json');
    if (!r) throw new Http(404, 'Codice non trovato o scaduto');
    r.stato = 'rifiutata'; await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: 600 }); await env.KV.delete('cod:' + r.codice);
    return { ok: true };
  },
  'GET /api/admin/utenti': async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const l = await env.KV.list({ prefix: 'ut:' }); const out = [];
    for (const k of l.keys) { const u = await env.KV.get(k.name, 'json'); if (u) out.push({ utente: u.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [], revocato: !!u.revocato, ultimoAccesso: u.ultimoAccesso || null, dispositivi: (u.sessioni || []).length }); }
    return out.sort((a, b) => a.nome.localeCompare(b.nome));
  },
  'POST /api/admin/utente': async (req, env, c) => {
    const io = await chiSei(req, env); soloAdmin(io);
    const u = await env.KV.get('ut:' + nomeUtente(c.utente), 'json'); if (!u) throw new Http(404, 'Utente non trovato');
    if (u.utente === io.utente && (c.revoca || (c.ruolo && c.ruolo !== 'admin'))) throw new Http(400, 'Non puoi togliere l\'accesso a te stesso');
    if (c.ruolo) { if (!RUOLI[c.ruolo]) throw new Http(400, 'Ruolo non valido'); u.ruolo = c.ruolo; }
    if (Array.isArray(c.pers)) u.pers = c.pers.slice(0, 10);
    if (c.nome) u.nome = pulisci(c.nome);
    if (c.revoca) { u.revocato = true; for (const h of u.sessioni || []) await env.KV.delete('sess:' + h); u.sessioni = []; }
    await env.KV.put('ut:' + u.utente, JSON.stringify(u));
    return { ok: true };
  },

  // 4) il copione
  'GET /api/copione': async (req, env) => { await chiSei(req, env); return leggiCopione(env, new URL(req.url).searchParams.get('rif')); },
  'GET /api/versione': async (req, env) => {
    await chiSei(req, env);
    const r = await gh(env, 'GET', `${percorsoFile(env)}?ref=${ramo(env)}`);
    if (r.status === 404) return { sha: null };
    if (!r.ok) throw new Http(502, 'GitHub non risponde');
    return { sha: (await r.json()).sha };
  },
  'POST /api/op': async (req, env, c) => {
    const io = await chiSei(req, env);
    const ops = Array.isArray(c.ops) ? c.ops : [];
    if (!ops.length || ops.length > 200) throw new Http(400, 'Nessuna operazione (o troppe)');
    for (let tentativo = 0; tentativo < 4; tentativo++) {
      const { doc, sha } = await leggiCopione(env);
      const ctx = { utente: io.nome || io.utente, ruolo: io.ruolo, ora: ora() };
      const ris = applica(doc, ops.map((o) => ({ ...o })), ctx);
      const msg = `${ctx.utente}: ${ris.voci[0].desc}${ris.voci.length > 1 ? ` (+${ris.voci.length - 1})` : ''}`.slice(0, 200);
      const nuovo = await scriviCopione(env, ris.doc, sha, msg, io.utente);
      if (nuovo) return { shaPrima: sha, sha: nuovo, ctx, voci: ris.voci, ids: ris.ops.map((o) => o._id || null) };
    }
    throw new Http(409, 'Troppi salvataggi contemporanei, riprova');
  },
  // immagini (locandina, foto del palco): nel repo dati, cartella assets/
  'POST /api/asset': async (req, env, c) => {
    const io = await chiSei(req, env); if (!['admin', 'regia'].includes(io.ruolo)) throw new Http(403, 'Solo admin e regia caricano immagini');
    const nome = String(c.nome || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80); if (!/\.(jpe?g|png|webp)$/i.test(nome)) throw new Http(400, 'Formato immagine non valido');
    const dati = String(c.base64 || ''); if (dati.length > 3_800_000) throw new Http(413, 'Immagine troppo grande (max ~2,8 MB)');
    const p = `/contents/assets/${nome}`;
    const vecchio = await gh(env, 'GET', `${p}?ref=${ramo(env)}`);
    const corpo = { message: `${io.nome}: caricata immagine ${nome}`, content: dati, branch: ramo(env), committer: { name: `AiutoRegistApp (${io.utente})`, email: 'aiutoregistapp@gpverse.local' } };
    if (vecchio.ok) corpo.sha = (await vecchio.json()).sha;
    const r = await gh(env, 'PUT', p, corpo); if (!r.ok) throw new Http(502, `GitHub: caricamento fallito (${r.status})`);
    return { percorso: 'assets/' + nome };
  },
  'GET /api/asset': async (req, env) => {
    await chiSei(req, env);
    const nome = String(new URL(req.url).searchParams.get('nome') || '').replace(/^assets\//, '').replace(/[^a-zA-Z0-9._-]/g, '');
    const r = await gh(env, 'GET', `/contents/assets/${nome}?ref=${ramo(env)}`, null, 'application/vnd.github.raw+json');
    if (!r.ok) throw new Http(404, 'Immagine non trovata');
    const tipo = /\.png$/i.test(nome) ? 'image/png' : /\.webp$/i.test(nome) ? 'image/webp' : 'image/jpeg';
    return { __binario: await r.arrayBuffer(), tipo };
  },
  'GET /api/storico': async (req, env) => {
    await chiSei(req, env);
    const r = await gh(env, 'GET', `/commits?path=${encodeURIComponent(env.PERCORSO || 'copione.json')}&sha=${ramo(env)}&per_page=50`);
    if (!r.ok) throw new Http(502, 'GitHub non risponde');
    return (await r.json()).map((c) => ({ commit: c.sha, quando: c.commit.committer.date, messaggio: c.commit.message }));
  },
  'GET /api/storico/pagina': async (req, env) => {
    await chiSei(req, env); const pg = Math.max(1, Math.min(50, Number(new URL(req.url).searchParams.get('n')) || 1));
    const r = await gh(env, 'GET', `/commits?path=${encodeURIComponent(env.PERCORSO || 'copione.json')}&sha=${ramo(env)}&per_page=50&page=${pg}`);
    if (!r.ok) throw new Http(502, 'GitHub non risponde');
    return (await r.json()).map((c) => ({ commit: c.sha, quando: c.commit.committer.date, messaggio: c.commit.message }));
  },
};

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const rotta = ROTTE[`${req.method} ${url.pathname}`];
    if (!rotta) return json({ errore: 'Non trovato' }, 404, h);
    try {
      let corpo = {};
      if (req.method === 'POST') { const t = await req.text(); if (t.length > 4_000_000) throw new Http(413, 'Richiesta troppo grande'); corpo = t ? JSON.parse(t) : {}; }
      const out = await rotta(req, env, corpo);
      if (out && out.__binario) return new Response(out.__binario, { headers: { 'Content-Type': out.tipo, 'Cache-Control': 'private, max-age=3600', ...h } });
      return json(out, 200, h);
    } catch (e) {
      const codice = e instanceof Http || e instanceof ErroreOp ? e.codice : 500;
      return json({ errore: e.message || 'Errore' }, codice, h);
    }
  },
};
