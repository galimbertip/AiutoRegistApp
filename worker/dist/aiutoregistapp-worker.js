// js/model.js
var SCHEMA = 1;
var RUOLI = {
  admin: { nome: "Admin", desc: "Tutto, compresi gli accessi" },
  regia: { nome: "Regia", desc: "Modifica copione, ruoli, prove e note" },
  tecnico: { nome: "Tecnico", desc: "Legge tutto, scrive note luci e audio" },
  attore: { nome: "Attore", desc: "Legge tutto, scrive le sue note" },
  lettore: { nome: "Sola lettura", desc: "Legge soltanto" }
};
var TIPI_NOTA = {
  regia: { nome: "Regia", icona: "\u{1F3AC}" },
  movimento: { nome: "Movimento", icona: "\u{1F463}" },
  luci: { nome: "Luci", icona: "\u{1F4A1}" },
  audio: { nome: "Audio", icona: "\u{1F50A}" },
  oggetti: { nome: "Oggetti", icona: "\u{1F9FA}" },
  attore: { nome: "Attore", icona: "\u{1F3AD}" }
};
var NOTE_PER_RUOLO = {
  admin: Object.keys(TIPI_NOTA),
  regia: Object.keys(TIPI_NOTA),
  tecnico: ["luci", "audio", "oggetti"],
  attore: ["attore"],
  lettore: []
};
var ErroreOp = class extends Error {
  constructor(msg, codice = 400) {
    super(msg);
    this.codice = codice;
  }
};
var clona = (x) => typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x));
function nuovoCopione(titolo = "Nuovo copione") {
  return { schema: SCHEMA, titolo, autore: "", adattamento: "", personaggi: [], blocchi: [], note: [], prove: [], provaCorrente: null, registro: [], proposte: [], diario: [], seq: 0 };
}
function produzioneVuota(doc = {}) {
  return {
    titolo: doc.titolo || "",
    sottotitolo: doc.autore ? "di " + doc.autore : "",
    compagnia: "",
    date: "",
    luogo: "",
    troupe: doc.adattamento ? [{ ruolo: "Adattamento e regia", nomi: doc.adattamento }] : [],
    ringraziamenti: "",
    locandina: { immagine: null, w: 0, h: 0, testi: [] }
  };
}
function normalizza(doc) {
  doc.schema ??= SCHEMA;
  doc.personaggi ??= [];
  doc.blocchi ??= [];
  doc.note ??= [];
  doc.prove ??= [];
  doc.registro ??= [];
  doc.proposte ??= [];
  doc.diario ??= [];
  doc.produzione ??= produzioneVuota(doc);
  doc.seq ??= doc.blocchi.length;
  doc.provaCorrente ??= null;
  for (const b of doc.blocchi) if (b.tipo === "quadro") b.presenti ??= [];
  return doc;
}
function nuovoId(doc, pref, o) {
  if (o && o.idProposto && _usati && !_usati.has(o) && /^q[a-z0-9]{6,16}$/.test(o.idProposto)) {
    const id = pref + o.idProposto;
    if (!idEsiste(doc, id)) {
      _usati.add(o);
      return id;
    }
  }
  doc.seq = (doc.seq || 0) + 1;
  return pref + doc.seq.toString(36).padStart(4, "0");
}
var _usati = null;
var COLLEZIONI = ["blocchi", "personaggi", "note", "proposte", "prove", "diario"];
function idEsiste(doc, id) {
  return COLLEZIONI.some((c) => doc[c].some((x) => x.id === id));
}
var slug = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "") || "p";
var indice = (doc, id) => doc.blocchi.findIndex((b) => b.id === id);
var blocco = (doc, id) => doc.blocchi.find((b) => b.id === id);
var personaggio = (doc, id) => doc.personaggi.find((p) => p.id === id);
function serveBlocco(doc, id) {
  const b = blocco(doc, id);
  if (!b) throw new ErroreOp("Blocco non trovato: " + id, 404);
  return b;
}
function servePers(doc, id) {
  const p = personaggio(doc, id);
  if (!p) throw new ErroreOp("Personaggio non trovato: " + id, 404);
  return p;
}
var corto = (s, n = 40) => {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "\u2026" : s;
};
var sigla = (doc, id) => personaggio(doc, id)?.sigla || id;
var OPS_PROPONIBILI = [
  "battuta.modifica",
  "battuta.personaggio",
  "battuta.dividi",
  "battuta.unisci",
  "blocco.sposta",
  "blocco.taglia",
  "blocco.nuovo",
  "quadro.modifica",
  "pers.modifica",
  "pers.accorpa",
  "pers.dividi",
  "nota.aggiungi"
];
function puo(ruolo, op, doc, utente) {
  if (op.op === "copione.importa") return ruolo === "admin";
  if (ruolo === "admin" || ruolo === "regia") return true;
  if (op.op === "proposta.nuova") return ruolo !== "lettore";
  if (op.op === "proposta.ritira") {
    const pr = doc.proposte.find((x) => x.id === op.id);
    return !!pr && pr.chi === utente;
  }
  if (!op.op.startsWith("nota.")) return false;
  const consentiti = NOTE_PER_RUOLO[ruolo] || [];
  if (op.op === "nota.aggiungi") return consentiti.includes(op.tipo);
  const n = doc.note.find((x) => x.id === op.id);
  return !!n && n.chi === utente && consentiti.includes(n.tipo);
}
var OPS = {
  // --- info generali
  "info.modifica"(doc, o) {
    for (const k of ["titolo", "autore", "adattamento"]) if (o[k] !== void 0) doc[k] = String(o[k]);
    return "Modificate le informazioni del copione";
  },
  // --- battute e blocchi
  "blocco.nuovo"(doc, o) {
    const tipi = ["battuta", "didascalia", "descrizione", "quadro", "atto"];
    if (!tipi.includes(o.tipo)) throw new ErroreOp("Tipo di blocco non valido");
    const b = { id: nuovoId(doc, "b", o), tipo: o.tipo };
    if (o.tipo === "battuta") {
      servePers(doc, o.pers);
      b.pers = o.pers;
      b.testo = String(o.testo || "");
    } else if (o.tipo === "didascalia" || o.tipo === "descrizione") b.testo = String(o.testo || "");
    else {
      b.titolo = String(o.titolo || (o.tipo === "atto" ? "NUOVO ATTO" : "NUOVO QUADRO"));
      if (o.tipo === "quadro") b.presenti = [];
    }
    b.nuovo = true;
    const i = o.dopo ? indice(doc, o.dopo) : -1;
    if (o.dopo && i < 0) throw new ErroreOp("Posizione non trovata", 404);
    doc.blocchi.splice(i + 1, 0, b);
    o._id = b.id;
    return o.tipo === "battuta" ? `Aggiunta battuta di ${sigla(doc, b.pers)}: \xAB${corto(b.testo)}\xBB` : o.tipo === "didascalia" || o.tipo === "descrizione" ? `Aggiunta ${o.tipo === "didascalia" ? "indicazione di scena" : "descrizione"}: \xAB${corto(b.testo)}\xBB` : `Aggiunto ${o.tipo} ${b.titolo}`;
  },
  "battuta.modifica"(doc, o) {
    const b = serveBlocco(doc, o.id);
    if (!("testo" in b)) throw new ErroreOp("Questo blocco non ha testo");
    const prima = b.testo;
    b.testo = String(o.testo);
    if (b.tipo !== "quadro" && b.tipo !== "atto") {
      b.originale ??= prima;
    }
    return `Modificata ${b.tipo === "battuta" ? "battuta di " + sigla(doc, b.pers) : b.tipo === "descrizione" ? "descrizione" : "indicazione di scena"}: \xAB${corto(prima)}\xBB \u2192 \xAB${corto(b.testo)}\xBB`;
  },
  "battuta.personaggio"(doc, o) {
    const b = serveBlocco(doc, o.id);
    if (b.tipo !== "battuta") throw new ErroreOp("Non \xE8 una battuta");
    servePers(doc, o.pers);
    const da = b.pers;
    b.pers = o.pers;
    b.persOriginale ??= da;
    return `Battuta \xAB${corto(b.testo)}\xBB passata da ${sigla(doc, da)} a ${sigla(doc, o.pers)}`;
  },
  "battuta.dividi"(doc, o) {
    const b = serveBlocco(doc, o.id);
    if (b.tipo !== "battuta") throw new ErroreOp("Non \xE8 una battuta");
    const pos = Math.max(0, Math.min(b.testo.length, o.pos | 0));
    const a = b.testo.slice(0, pos).trim(), c = b.testo.slice(pos).trim();
    if (!a || !c) throw new ErroreOp("Il punto di divisione deve stare dentro la battuta");
    const pers2 = o.pers2 || b.pers;
    servePers(doc, pers2);
    b.testo = a;
    const nb = { id: nuovoId(doc, "b", o), tipo: "battuta", pers: pers2, testo: c, nuovo: true };
    doc.blocchi.splice(indice(doc, b.id) + 1, 0, nb);
    o._id = nb.id;
    return `Divisa battuta di ${sigla(doc, b.pers)}: seconda parte a ${sigla(doc, pers2)} (\xAB${corto(c)}\xBB)`;
  },
  "battuta.unisci"(doc, o) {
    const i = indice(doc, o.id);
    const b = doc.blocchi[i], c = doc.blocchi[i + 1];
    if (!b || b.tipo !== "battuta" || !c || c.tipo !== "battuta") throw new ErroreOp("Si possono unire solo due battute consecutive");
    b.testo = b.testo + "\n" + c.testo;
    doc.blocchi.splice(i + 1, 1);
    for (const n of doc.note) if (n.blocco === c.id) n.blocco = b.id;
    return `Unite due battute in una di ${sigla(doc, b.pers)} (prima di ${sigla(doc, c.pers)})`;
  },
  "blocco.sposta"(doc, o) {
    const i = indice(doc, o.id);
    if (i < 0) throw new ErroreOp("Blocco non trovato", 404);
    const [b] = doc.blocchi.splice(i, 1);
    const j = o.dopo ? indice(doc, o.dopo) : -1;
    if (o.dopo && j < 0) {
      doc.blocchi.splice(i, 0, b);
      throw new ErroreOp("Posizione non trovata", 404);
    }
    doc.blocchi.splice(j + 1, 0, b);
    return `Spostato ${b.tipo === "battuta" ? "battuta di " + sigla(doc, b.pers) : b.tipo}: \xAB${corto(b.testo || b.titolo)}\xBB`;
  },
  "blocco.taglia"(doc, o) {
    const b = serveBlocco(doc, o.id);
    b.tagliato = !!o.tagliato;
    if (o.motivo) b.motivoTaglio = String(o.motivo);
    const cosa = b.tipo === "battuta" ? "battuta di " + sigla(doc, b.pers) : b.tipo;
    return `${b.tagliato ? "Tagliata" : "Ripristinata"} ${cosa}: \xAB${corto(b.testo || b.titolo)}\xBB`;
  },
  "blocco.elimina"(doc, o) {
    const i = indice(doc, o.id);
    if (i < 0) throw new ErroreOp("Blocco non trovato", 404);
    const [b] = doc.blocchi.splice(i, 1);
    doc.note = doc.note.filter((n) => n.blocco !== b.id);
    return `Eliminato definitivamente ${b.tipo}: \xAB${corto(b.testo || b.titolo)}\xBB`;
  },
  "quadro.modifica"(doc, o) {
    const b = serveBlocco(doc, o.id);
    if (b.tipo !== "quadro" && b.tipo !== "atto") throw new ErroreOp("Non \xE8 un atto o un quadro");
    if (o.titolo !== void 0) b.titolo = String(o.titolo);
    if (o.presenti && b.tipo === "quadro") {
      for (const p of o.presenti) servePers(doc, p);
      b.presenti = [...new Set(o.presenti)];
    }
    return `Modificato ${b.tipo} ${b.titolo}`;
  },
  // --- personaggi
  "pers.nuovo"(doc, o) {
    const s = String(o.sigla || "").trim().toUpperCase();
    if (!s) throw new ErroreOp("Serve una sigla");
    let id = slug(s);
    while (personaggio(doc, id)) id += "x";
    doc.personaggi.push({ id, sigla: s, nome: String(o.nome || s), interprete: String(o.interprete || ""), coro: !!o.coro });
    o._id = id;
    return `Nuovo personaggio ${s}`;
  },
  "pers.modifica"(doc, o) {
    const p = servePers(doc, o.id);
    const prima = { ...p };
    if (o.sigla !== void 0) p.sigla = String(o.sigla).trim().toUpperCase();
    for (const k of ["nome", "interprete"]) if (o[k] !== void 0) p[k] = String(o[k]);
    if (o.coro !== void 0) p.coro = !!o.coro;
    const cambi = [];
    if (prima.sigla !== p.sigla) cambi.push(`sigla ${prima.sigla} \u2192 ${p.sigla}`);
    if (prima.nome !== p.nome) cambi.push(`nome \u2192 ${p.nome}`);
    if (prima.interprete !== p.interprete) cambi.push(`interprete ${prima.interprete || "\u2014"} \u2192 ${p.interprete || "\u2014"}`);
    return `Personaggio ${p.sigla}: ${cambi.join(", ") || "nessun cambiamento"}`;
  },
  "pers.accorpa"(doc, o) {
    const dest = servePers(doc, o.in);
    const da = (o.da || []).filter((x) => x !== o.in).map((x) => servePers(doc, x));
    if (!da.length) throw new ErroreOp("Scegli almeno un personaggio da accorpare");
    const ids = new Set(da.map((p) => p.id));
    let n = 0;
    for (const b of doc.blocchi) {
      if (b.tipo === "battuta" && ids.has(b.pers)) {
        b.persOriginale ??= b.pers;
        b.pers = dest.id;
        n++;
      }
      if (b.tipo === "quadro") b.presenti = [...new Set(b.presenti.map((x) => ids.has(x) ? dest.id : x))];
    }
    doc.personaggi = doc.personaggi.filter((p) => !ids.has(p.id));
    return `Accorpati ${da.map((p) => p.sigla).join(", ")} in ${dest.sigla} (${n} battute)`;
  },
  "pers.dividi"(doc, o) {
    const da = servePers(doc, o.id);
    const nuovo = OPS["pers.nuovo"](doc, { ...o.nuovo, _: 0 }) && doc.personaggi[doc.personaggi.length - 1];
    const sel = new Set(o.battute || []);
    let n = 0;
    for (const b of doc.blocchi) if (b.tipo === "battuta" && sel.has(b.id) && b.pers === da.id) {
      b.persOriginale ??= b.pers;
      b.pers = nuovo.id;
      n++;
    }
    o._id = nuovo.id;
    return `Diviso ${da.sigla}: ${n} battute passate al nuovo personaggio ${nuovo.sigla}`;
  },
  "pers.ordina"(doc, o) {
    const ord = o.ordine || [];
    const pos = new Map(ord.map((id, i) => [id, i]));
    doc.personaggi.sort((a, b) => (pos.get(a.id) ?? 999) - (pos.get(b.id) ?? 999));
    return "Riordinato l'elenco dei personaggi";
  },
  "pers.elimina"(doc, o) {
    const p = servePers(doc, o.id);
    if (doc.blocchi.some((b) => b.tipo === "battuta" && b.pers === p.id)) throw new ErroreOp(`${p.sigla} ha ancora delle battute: accorpalo o riassegnale prima`);
    doc.personaggi = doc.personaggi.filter((x) => x.id !== p.id);
    for (const b of doc.blocchi) if (b.tipo === "quadro") b.presenti = b.presenti.filter((x) => x !== p.id);
    return `Eliminato personaggio ${p.sigla}`;
  },
  // --- note, movimenti, luci, audio
  "nota.aggiungi"(doc, o, ctx) {
    if (!TIPI_NOTA[o.tipo]) throw new ErroreOp("Tipo di nota non valido");
    serveBlocco(doc, o.blocco);
    const testo = String(o.testo || "").trim();
    if (!testo) throw new ErroreOp("La nota \xE8 vuota");
    const n = { id: nuovoId(doc, "n", o), blocco: o.blocco, tipo: o.tipo, testo, chi: ctx.utente, ts: ctx.ora, prova: doc.provaCorrente };
    if (o.pianta) n.pianta = o.pianta;
    doc.note.push(n);
    o._id = n.id;
    return `Nota ${TIPI_NOTA[o.tipo].nome.toLowerCase()} su \xAB${corto(blocco(doc, o.blocco).testo || blocco(doc, o.blocco).titolo, 30)}\xBB: ${corto(testo, 60)}`;
  },
  "nota.modifica"(doc, o) {
    const n = doc.note.find((x) => x.id === o.id);
    if (!n) throw new ErroreOp("Nota non trovata", 404);
    if (o.testo !== void 0) n.testo = String(o.testo);
    if (o.tipo !== void 0 && TIPI_NOTA[o.tipo]) n.tipo = o.tipo;
    if (o.risolta !== void 0) n.risolta = !!o.risolta;
    return `Modificata nota: ${corto(n.testo, 60)}`;
  },
  "nota.elimina"(doc, o) {
    const n = doc.note.find((x) => x.id === o.id);
    if (!n) throw new ErroreOp("Nota non trovata", 404);
    doc.note = doc.note.filter((x) => x.id !== o.id);
    return `Eliminata nota: ${corto(n.testo, 60)}`;
  },
  // --- prove
  "prova.nuova"(doc, o, ctx) {
    const p = { id: nuovoId(doc, "p", o), data: String(o.data || ctx.ora.slice(0, 10)), titolo: String(o.titolo || "Prova"), note: String(o.note || ""), aperta: true };
    for (const x of doc.prove) x.aperta = false;
    doc.prove.push(p);
    doc.provaCorrente = p.id;
    o._id = p.id;
    return `Iniziata prova \xAB${p.titolo}\xBB del ${p.data.split("-").reverse().join("/")}`;
  },
  "prova.modifica"(doc, o) {
    const p = doc.prove.find((x) => x.id === o.id);
    if (!p) throw new ErroreOp("Prova non trovata", 404);
    for (const k of ["data", "titolo", "note"]) if (o[k] !== void 0) p[k] = String(o[k]);
    return `Modificata prova \xAB${p.titolo}\xBB`;
  },
  "prova.chiudi"(doc) {
    const p = doc.prove.find((x) => x.id === doc.provaCorrente);
    if (p) p.aperta = false;
    doc.provaCorrente = null;
    return `Chiusa prova \xAB${p?.titolo || ""}\xBB`;
  },
  "prova.riapri"(doc, o) {
    const p = doc.prove.find((x) => x.id === o.id);
    if (!p) throw new ErroreOp("Prova non trovata", 404);
    for (const x of doc.prove) x.aperta = false;
    p.aperta = true;
    doc.provaCorrente = p.id;
    return `Riaperta prova \xAB${p.titolo}\xBB`;
  },
  // --- appunti e proposte (es. il regista durante la prova): si applicano solo se confermate
  "proposta.nuova"(doc, o, ctx) {
    const ops = Array.isArray(o.ops) ? o.ops : [];
    for (const x of ops) if (!OPS_PROPONIBILI.includes(x?.op)) throw new ErroreOp("Operazione non ammessa in una proposta: " + x?.op);
    const testo = String(o.testo || "").trim();
    if (!testo && !ops.length) throw new ErroreOp("Appunto vuoto");
    if (o.blocco) serveBlocco(doc, o.blocco);
    if (ops.length) applica(doc, ops, { ...ctx, ruolo: "admin" });
    const pr = { id: nuovoId(doc, "x", o), chi: ctx.utente, da: String(o.da || "").slice(0, 60), ts: ctx.ora, prova: doc.provaCorrente, blocco: o.blocco || null, testo, ops, stato: "attesa" };
    doc.proposte.push(pr);
    o._id = pr.id;
    const chi = pr.da ? `${pr.da} (appuntato da ${ctx.utente})` : ctx.utente;
    return ops.length ? `Proposta di ${chi}: ${testo || ops.length + " modifiche"}` : `Appunto di ${chi}: ${corto(testo, 70)}`;
  },
  "proposta.accetta"(doc, o, ctx) {
    const pr = doc.proposte.find((x) => x.id === o.id);
    if (!pr) throw new ErroreOp("Proposta non trovata", 404);
    if (pr.stato !== "attesa") throw new ErroreOp("Proposta gi\xE0 gestita");
    const ops = Array.isArray(o.ops) ? o.ops : pr.ops;
    let desc = [];
    if (ops.length) {
      const ris = applica(doc, ops, { ...ctx, ruolo: "admin" });
      const reg = doc.registro;
      Object.assign(doc, ris.doc);
      doc.registro = reg;
      desc = ris.voci.map((v) => v.desc);
    }
    const pr2 = doc.proposte.find((x) => x.id === o.id);
    Object.assign(pr2, { stato: ops.length ? "accettata" : "fatta", esitoDa: ctx.utente, esitoTs: ctx.ora });
    const chi = pr2.da || pr2.chi;
    return ops.length ? `Confermata proposta di ${chi}${pr2.testo ? " (\xAB" + corto(pr2.testo, 50) + "\xBB)" : ""}: ${desc.join(" \xB7 ")}` : `Appunto di ${chi} segnato come fatto`;
  },
  "proposta.rifiuta"(doc, o, ctx) {
    const pr = doc.proposte.find((x) => x.id === o.id);
    if (!pr) throw new ErroreOp("Proposta non trovata", 404);
    if (pr.stato !== "attesa") throw new ErroreOp("Proposta gi\xE0 gestita");
    Object.assign(pr, { stato: "rifiutata", esitoDa: ctx.utente, esitoTs: ctx.ora, motivo: String(o.motivo || "") });
    return `Lasciato com'era: proposta di ${pr.chi}${pr.testo ? " (\xAB" + corto(pr.testo, 50) + "\xBB)" : ""}`;
  },
  "proposta.ritira"(doc, o) {
    const pr = doc.proposte.find((x) => x.id === o.id);
    if (!pr) throw new ErroreOp("Proposta non trovata", 404);
    if (pr.stato !== "attesa") throw new ErroreOp("Proposta gi\xE0 gestita");
    pr.stato = "ritirata";
    return `Ritirata proposta di ${pr.chi}`;
  },
  // --- diario: memoria della produzione
  "diario.nota"(doc, o, ctx) {
    const testo = String(o.testo || "").trim();
    if (!testo) throw new ErroreOp("Nota di diario vuota");
    const d = { id: nuovoId(doc, "d", o), tipo: "nota", ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, titolo: String(o.titolo || ""), testo };
    doc.diario.push(d);
    o._id = d.id;
    return `Diario: ${corto(d.titolo || testo, 70)}`;
  },
  "diario.versione"(doc, o, ctx) {
    const d = { id: nuovoId(doc, "d", o), tipo: "versione", ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, titolo: String(o.titolo || "Versione"), testo: String(o.testo || ""), rif: o.rif || null };
    doc.diario.push(d);
    o._id = d.id;
    return `Segnata versione \xAB${d.titolo}\xBB`;
  },
  "diario.elimina"(doc, o) {
    const d = doc.diario.find((x) => x.id === o.id);
    if (!d) throw new ErroreOp("Voce non trovata", 404);
    doc.diario = doc.diario.filter((x) => x.id !== o.id);
    return `Eliminata voce di diario \xAB${corto(d.titolo || d.testo, 50)}\xBB`;
  },
  // --- ripristino di una parte da una versione passata
  "blocco.ripristina"(doc, o) {
    const vecchio = o.blocco;
    if (!vecchio?.id || !vecchio.tipo) throw new ErroreOp("Blocco da ripristinare non valido");
    if (vecchio.tipo === "battuta" && !personaggio(doc, vecchio.pers)) throw new ErroreOp("Il personaggio di quella battuta non esiste pi\xF9: ricrealo prima");
    const i = indice(doc, vecchio.id);
    if (i >= 0) doc.blocchi[i] = clona(vecchio);
    else {
      const j = o.dopo ? indice(doc, o.dopo) : -1;
      doc.blocchi.splice(j + 1, 0, clona(vecchio));
    }
    return `Ripristinato com'era ${vecchio.tipo === "battuta" ? "battuta di " + sigla(doc, vecchio.pers) : vecchio.tipo}${o.da ? " (da " + o.da + ")" : ""}: \xAB${corto(vecchio.testo || vecchio.titolo)}\xBB`;
  },
  "quadro.ripristina"(doc, o) {
    const q = serveBlocco(doc, o.quadro);
    if (q.tipo !== "quadro") throw new ErroreOp("Non \xE8 un quadro");
    const nuovi = (o.blocchi || []).map(clona);
    for (const b of nuovi) if (b.tipo === "battuta" && !personaggio(doc, b.pers)) throw new ErroreOp(`Manca il personaggio ${b.pers}: ricrealo prima di ripristinare`);
    const i = indice(doc, q.id);
    let j = i + 1;
    while (j < doc.blocchi.length && doc.blocchi[j].tipo !== "quadro" && doc.blocchi[j].tipo !== "atto") j++;
    const tolti = doc.blocchi.splice(i + 1, j - i - 1, ...nuovi);
    if (o.testata) Object.assign(q, { titolo: o.testata.titolo, presenti: o.testata.presenti || q.presenti });
    const restano = new Set(doc.blocchi.map((b) => b.id));
    for (const n of doc.note) if (!restano.has(n.blocco)) n.blocco = q.id;
    return `Ripristinato il ${q.titolo}${o.da ? " com'era in \xAB" + o.da + "\xBB" : ""} (${tolti.length} \u2192 ${nuovi.length} blocchi)`;
  },
  // --- produzione: titolo, titoli di coda, locandina
  "produzione.modifica"(doc, o) {
    const pr = doc.produzione;
    for (const k of ["titolo", "sottotitolo", "compagnia", "date", "luogo", "ringraziamenti"]) if (o[k] !== void 0) pr[k] = String(o[k]);
    if (Array.isArray(o.troupe)) pr.troupe = o.troupe.map((t) => ({ ruolo: String(t.ruolo || "").slice(0, 80), nomi: String(t.nomi || "").slice(0, 300) })).filter((t) => t.ruolo || t.nomi);
    if (o.titolo !== void 0) doc.titolo = pr.titolo || doc.titolo;
    return "Modificati i dati di produzione";
  },
  "locandina.modifica"(doc, o) {
    const l = doc.produzione.locandina;
    if (o.immagine !== void 0) {
      l.immagine = o.immagine ? String(o.immagine) : null;
      l.w = o.w | 0;
      l.h = o.h | 0;
    }
    if (Array.isArray(o.testi)) l.testi = o.testi.slice(0, 20).map((t) => ({
      id: String(t.id || ""),
      tipo: String(t.tipo || "libero"),
      testo: String(t.testo || "").slice(0, 2e3),
      x: +t.x || 0,
      y: +t.y || 0,
      w: +t.w || 0.8,
      size: +t.size || 0.05,
      colore: String(t.colore || "#ffffff"),
      font: String(t.font || "serif"),
      peso: String(t.peso || "700"),
      allinea: ["left", "center", "right"].includes(t.allinea) ? t.allinea : "center",
      ombra: !!t.ombra,
      maiuscolo: !!t.maiuscolo,
      interlinea: +t.interlinea || 1.2
    }));
    return o.immagine !== void 0 ? "Caricata la grafica della locandina" : "Modificata l'impaginazione della locandina";
  },
  // --- annulla una modifica: rimette com'erano le parti toccate, solo se nessuno le ha cambiate nel frattempo
  "modifica.annulla"(doc, o) {
    const conflitto = () => new ErroreOp("Non posso annullare: nel frattempo qualcuno ha modificato la stessa parte del copione", 409);
    const P = o.prima || {}, D = o.dopo || {};
    for (const c of COLLEZIONI) for (const id of Object.keys(D[c] || {})) {
      if (canonico(doc[c].find((x) => x.id === id) || null) !== canonico(D[c][id])) throw conflitto();
    }
    if (o.ordineDopo && impronta(doc.blocchi.map((b) => b.id)) !== o.ordineDopo) throw conflitto();
    if (o.ordinePersDopo && impronta(doc.personaggi.map((p) => p.id)) !== o.ordinePersDopo) throw conflitto();
    for (const k of Object.keys(D.campi || {})) if (canonico(doc[k] ?? null) !== canonico(D.campi[k])) throw conflitto();
    const ordineOra = doc.blocchi.map((b) => b.id);
    for (const c of COLLEZIONI) for (const id of Object.keys(D[c] || {})) {
      const vecchio = P[c]?.[id] ?? null, i = doc[c].findIndex((x) => x.id === id);
      if (!vecchio) {
        if (i >= 0) doc[c].splice(i, 1);
      } else if (i >= 0) doc[c][i] = clona(vecchio);
      else doc[c].push(clona(vecchio));
    }
    if (Array.isArray(o.ordinePrima)) {
      const m = new Map(doc.blocchi.map((b) => [b.id, b]));
      doc.blocchi = o.ordinePrima.map((id) => m.get(id)).filter(Boolean).concat(doc.blocchi.filter((b) => !o.ordinePrima.includes(b.id)));
    }
    if (Array.isArray(o.ordinePersPrima)) {
      const m = new Map(doc.personaggi.map((p) => [p.id, p]));
      doc.personaggi = o.ordinePersPrima.map((id) => m.get(id)).filter(Boolean).concat(doc.personaggi.filter((p) => !o.ordinePersPrima.includes(p.id)));
    }
    for (const k of Object.keys(P.campi || {})) doc[k] = clona(P.campi[k]);
    const restano = new Set(doc.blocchi.map((b) => b.id));
    for (const n of doc.note) if (!restano.has(n.blocco)) {
      const j = ordineOra.indexOf(n.blocco);
      let k = j - 1;
      while (k >= 0 && !restano.has(ordineOra[k])) k--;
      n.blocco = k >= 0 ? ordineOra[k] : doc.blocchi[0]?.id || n.blocco;
    }
    return "Annullato: " + corto(o.desc || "ultima modifica", 80);
  },
  // --- sostituzione completa (import di un copione)
  "copione.importa"(doc, o) {
    const nuovo = normalizza(clona(o.copione));
    const reg = doc.registro;
    for (const k of Object.keys(doc)) delete doc[k];
    Object.assign(doc, nuovo, { registro: reg });
    normalizza(doc);
    return `Importato copione \xAB${doc.titolo}\xBB (${doc.blocchi.length} blocchi)`;
  }
};
var OPERAZIONI = Object.keys(OPS);
function canonico(v) {
  if (v === void 0) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== void 0).sort().map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
}
function impronta(ids) {
  let h = 2166136261;
  for (const ch of ids.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + ":" + ids.length;
}
var MAX_REGISTRO = 5e3;
function applica(docIn, ops, ctx) {
  const prec = _usati;
  _usati = /* @__PURE__ */ new WeakSet();
  try {
    return applicaDentro(docIn, ops, ctx);
  } finally {
    _usati = prec;
  }
}
function applicaDentro(docIn, ops, ctx) {
  const doc = normalizza(clona(docIn));
  const voci = [];
  ctx = { utente: "locale", ruolo: "admin", ora: (/* @__PURE__ */ new Date()).toISOString(), ...ctx };
  for (const o of [].concat(ops)) {
    const fn = OPS[o?.op];
    if (!fn) throw new ErroreOp("Operazione sconosciuta: " + o?.op);
    if (!puo(ctx.ruolo, o, doc, ctx.utente)) throw new ErroreOp("Il tuo ruolo non permette questa modifica", 403);
    const desc = fn(doc, o, ctx);
    const voce = { id: nuovoId(doc, "r"), ts: ctx.ora, chi: ctx.utente, prova: doc.provaCorrente, op: o.op, desc, blocco: o.id || o.blocco || o._id || null };
    doc.registro.push(voce);
    voci.push(voce);
  }
  if (doc.registro.length > MAX_REGISTRO) doc.registro.splice(0, doc.registro.length - MAX_REGISTRO);
  return { doc, voci, ops };
}

// js/versione.js
var VERSIONE = "V.0.1.5";

// worker/src/index.js
var FIRMA = "GPverse \u2014 Paolo Galimberti \xB7 AiutoRegistApp";
var DURATA_RICHIESTA = 30 * 60;
var DURATA_SESSIONE = 180 * 24 * 3600;
var enc = new TextEncoder();
var rnd = (n) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
};
var hexb = (a) => [...a].map((x) => x.toString(16).padStart(2, "0")).join("");
var sha256 = async (s) => hexb(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
var codice6 = () => String(1e5 + new DataView(rnd(4).buffer).getUint32(0) % 9e5);
var ora = () => (/* @__PURE__ */ new Date()).toISOString();
var pulisci = (s, n = 60) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
var nomeUtente = (s) => pulisci(s, 40).toLowerCase().replace(/[^a-z0-9._-]/g, "");
function b64enc(str) {
  const b = enc.encode(str);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
}
function b64dec(b64) {
  const s = atob(b64.replace(/\n/g, ""));
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new TextDecoder().decode(b);
}
var Http = class extends Error {
  constructor(codice, msg) {
    super(msg);
    this.codice = codice;
  }
};
function cors(req, env) {
  const o = req.headers.get("Origin") || "";
  const ok = (env.ORIGINI || "").split(",").map((x) => x.trim()).filter(Boolean);
  const vale = ok.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {
    "Access-Control-Allow-Origin": vale ? o : ok[0] || "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}
var json = (dati, codice, h) => new Response(JSON.stringify(dati), { status: codice || 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-GPverse": "GPverse - Paolo Galimberti - AiutoRegistApp", ...h } });
async function gh(env, metodo, percorso, corpo, accept) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}${percorso}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: accept || "application/vnd.github+json", "User-Agent": "AiutoRegistApp-GPverse", "X-GitHub-Api-Version": "2022-11-28", ...corpo ? { "Content-Type": "application/json" } : {} },
    body: corpo ? JSON.stringify(corpo) : void 0
  });
  return r;
}
var percorsoFile = (env) => `/contents/${(env.PERCORSO || "copione.json").split("/").map(encodeURIComponent).join("/")}`;
var ramo = (env) => env.GITHUB_BRANCH || "main";
async function leggiCopione(env, rif) {
  const ref = rif && /^[0-9a-f]{7,40}$/i.test(rif) ? rif : ramo(env);
  const r = await gh(env, "GET", `${percorsoFile(env)}?ref=${ref}`);
  if (r.status === 404) return { doc: nuovoCopione("Nuovo copione"), sha: null };
  if (!r.ok) throw new Http(502, `GitHub non risponde (${r.status}): controlla token e repo dati`);
  const meta = await r.json();
  let testo;
  if (meta.content && meta.encoding === "base64") testo = b64dec(meta.content);
  else {
    const r2 = await gh(env, "GET", `${percorsoFile(env)}?ref=${ref}`, null, "application/vnd.github.raw+json");
    if (!r2.ok) throw new Http(502, "GitHub: lettura del copione fallita");
    testo = await r2.text();
  }
  return { doc: normalizza(JSON.parse(testo)), sha: meta.sha };
}
async function scriviCopione(env, doc, sha, messaggio, autore) {
  const corpo = { message: messaggio, content: b64enc(JSON.stringify(doc, null, 1)), branch: ramo(env), committer: { name: `AiutoRegistApp (${autore})`, email: "aiutoregistapp@gpverse.local" } };
  if (sha) corpo.sha = sha;
  const r = await gh(env, "PUT", percorsoFile(env), corpo);
  if (r.status === 409 || r.status === 422) return null;
  if (!r.ok) throw new Http(502, `GitHub: salvataggio fallito (${r.status})`);
  return (await r.json()).content.sha;
}
async function chiSei(req, env) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) throw new Http(401, "Accesso necessario");
  const s = await env.KV.get("sess:" + await sha256(t), "json");
  if (!s) throw new Http(401, "Sessione scaduta o revocata: chiedi di nuovo l'accesso");
  const u = await env.KV.get("ut:" + s.utente, "json");
  if (!u || u.revocato) throw new Http(401, "Accesso revocato");
  return { utente: s.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [] };
}
var soloAdmin = (io) => {
  if (io.ruolo !== "admin") throw new Http(403, "Solo l'admin pu\xF2 farlo");
};
async function creaSessione(env, utente) {
  const token = hexb(rnd(32));
  const h = await sha256(token);
  await env.KV.put("sess:" + h, JSON.stringify({ utente, ts: ora() }), { expirationTtl: DURATA_SESSIONE });
  const u = await env.KV.get("ut:" + utente, "json");
  u.sessioni = [...(u.sessioni || []).slice(-9), h];
  u.ultimoAccesso = ora();
  await env.KV.put("ut:" + utente, JSON.stringify(u));
  return token;
}
async function limite(env, chiave, max, finestra) {
  const k = "lim:" + chiave;
  const n = Number(await env.KV.get(k)) || 0;
  if (n >= max) throw new Http(429, "Troppe richieste, riprova pi\xF9 tardi");
  await env.KV.put(k, String(n + 1), { expirationTtl: finestra });
}
var ROTTE = {
  "GET /api/info": async (req, env) => ({ app: "AiutoRegistApp", versione: VERSIONE, firma: FIRMA, ruoli: RUOLI, configurato: !!(env.GITHUB_TOKEN && env.GITHUB_REPO && env.KV) }),
  // 1) chi vuole entrare chiede l'accesso
  "POST /api/accesso/richiesta": async (req, env, corpo) => {
    await limite(env, "rich:" + (req.headers.get("CF-Connecting-IP") || "x"), 10, 3600);
    const utente = nomeUtente(corpo.utente), nome = pulisci(corpo.nome) || utente;
    if (utente.length < 2) throw new Http(400, "Scegli un nome utente (almeno 2 lettere, senza spazi)");
    const esiste = await env.KV.get("ut:" + utente, "json");
    if (utente === nomeUtente(env.ADMIN_UTENTE)) {
      if (!env.ADMIN_CHIAVE || corpo.chiaveAdmin !== env.ADMIN_CHIAVE) throw new Http(403, "Per l'admin serve la chiave segreta");
      await env.KV.put("ut:" + utente, JSON.stringify({ ...esiste || {}, utente, nome, ruolo: "admin", revocato: false, creato: esiste?.creato || ora() }));
      return { approvato: true, token: await creaSessione(env, utente), utente, nome, ruolo: "admin" };
    }
    if (esiste && !esiste.revocato && esiste.nome && nome.toLowerCase() !== esiste.nome.toLowerCase()) {
    }
    let codice;
    for (let i = 0; i < 5; i++) {
      codice = codice6();
      if (!await env.KV.get("cod:" + codice)) break;
    }
    const id = hexb(rnd(12)), segreto = hexb(rnd(24));
    const r = { id, segretoH: await sha256(segreto), codice, utente, nome, ts: ora(), stato: "attesa", ruoloPrima: esiste?.ruolo || null };
    await env.KV.put("rich:" + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    await env.KV.put("cod:" + codice, id, { expirationTtl: DURATA_RICHIESTA });
    return { id, segreto, codice, scade: DURATA_RICHIESTA };
  },
  // 2) il telefono di chi aspetta controlla se l'admin ha approvato
  "POST /api/accesso/stato": async (req, env, corpo) => {
    const r = await env.KV.get("rich:" + corpo.id, "json");
    if (!r || r.segretoH !== await sha256(String(corpo.segreto || ""))) return { stato: "scaduta" };
    if (r.stato === "rifiutata") {
      await env.KV.delete("rich:" + r.id);
      return { stato: "rifiutata" };
    }
    if (r.stato !== "approvata") return { stato: "attesa", codice: r.codice };
    await env.KV.delete("rich:" + r.id);
    await env.KV.delete("cod:" + r.codice);
    const u = await env.KV.get("ut:" + r.utente, "json");
    return { stato: "approvata", token: await creaSessione(env, r.utente), utente: r.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [] };
  },
  "GET /api/io": async (req, env) => chiSei(req, env),
  "POST /api/esci": async (req, env) => {
    const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (t) await env.KV.delete("sess:" + await sha256(t));
    return { ok: true };
  },
  // 3) pannello admin
  "GET /api/admin/richieste": async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const l = await env.KV.list({ prefix: "rich:" });
    const out = [];
    for (const k of l.keys) {
      const r = await env.KV.get(k.name, "json");
      if (r && r.stato === "attesa") out.push({ codice: r.codice, utente: r.utente, nome: r.nome, ts: r.ts, ruoloPrima: r.ruoloPrima });
    }
    return out.sort((a, b) => a.ts.localeCompare(b.ts));
  },
  "POST /api/admin/approva": async (req, env, c) => {
    soloAdmin(await chiSei(req, env));
    if (!RUOLI[c.ruolo]) throw new Http(400, "Ruolo non valido");
    const id = await env.KV.get("cod:" + String(c.codice || "").trim());
    const r = id && await env.KV.get("rich:" + id, "json");
    if (!r || r.stato !== "attesa") throw new Http(404, "Codice non trovato o scaduto");
    const u = await env.KV.get("ut:" + r.utente, "json") || { utente: r.utente, creato: ora() };
    Object.assign(u, { nome: r.nome, ruolo: c.ruolo, pers: Array.isArray(c.pers) ? c.pers.slice(0, 10) : u.pers || [], revocato: false, approvatoDa: "admin", approvato: ora() });
    await env.KV.put("ut:" + r.utente, JSON.stringify(u));
    r.stato = "approvata";
    await env.KV.put("rich:" + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    return { ok: true, utente: u.utente, nome: u.nome, ruolo: u.ruolo };
  },
  "POST /api/admin/rifiuta": async (req, env, c) => {
    soloAdmin(await chiSei(req, env));
    const id = await env.KV.get("cod:" + String(c.codice || "").trim());
    const r = id && await env.KV.get("rich:" + id, "json");
    if (!r) throw new Http(404, "Codice non trovato o scaduto");
    r.stato = "rifiutata";
    await env.KV.put("rich:" + id, JSON.stringify(r), { expirationTtl: 600 });
    await env.KV.delete("cod:" + r.codice);
    return { ok: true };
  },
  "GET /api/admin/utenti": async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const l = await env.KV.list({ prefix: "ut:" });
    const out = [];
    for (const k of l.keys) {
      const u = await env.KV.get(k.name, "json");
      if (u) out.push({ utente: u.utente, nome: u.nome, ruolo: u.ruolo, pers: u.pers || [], revocato: !!u.revocato, ultimoAccesso: u.ultimoAccesso || null, dispositivi: (u.sessioni || []).length });
    }
    return out.sort((a, b) => a.nome.localeCompare(b.nome));
  },
  "POST /api/admin/utente": async (req, env, c) => {
    const io = await chiSei(req, env);
    soloAdmin(io);
    const u = await env.KV.get("ut:" + nomeUtente(c.utente), "json");
    if (!u) throw new Http(404, "Utente non trovato");
    if (u.utente === io.utente && (c.revoca || c.ruolo && c.ruolo !== "admin")) throw new Http(400, "Non puoi togliere l'accesso a te stesso");
    if (c.ruolo) {
      if (!RUOLI[c.ruolo]) throw new Http(400, "Ruolo non valido");
      u.ruolo = c.ruolo;
    }
    if (Array.isArray(c.pers)) u.pers = c.pers.slice(0, 10);
    if (c.nome) u.nome = pulisci(c.nome);
    if (c.revoca) {
      u.revocato = true;
      for (const h of u.sessioni || []) await env.KV.delete("sess:" + h);
      u.sessioni = [];
    }
    await env.KV.put("ut:" + u.utente, JSON.stringify(u));
    return { ok: true };
  },
  // 4) il copione
  "GET /api/copione": async (req, env) => {
    await chiSei(req, env);
    return leggiCopione(env, new URL(req.url).searchParams.get("rif"));
  },
  "GET /api/versione": async (req, env) => {
    await chiSei(req, env);
    const r = await gh(env, "GET", `${percorsoFile(env)}?ref=${ramo(env)}`);
    if (r.status === 404) return { sha: null };
    if (!r.ok) throw new Http(502, "GitHub non risponde");
    return { sha: (await r.json()).sha };
  },
  "POST /api/op": async (req, env, c) => {
    const io = await chiSei(req, env);
    const ops = Array.isArray(c.ops) ? c.ops : [];
    if (!ops.length || ops.length > 200) throw new Http(400, "Nessuna operazione (o troppe)");
    for (let tentativo = 0; tentativo < 4; tentativo++) {
      const { doc, sha } = await leggiCopione(env);
      const ctx = { utente: io.nome || io.utente, ruolo: io.ruolo, ora: ora() };
      const ris = applica(doc, ops.map((o) => ({ ...o })), ctx);
      const msg = `${ctx.utente}: ${ris.voci[0].desc}${ris.voci.length > 1 ? ` (+${ris.voci.length - 1})` : ""}`.slice(0, 200);
      const nuovo = await scriviCopione(env, ris.doc, sha, msg, io.utente);
      if (nuovo) return { shaPrima: sha, sha: nuovo, ctx, voci: ris.voci, ids: ris.ops.map((o) => o._id || null) };
    }
    throw new Http(503, "Troppi salvataggi contemporanei, riprova");
  },
  // immagini (locandina, foto del palco): nel repo dati, cartella assets/
  "POST /api/asset": async (req, env, c) => {
    const io = await chiSei(req, env);
    if (!["admin", "regia"].includes(io.ruolo)) throw new Http(403, "Solo admin e regia caricano immagini");
    const nome = String(c.nome || "").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 80);
    if (!/\.(jpe?g|png|webp)$/i.test(nome)) throw new Http(400, "Formato immagine non valido");
    const dati = String(c.base64 || "");
    if (dati.length > 38e5) throw new Http(413, "Immagine troppo grande (max ~2,8 MB)");
    const p = `/contents/assets/${nome}`;
    const vecchio = await gh(env, "GET", `${p}?ref=${ramo(env)}`);
    const corpo = { message: `${io.nome}: caricata immagine ${nome}`, content: dati, branch: ramo(env), committer: { name: `AiutoRegistApp (${io.utente})`, email: "aiutoregistapp@gpverse.local" } };
    if (vecchio.ok) corpo.sha = (await vecchio.json()).sha;
    const r = await gh(env, "PUT", p, corpo);
    if (!r.ok) throw new Http(502, `GitHub: caricamento fallito (${r.status})`);
    return { percorso: "assets/" + nome };
  },
  "GET /api/asset": async (req, env) => {
    await chiSei(req, env);
    const nome = String(new URL(req.url).searchParams.get("nome") || "").replace(/^assets\//, "").replace(/[^a-zA-Z0-9._-]/g, "");
    const r = await gh(env, "GET", `/contents/assets/${nome}?ref=${ramo(env)}`, null, "application/vnd.github.raw+json");
    if (!r.ok) throw new Http(404, "Immagine non trovata");
    const tipo = /\.png$/i.test(nome) ? "image/png" : /\.webp$/i.test(nome) ? "image/webp" : "image/jpeg";
    return { __binario: await r.arrayBuffer(), tipo };
  },
  "GET /api/storico": async (req, env) => {
    await chiSei(req, env);
    const r = await gh(env, "GET", `/commits?path=${encodeURIComponent(env.PERCORSO || "copione.json")}&sha=${ramo(env)}&per_page=50`);
    if (!r.ok) throw new Http(502, "GitHub non risponde");
    return (await r.json()).map((c) => ({ commit: c.sha, quando: c.commit.committer.date, messaggio: c.commit.message }));
  },
  "GET /api/storico/pagina": async (req, env) => {
    await chiSei(req, env);
    const pg = Math.max(1, Math.min(50, Number(new URL(req.url).searchParams.get("n")) || 1));
    const r = await gh(env, "GET", `/commits?path=${encodeURIComponent(env.PERCORSO || "copione.json")}&sha=${ramo(env)}&per_page=50&page=${pg}`);
    if (!r.ok) throw new Http(502, "GitHub non risponde");
    return (await r.json()).map((c) => ({ commit: c.sha, quando: c.commit.committer.date, messaggio: c.commit.message }));
  }
};
var index_default = {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const rotta = ROTTE[`${req.method} ${url.pathname}`];
    if (!rotta) return json({ errore: "Non trovato" }, 404, h);
    try {
      let corpo = {};
      if (req.method === "POST") {
        const t = await req.text();
        if (t.length > 4e6) throw new Http(413, "Richiesta troppo grande");
        corpo = t ? JSON.parse(t) : {};
      }
      const out = await rotta(req, env, corpo);
      if (out && out.__binario) return new Response(out.__binario, { headers: { "Content-Type": out.tipo, "Cache-Control": "private, max-age=3600", ...h } });
      return json(out, 200, h);
    } catch (e) {
      const codice = e instanceof Http || e instanceof ErroreOp ? e.codice : 500;
      return json({ errore: e.message || "Errore" }, codice, h);
    }
  }
};
export {
  index_default as default
};
