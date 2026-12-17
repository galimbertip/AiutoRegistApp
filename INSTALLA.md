# Collegare AiutoRegistApp a un server: guida passo passo per principianti

**A cosa serve:** senza server il telefono e il PC hanno ognuno la propria copia del copione. Con il server tutti i dispositivi (e le persone a cui dai l'accesso) lavorano sulla **stessa copia**.

**Quanto ci vuole:** 20–30 minuti, una volta sola. Si fa tutto dal browser del PC.

**Ti serve:** il tuo account GitHub (ce l'hai già), un'email per creare un account Cloudflare (è gratis), un blocco note (anche un foglio di carta) per segnarti 3 cose.

> I siti di GitHub e Cloudflare cambiano spesso la grafica: se un pulsante ha un nome leggermente diverso da quello scritto qui, cerca quello più simile.

---

## PARTE 1 · La "cassaforte" del copione (GitHub)

Qui crei uno spazio privato dove il server salverà il copione. Solo tu lo puoi vedere.

1. Vai su **github.com** ed entra con il tuo account.
2. In alto a destra clicca il **+** e poi **New repository**.
3. In **Repository name** scrivi: `AiutoRegistApp-dati`
4. Seleziona **Private**. È importante: così il copione non è visibile a nessuno.
5. Spunta **Add a README file**.
6. Clicca il pulsante verde **Create repository**.

✅ **Cosa devi vedere:** una pagina con il titolo `galimbertip / AiutoRegistApp-dati`, l'etichetta *Private* e un file `README.md`.

---

## PARTE 2 · La chiave per la cassaforte (token GitHub)

Il server ha bisogno di una "chiave" per scrivere nella cassaforte. La creiamo in modo che apra **solo** quella.

1. Su GitHub clicca la tua **foto profilo** in alto a destra, poi **Settings**.
2. Scorri il menu a sinistra fino in fondo e clicca **Developer settings**.
3. Clicca **Personal access tokens**, poi **Fine-grained tokens**.
4. Clicca **Generate new token**. Se ti chiede la password o un codice, inseriscili.
5. Compila così:
   - **Token name:** `AiutoRegistApp`
   - **Expiration:** scegli **Custom** e metti una data tra un anno, oppure **No expiration**
   - **Repository access:** scegli **Only select repositories**, poi dal menu scegli **AiutoRegistApp-dati**
6. Più sotto, in **Permissions**, trova **Repository permissions** (se c'è un pulsante **Add permissions**, cliccalo). Cerca **Contents** e impostalo su **Read and write**.
   *(Comparirà anche "Metadata: Read-only": è normale, lascialo.)*
7. Scorri in fondo e clicca **Generate token**.
8. Compare un codice lungo che inizia con `github_pat_`. **Copialo subito** (c'è l'icona dei due quadratini) e incollalo nel tuo blocco note: GitHub te lo mostra **una volta sola**.

📝 **Nel blocco note:** `TOKEN = github_pat_…`

⚠️ Il token è come una chiave di casa: non mandarlo a nessuno e non incollarlo in chat.

---

## PARTE 3 · Il server (Cloudflare Worker)

Il "Worker" è un piccolo programma che gira gratis su Cloudflare: controlla chi entra e salva il copione nella cassaforte.

### 3a. Creare l'account
1. Vai su **dash.cloudflare.com** e clicca **Sign up**.
2. Inserisci email e password e conferma l'email (ti arriva un messaggio: clicca il link).
3. Se ti chiede di aggiungere un sito o un dominio, **salta** (cerca *Skip* o vai direttamente alla dashboard). Il dominio non serve.

### 3b. Creare il Worker
1. Nel menu a sinistra cerca **Workers & Pages** (a volte è dentro **Compute** o **Compute (Workers)**).
2. Clicca **Create** (o **Create application**).
3. Scegli **Start with Hello World!** (o **Create Worker**).
4. Nel nome scrivi: `aiutoregistapp`
5. Clicca **Deploy**.

✅ **Cosa devi vedere:** una pagina con scritto che il Worker è attivo e un indirizzo tipo
`https://aiutoregistapp.qualcosa.workers.dev`

📝 **Nel blocco note:** `SERVER = https://aiutoregistapp.….workers.dev` (copia l'indirizzo esatto)

### 3c. Mettere il programma nel Worker
1. In un'altra scheda del browser apri:
   **https://github.com/galimbertip/AiutoRegistApp/blob/main/worker/dist/aiutoregistapp-worker.js**
2. In alto a destra del file c'è l'icona **Copy raw file** (due quadratini): cliccala. Hai copiato tutto il programma.
3. Torna alla scheda di Cloudflare, sulla pagina del tuo Worker, e clicca **Edit code** (in alto a destra).
4. Si apre un editor con del codice di esempio a sinistra. Clicca dentro il codice, seleziona tutto (**Ctrl+A**) e cancellalo (**Canc**).
5. Incolla il programma (**Ctrl+V**).
6. Clicca **Deploy** in alto a destra e conferma se te lo chiede.
7. Torna indietro alla pagina del Worker (freccia indietro o il nome `aiutoregistapp` in alto).

---

## PARTE 4 · Lo spazio per utenti e accessi (KV)

Qui il server tiene l'elenco di chi può entrare.

### 4a. Creare lo spazio
1. Nel menu a sinistra di Cloudflare cerca **Storage & Databases**, poi **Workers KV** (o solo **KV**).
2. Clicca **Create instance** (o **Create namespace**).
3. Nome: `aiutoregistapp`, poi **Create**.

### 4b. Collegarlo al Worker
1. Torna su **Workers & Pages** e clicca il tuo Worker **aiutoregistapp**.
2. Cerca la scheda **Bindings** (a volte è dentro **Settings**).
3. Clicca **Add binding** (o **Add**), poi scegli **KV namespace**.
4. Compila:
   - **Variable name:** `KV` (in maiuscolo, solo queste due lettere)
   - **KV namespace:** scegli `aiutoregistapp`
5. Clicca **Add binding** (o **Save**, o **Deploy**).

---

## PARTE 5 · Le impostazioni del Worker

1. Sempre nella pagina del Worker, vai su **Settings**, poi **Variables and Secrets**.
2. Per ogni riga della tabella qui sotto clicca **+ Add** e compila **Type**, **Variable name** e **Value**. Scrivi i nomi **esattamente** così, maiuscole comprese.

| Type | Variable name | Value |
|---|---|---|
| Text | `GITHUB_OWNER` | `galimbertip` |
| Text | `GITHUB_REPO` | `AiutoRegistApp-dati` |
| Text | `GITHUB_BRANCH` | `main` |
| Text | `PERCORSO` | `copione.json` |
| Text | `ADMIN_UTENTE` | `paolo` |
| Text | `ORIGINI` | `https://galimbertip.github.io` |
| **Secret** | `GITHUB_TOKEN` | il token della Parte 2 (`github_pat_…`) |
| **Secret** | `ADMIN_CHIAVE` | una frase segreta inventata da te, per esempio `Lorca-sipario-2027!` |

3. Clicca **Deploy** (o **Save**).

📝 **Nel blocco note:** `CHIAVE ADMIN = …` (la frase che hai scelto: ti servirà per entrare come admin su ogni dispositivo)

### Controllo
Apri nel browser il tuo indirizzo SERVER con `/api/info` alla fine, per esempio:
`https://aiutoregistapp.qualcosa.workers.dev/api/info`

✅ **Cosa devi vedere:** una riga di testo che contiene `"configurato":true`
❌ Se vedi `"configurato":false`: manca qualcosa nella Parte 4b o 5. Ricontrolla in particolare `KV` e `GITHUB_TOKEN`.

---

## PARTE 6 · Collegare l'app (prima il PC)

1. Apri l'app sul PC: **https://galimbertip.github.io/AiutoRegistApp/**
2. Tocca la scheda **⚙ Altro** in basso.
3. Scorri fino a **🔌 Dove sono i dati**. Nel campo **Indirizzo del server** incolla il tuo SERVER (senza `/api/info`).
4. Clicca **Collega al server**. L'app si ricarica e ti mostra **Accedi ad AiutoRegistApp**.
5. Compila:
   - **Il tuo nome:** `Paolo`
   - **Nome utente:** `paolo` (deve essere uguale ad `ADMIN_UTENTE`)
   - spunta **sono l'admin**
   - **Chiave segreta dell'admin:** la tua CHIAVE ADMIN
6. Clicca **Chiedi l'accesso**. Sei dentro: il copione sul server è ancora vuoto.
7. Vai su **⚙ Altro** → **⬆ Importa** → scegli il file Word del copione (`.docx`) → **Importa**.

✅ **Cosa devi vedere:** nella scheda **📜 Copione** c'è tutto il testo, e in alto a destra c'è un pallino **verde** (collegato al server).

---

## PARTE 7 · Collegare il telefono

1. Sul PC, nell'app: **⚙ Altro** → **📱 Collega un altro dispositivo** → **Copia link**.
2. Manda il link al tuo telefono (per esempio su WhatsApp a te stesso, o via email) e aprilo dal telefono.
3. L'app si apre già collegata al server: entra come al punto 6.5 (`Paolo`, `paolo`, *sono l'admin*, chiave).

✅ **Prova:** modifica una battuta dal telefono. Entro mezzo minuto la vedi cambiata anche sul PC.

---

## PARTE 8 · Far entrare gli altri (quando vorrai)

1. Manda il link dell'app (quello della Parte 7) alla persona.
2. Lei scrive nome e nome utente e clicca **Chiedi l'accesso**: le compare un **codice di 6 cifre**.
3. Lei ti dice il codice. Tu, nell'app, vai su **⚙ Altro** → **🔑 Accessi**, scrivi il codice, scegli il ruolo (es. *Regia* per il regista, *Attore* per gli attori) e clicchi **Approva**.
4. Fatto: lei è dentro, con i permessi del ruolo che hai scelto.

---

## Aggiornare il portinaio

Ogni tanto una versione nuova dell'app cambia anche il server (lo dicono le novità, e in **⚙ Altro** compare il riquadro «🛠 Il portinaio è da aggiornare»). Le impostazioni, i segreti e il KV **restano**: si cambia solo il programma.

1. Apri **https://github.com/galimbertip/AiutoRegistApp/blob/main/worker/dist/aiutoregistapp-worker.js** e clicca **Copy raw file** (due quadratini in alto a destra).
2. Su Cloudflare: **Workers & Pages** → `aiutoregistapp` → **Edit code**.
3. Nell'editor: **Ctrl+A**, **Canc**, **Ctrl+V**, poi **Deploy**.
4. Controllo: apri `https://aiutoregistapp.galimberti-p.workers.dev/api/info` e guarda che `versione` sia quella nuova.

---

## Se qualcosa non va

| Cosa succede | Cosa fare |
|---|---|
| "Server non raggiungibile" | Controlla di aver incollato l'indirizzo giusto, che inizia con `https://` e finisce con `.workers.dev` |
| "Per l'admin serve la chiave segreta" | La chiave non coincide con `ADMIN_CHIAVE`: attenzione a maiuscole e spazi |
| "GitHub non risponde… controlla token e repo dati" | Token sbagliato o scaduto, oppure il permesso **Contents** non è su *Read and write*, oppure il nome del repo non è esattamente `AiutoRegistApp-dati` |
| Il pallino in alto è giallo | Sei ancora in modalità locale: rifai la Parte 6 |

**Aggiornamenti futuri:** se una nuova versione dell'app cambia anche il server, il CHANGELOG lo dice. Ti basta rifare la **Parte 3c** (copia il nuovo file → **Edit code** → incolla → **Deploy**).

---
GPverse — AiutoRegistApp — ideata e firmata da Paolo Galimberti
