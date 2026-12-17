# Changelog — AiutoRegistApp (GPverse)

Schema versioni: **V.major.minor.patch**. Le stesse note sono in `js/versione.js` e l'app le mostra all'avvio dopo un aggiornamento.


## V.0.1.5 — 2026-12-17 — Si lavora anche senza rete, e si può annullare
- Coda offline: senza rete le operazioni vengono applicate sul dispositivo e messe in coda (localStorage), inviate in ordine al ritorno della rete (evento `online`, sincronizzazione, avvio). Le rifiutate dal server finiscono tra le «scartate» con il motivo.
- `idProposto` sulle operazioni: gli id nuovi (battute, note, prove, proposte, diario) sono decisi dal dispositivo, così le operazioni in coda che si riferiscono a blocchi creati offline restano valide sul server.
- Nuova operazione `modifica.annulla` + `opAnnulla(prima, dopo)`: ripristina solo le entità toccate, controllando che nessuno le abbia cambiate nel frattempo (409 altrimenti).
- Pulsante ↶ e Ctrl+Z, toast con azione «Annulla».
- Promemoria backup; avviso aggiornamento Worker; guida «Aggiornare il portinaio».
- Worker: «troppi salvataggi contemporanei» ora è 503 (si riprova) invece di 409.
- **Richiede di aggiornare il Worker** per l'annulla della regia.

## V.0.1.4 — 2026-12-12 · Aggiornamenti che arrivano davvero
- Il pulsante "Aggiorna ora" scarica di nuovo l'app saltando la cache del browser (prima sul telefono poteva restare la versione vecchia)
- Service worker "prima la rete": l'app controlla sempre se ci sono file nuovi e, offline, si apre con l'ultima versione scaricata
- In Altro → Info: "forza aggiornamento"

## V.0.1.3 — 2026-12-12 · Dal dispositivo al server in un tocco
- Quando colleghi il server e lì il copione non c'è ancora, l'app propone di caricare quello che hai su questo dispositivo

## V.0.1.2 — 2026-12-12 · Stesso copione su tutti i dispositivi
- Server installabile solo dal browser: file unico del Worker (`worker/dist/aiutoregistapp-worker.js`) da incollare in Cloudflare e guida passo passo (`INSTALLA.md`)
- "Collega un altro dispositivo": un link che collega telefono o tablet allo stesso server
- Avviso chiaro quando si lavora in modalità locale (copia solo su questo dispositivo)

## V.0.1.1 — 2026-12-12 · Import da Word e Google Docs
- Importa un copione da Word (.docx), anche scaricato da Google Docs: riconosce ruoli, battute, atti, quadri, "chi c'è in scena", indicazioni di scena ed elenco personaggi e interpreti
- File non riconosciuti (immagini, PDF, ecc.) vengono rifiutati con un messaggio chiaro invece di finire nel copione
- Non si importa più un file senza battute

## V.0.1.0 — 2026-12-12 · Prima versione: il copione di regia
- Copione strutturato: ogni battuta è una scheda con personaggio, testo e didascalie, letto da telefono e PC
- Modifiche in prova senza rifare l'impaginazione: modifica, dividi, unisci, sposta, cambia personaggio, taglia e ripristina
- Anteprima "il copione diventa così" (prima/dopo) con Conferma / Lascia com'era
- Appunti al volo durante la prova (scritti o dettati), agganciati alla battuta, con "detto da"; proposte di modifica da chi non è della regia
- Ruoli: rinomina, accorpa, dividi, cambia interprete; "Chi c'è in scena" calcolato da solo per ogni quadro
- Note legate alla battuta: regia, movimenti, luci, audio, oggetti di scena, note degli attori
- Prove e diario: ogni modifica finisce nel registro della prova; versioni con nome; confronto e ripristino di un quadro o di una battuta
- Produzione: titolo, troupe, titoli di coda a scorrimento, locandina con testi trascinabili ed export PNG
- Formato GPverse Copione (.gpc) e stile unico per atto, quadro, descrizione, indicazione di scena, ruolo, battuta, azione
- Accessi con nome utente e codice a 6 cifre approvato dall'admin, ruoli admin / regia / tecnico / attore / sola lettura
- Export: Word (.docx) attori e regia, PDF (stampa), testo e JSON per il Gobbo Digitale, .gpc, backup
- Modalità locale (senza server) con istantanee automatiche
- Firma GPverse in chiaro e codificata, verificata all'avvio
