// AiutoRegistApp — versione e storia delle versioni (schema V.major.minor.patch)
// (c) GPverse — Paolo Galimberti
// A ogni rilascio aggiornare: VERSIONE, STORIA e CHANGELOG.md
// All'avvio l'app confronta VERSIONE con l'ultima vista sul dispositivo e mostra le novità.

export const VERSIONE = 'V.0.1.5';
export const NOME = 'AiutoRegistApp';
export const MARCHIO = 'GPverse';

export const STORIA = [
  {
    versione: 'V.0.1.5', data: '2026-12-17', titolo: 'Si lavora anche senza rete, e si può annullare',
    novita: [
      'Senza rete le modifiche non si perdono più: restano sul dispositivo (in alto compare ⏳ con il numero) e partono da sole appena torna la connessione',
      'Se nel frattempo qualcuno ha cambiato la stessa battuta, la modifica in attesa non sovrascrive niente: ti avviso e ti dico quale rifare',
      'Nuovo pulsante ↶ in alto (e Ctrl+Z sul PC): annulla l\'ultima modifica, con l\'anteprima di come torna il copione. Non tocca le modifiche fatte da altri nel frattempo',
      'Attori e tecnici possono annullare la propria nota o ritirare la propria proposta',
      'Promemoria backup: ogni 7 giorni in modalità locale, una volta al mese per l\'admin col server',
      'Per l\'admin: avviso quando il server (portinaio) va aggiornato, con la guida',
    ],
  },
  {
    versione: 'V.0.1.4', data: '2026-12-12', titolo: 'Aggiornamenti che arrivano davvero',
    novita: [
      'Il pulsante "Aggiorna ora" scarica di nuovo l\'app saltando la cache del browser (prima sul telefono poteva restare la versione vecchia)',
      'L\'app controlla sempre se ci sono file nuovi e, se sei offline, si apre lo stesso con l\'ultima versione scaricata',
      'In Altro → Info: "forza aggiornamento"',
    ],
  },
  {
    versione: 'V.0.1.3', data: '2026-12-12', titolo: 'Dal dispositivo al server in un tocco',
    novita: [
      'Quando colleghi il server e lì il copione non c\'è ancora, l\'app propone di caricare quello che hai su questo dispositivo',
    ],
  },
  {
    versione: 'V.0.1.2', data: '2026-12-12', titolo: 'Stesso copione su tutti i dispositivi',
    novita: [
      'Server installabile solo dal browser: file unico del Worker da incollare in Cloudflare e guida passo passo (INSTALLA.md)',
      '"Collega un altro dispositivo": un link che collega telefono o tablet allo stesso server',
      'Avviso chiaro quando si lavora in modalità locale (copia solo su questo dispositivo)',
    ],
  },
  {
    versione: 'V.0.1.1', data: '2026-12-12', titolo: 'Import da Word e Google Docs',
    novita: [
      'Importa un copione da Word (.docx), anche scaricato da Google Docs: riconosce ruoli, battute, atti, quadri, "chi c\'è in scena", indicazioni di scena ed elenco personaggi e interpreti',
      'File non riconosciuti (immagini, PDF, ecc.) vengono rifiutati con un messaggio chiaro invece di finire nel copione',
      'Non si importa più un file senza battute',
    ],
  },
  {
    versione: 'V.0.1.0', data: '2026-12-12', titolo: 'Prima versione: il copione di regia',
    novita: [
      'Copione strutturato: ogni battuta è una scheda con personaggio, testo e didascalie, letto da telefono e PC',
      'Modifiche in prova senza rifare l\'impaginazione: modifica, dividi, unisci, sposta, cambia personaggio, taglia e ripristina',
      'Anteprima "il copione diventa così" (prima/dopo) con Conferma / Lascia com\'era',
      'Appunti al volo durante la prova (scritti o dettati), agganciati alla battuta, con "detto da"; proposte di modifica da chi non è della regia',
      'Ruoli: rinomina, accorpa, dividi, cambia interprete; "Chi c\'è in scena" calcolato da solo per ogni quadro',
      'Note legate alla battuta: regia, movimenti, luci, audio, oggetti di scena, note degli attori',
      'Prove e diario: ogni modifica finisce nel registro della prova; versioni con nome; confronto e ripristino di un quadro o di una battuta',
      'Produzione: titolo, troupe, titoli di coda a scorrimento, locandina con testi trascinabili ed export PNG',
      'Formato GPverse Copione (.gpc) e stile unico per atto, quadro, descrizione, indicazione di scena, ruolo, battuta, azione',
      'Accessi con nome utente e codice a 6 cifre approvato dall\'admin, ruoli admin / regia / tecnico / attore / sola lettura',
      'Export: Word (.docx) attori e regia, PDF (stampa), testo e JSON per il Gobbo Digitale, .gpc, backup',
      'Modalità locale (senza server) con istantanee automatiche',
      'Firma GPverse in chiaro e codificata, verificata all\'avvio',
    ],
  },
];
