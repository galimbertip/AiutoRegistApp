# Formato GPverse Copione (`.gpc`) e stile dei campi

Un copione AiutoRegistApp ha sempre gli stessi **tipi di campo**. Ognuno si scrive in un modo (testo semplice, da qualsiasi tastiera) e si vede in un modo (uguale nell'app, nel Word e nel PDF).

## I campi

| campo | si scrive | si vede |
|---|---|---|
| **Metadati** | `%% titolo: Nozze di sangue` (anche `autore`, `adattamento`) | frontespizio |
| **Personaggio** | `= SPOSO \| LO SPOSO \| Stefano` (sigla \| nome esteso \| interprete) | elenco personaggi e interpreti |
| **Capitolo (atto)** | `# ATTO PRIMO` | grande, maiuscolo spaziato, con fregio oro; nuova pagina in stampa |
| **Sottocapitolo (quadro)** | `## QUADRO PRIMO` | viola, maiuscolo spaziato, centrato |
| **Chi c'è in scena** | `@ Sposo, Madre` (anche chi non parla) | riga in corsivo sotto il quadro, calcolata in automatico con chi parla |
| **Descrizione del quadro** | `> Stanza dipinta di giallo.` | riquadro con barra oro, corsivo |
| **Ruolo + battuta** | `SPOSO: Io vado.` | ruolo in grassetto nella **colonna fissa** a sinistra, testo allineato dopo uno spazio uguale per tutti |
| **Azione nella battuta** | `SPOSO: (entrando) Madre.` — tutto ciò che è tra parentesi | corsivo grigio |
| **Seguito / versi** | righe rientrate (spazio o tab) sotto la battuta | stesse righe, allineate al testo |
| **Ripresa dopo un'indicazione** | `MADRE+: Eccole.` | ruolo attenuato |
| **Indicazione di scena** | `[Entra la Vicina.]` | centrata, corsivo |
| **Nota** | `// testo` (regia) oppure `//movimento: …`, `//luci: …`, `//audio: …`, `//oggetti: …`, `//attore: …` | etichetta colorata sotto il blocco |
| **Taglio** | `~~ ` davanti alla riga | barrato (resta, si ripristina) |

## Esempio

```
%% titolo: Nozze di sangue
%% autore: Federico García Lorca

= SPOSO | LO SPOSO | Stefano
= MADRE | LA MADRE | Lorenza

# ATTO PRIMO

## QUADRO PRIMO
> Stanza dipinta di giallo.
@ Sposo, Madre
SPOSO: (entrando) Madre.
MADRE: Che?
SPOSO: Io vado.
[La Madre cerca il coltello.]
MADRE+: Il coltello, il coltello…
    Maledetti tutti i coltelli
//movimento: attraversa fino alla madia
~~ SPOSO: Cambiamo discorso.
```

## Regole

- La **sigla** del personaggio è in MAIUSCOLO, seguita da `:`. Le sigle con numero (`RAGAZZA 1`, `BOSCAIOLO 2`) sono normali sigle.
- Le righe vuote non contano: servono solo a leggere meglio.
- Una riga che non è nessuno dei campi, subito dopo una battuta, ne è il seguito.
- Nel copione strutturato (`.json`) ogni campo è un *blocco* con un `id` stabile: è così che note, appunti, storico e ripristini restano agganciati anche quando il testo cambia.

## Esportazioni

- **Word / PDF**: stessi stili (atto, quadro, descrizione, indicazione di scena, battuta con rientro sporgente, azione in corsivo, note di regia ombreggiate nel copione di regia).
- **Gobbo Digitale (.txt)**: `SIGLA: battuta`, indicazioni tra parentesi, titoli di atto e quadro; tagli e note esclusi.
- **Gobbo (.json)**: `{ formato: "gpverse-copione", personaggi, scene: [{ atto, quadro, righe: [{ tipo, personaggio, testo }] }] }`.

---
GPverse — Paolo Galimberti
