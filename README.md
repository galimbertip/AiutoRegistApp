# AiutoRegistApp · GPverse

Il **copione di regia** per il teatro: si legge e si modifica dal telefono e dal PC, tiene traccia di tutto quello che si decide in prova, e genera da solo copioni per gli attori, copione di regia, testo per il Gobbo Digitale, titoli di coda e locandina.

Versione attuale: vedi `js/versione.js` (schema **V.major.minor.patch**), storia in `CHANGELOG.md`. All'avvio l'app mostra le novità della versione.

> GPverse — AiutoRegistApp — ideata e firmata da Paolo Galimberti

## Cosa fa

| | |
|---|---|
| 📜 **Copione** | ogni battuta è una scheda (ruolo, testo, azioni tra parentesi). Modifica, dividi, unisci, sposta, cambia personaggio, taglia e ripristina, **senza mai rifare l'impaginazione** |
| ✎ **Appunti al volo** | in prova premi **✎ Appunto** (o 🎙 per dettare): l'appunto si aggancia alla battuta e segna chi l'ha detto. Dopo lo applichi al copione. Chi non è della regia può mandare **proposte di modifica** |
| 👀 **Anteprima** | ogni modifica mostra "il copione diventa così" (prima/dopo): **Conferma** o **Lascia com'era** |
| 🎭 **Ruoli** | rinomina, accorpa, dividi, interpreti, statistiche; "chi c'è in scena" calcolato per ogni quadro |
| 📝 **Note** | regia, movimenti, luci, audio, oggetti di scena, note degli attori, agganciate alla battuta |
| 📔 **Diario** | prove, modifiche, note e **versioni con un nome**. Da una versione si confronta e si **ripristina un solo quadro o una sola battuta** |
| 🎟 **Produzione** | titolo, troupe, **titoli di coda** (anche a scorrimento a schermo intero), **locandina**: carichi la grafica e trascini titolo e crediti dove vuoi, export PNG |
| ⬇ **Uscite** | Word (attori / regia), PDF, Gobbo Digitale (.txt / .json), formato GPverse `.gpc`, backup |
| 🔑 **Accessi** | nome utente + codice a 6 cifre che l'admin approva; ruoli *admin, regia, tecnico, attore, sola lettura* |

Il formato dei campi e il modo di scrivere un copione a mano sono descritti in **[FORMATO.md](FORMATO.md)**.

## Come è fatta

```
 telefono / PC ──► GitHub Pages (questa app, statica)
                         │  https
                         ▼
             Cloudflare Worker "portinaio"  (worker/)
             · accessi, codici, ruoli  → Workers KV
             · applica le modifiche con lo stesso modello dell'app (js/model.js)
                         │  token GitHub (segreto)
                         ▼
             repo PRIVATO  AiutoRegistApp-dati
             · copione.json   (ogni salvataggio = un commit → storico completo)
             · assets/        (locandina, immagini)
```

Il testo del copione **non** sta in questo repo (pubblico): sta nel repo dati privato.

Senza server l'app funziona in **modalità locale** (dati nel browser, istantanee in IndexedDB): utile per provarla o per lavorare da soli.

## Installazione (una volta sola)

> **Senza riga di comando**: segui **[INSTALLA.md](INSTALLA.md)** (tutto dal browser, 15–20 minuti). Qui sotto la versione con Node.js.

### 1. L'app su GitHub Pages
Repo `AiutoRegistApp` → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.
L'app sarà su `https://galimbertip.github.io/AiutoRegistApp/`.

### 2. Il repo dati privato
Crea un repo **privato** `galimbertip/AiutoRegistApp-dati` (vuoto va benissimo).

Poi un **token** GitHub: *Settings → Developer settings → Fine-grained tokens → Generate*:
- Repository access: *Only select repositories* → `AiutoRegistApp-dati`
- Permissions → Repository → **Contents: Read and write**

### 3. Il Worker su Cloudflare (gratis)
Serve un account Cloudflare e Node.js sul PC.
```bash
cd worker
npx wrangler login
npx wrangler kv namespace create KV        # copia l'id in wrangler.toml (INCOLLA_QUI_ID_KV)
npx wrangler secret put GITHUB_TOKEN       # incolla il token del punto 2
npx wrangler secret put ADMIN_CHIAVE       # una frase segreta tua, per entrare come admin
npx wrangler deploy                        # ti dà l'indirizzo https://aiutoregistapp.<tuo>.workers.dev
```
In `wrangler.toml` controlla `ADMIN_UTENTE` (il tuo nome utente) e `ORIGINI` (l'indirizzo di GitHub Pages).

### 4. Primo accesso
1. Apri l'app → **Altro → Dove sono i dati** → incolla l'indirizzo del Worker → *Collega al server*.
2. Scrivi nome e nome utente (quello di `ADMIN_UTENTE`), spunta *sono l'admin* e inserisci la chiave segreta.
3. **Altro → Importa** il copione (file `.json` di AiutoRegistApp o `.gpc`).

### 5. Far entrare gli altri
Ognuno apre l'app, scrive nome e nome utente e riceve un **codice a 6 cifre**. Te lo dice, tu vai in **Altro → Accessi**, inserisci il codice, scegli il ruolo → è dentro. Da lì puoi cambiare ruolo, assegnare i personaggi (che gli vengono evidenziati) o revocare l'accesso.

## Sviluppo

```bash
npm test                 # modello, formato .gpc, export Word/Gobbo, Worker (con KV e GitHub finti)
npm run server-finto     # Worker in locale su :8787 con KV e GitHub finti
python3 -m http.server   # l'app su :8000 → Altro → server http://localhost:8787
```
Nessuna dipendenza, nessun passaggio di build: moduli ES nel browser, come GPverse Engine.

| file | cosa c'è |
|---|---|
| `js/model.js` | modello dati e **operazioni** (le stesse nel browser e nel Worker), permessi per ruolo |
| `js/formato.js` | formato GPverse Copione `.gpc` (lettura/scrittura) |
| `js/export.js` | Word (.docx senza librerie), Gobbo, titoli di coda |
| `js/store.js` | server (Worker) o modalità locale |
| `js/app.js`, `js/viste.js`, `js/ui.js` | interfaccia |
| `js/versione.js`, `js/firma.js` | versione, novità, firma GPverse (in chiaro e codificata) |
| `worker/` | il portinaio Cloudflare |

A ogni rilascio: aggiornare `VERSIONE` e `STORIA` in `js/versione.js` e `CHANGELOG.md`. Chi ha l'app aperta riceve l'avviso di aggiornamento e, al riavvio, la finestra con le novità.

---
GPverse — Paolo Galimberti
