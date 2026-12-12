# Installare il server di AiutoRegistApp (solo dal browser, senza riga di comando)

Senza server ogni dispositivo ha **la sua copia** del copione (modalità locale). Con il server, PC, telefono e chiunque abbia l'accesso lavorano **sullo stesso copione**, sempre aggiornato.

Tempo: circa 15–20 minuti, una volta sola. Serve: il tuo account GitHub e un account Cloudflare gratuito.

> I nomi dei menu di GitHub e Cloudflare a volte cambiano un po': se una voce non è identica, cerca quella più simile.

---

## 1. Repo dati privato (GitHub)
1. github.com → **New repository**
2. Nome: `AiutoRegistApp-dati` → **Private** → spunta *Add a README* → **Create repository**

## 2. Token GitHub (la chiave che il server usa per salvare il copione)
1. GitHub → foto profilo → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**
2. Nome: `AiutoRegistApp` · Scadenza: 1 anno
3. **Repository access** → *Only select repositories* → `AiutoRegistApp-dati`
4. **Permissions** → *Repository permissions* → **Contents: Read and write**
5. **Generate token** → copia il token (inizia con `github_pat_…`) e tienilo da parte: si vede una volta sola

## 3. Il Worker (Cloudflare)
1. Crea un account gratuito su dash.cloudflare.com
2. **Workers & Pages** → **Create** → **Create Worker** → nome `aiutoregistapp` → **Deploy**
3. **Edit code** → cancella tutto → incolla l'intero contenuto di
   [`worker/dist/aiutoregistapp-worker.js`](worker/dist/aiutoregistapp-worker.js) (apri il file su GitHub → pulsante *Raw* o *Copy raw file*) → **Deploy**
4. Annota l'indirizzo del Worker, tipo `https://aiutoregistapp.<tuonome>.workers.dev`

## 4. Spazio per utenti e accessi (KV)
1. Cloudflare → **Storage & Databases** → **KV** → **Create** → nome `aiutoregistapp` → crea
2. Torna al Worker → **Settings** → **Bindings** → **Add** → **KV namespace**
   - Variable name: `KV` (maiuscolo, esattamente così)
   - KV namespace: `aiutoregistapp` → **Save / Deploy**

## 5. Impostazioni del Worker
Worker → **Settings** → **Variables and Secrets** → **Add**:

| tipo | nome | valore |
|---|---|---|
| Text | `GITHUB_OWNER` | `galimbertip` |
| Text | `GITHUB_REPO` | `AiutoRegistApp-dati` |
| Text | `GITHUB_BRANCH` | `main` |
| Text | `PERCORSO` | `copione.json` |
| Text | `ADMIN_UTENTE` | `paolo` (il tuo nome utente nell'app) |
| Text | `ORIGINI` | `https://galimbertip.github.io` |
| **Secret** | `GITHUB_TOKEN` | il token del punto 2 |
| **Secret** | `ADMIN_CHIAVE` | una frase segreta a tua scelta (serve per entrare come admin) |

**Deploy** / salva.
Controllo: aprendo `https://aiutoregistapp.<tuonome>.workers.dev/api/info` devi leggere `"configurato":true`.

## 6. Collegare l'app
1. Sul PC apri l'app → **Altro → Dove sono i dati** → incolla l'indirizzo del Worker → **Collega al server**
2. Nome utente `paolo` (come `ADMIN_UTENTE`) → spunta **sono l'admin** → chiave segreta → entra
3. **Altro → Importa** → il .docx (o il .json) del copione
4. Sul telefono: **Altro → Collega un altro dispositivo** dal PC ti dà un link: aprilo sul telefono, entra come admin con la stessa chiave. Da qui in avanti PC e telefono vedono lo stesso copione.

Se avevi già lavorato in modalità locale: dopo il collegamento, **Altro → Carica sul server il copione locale**.

## 7. Far entrare gli altri
Mandagli il link dell'app (o quello di *Collega un altro dispositivo*). Chiedono l'accesso, ricevono un **codice a 6 cifre**, te lo dicono; tu in **Altro → Accessi** lo inserisci e scegli il ruolo.

---

**Aggiornamenti del server**: quando una nuova versione cambia il Worker, ripeti solo il punto 3.3 (incolla il nuovo `worker/dist/aiutoregistapp-worker.js` → Deploy). Il CHANGELOG lo segnala.

Con Node.js si può fare tutto anche da riga di comando: vedi `README.md`.
