# Mappamondo – sito con indirizzi veri e collegato a Supabase

Sito a pagine statiche con indirizzi "veri" e localizzati, per esempio:

- `/it/italia/roma/`  ·  `/en/italy/rome/`  ·  `/es/italia/roma/`  ·  `/fr/italie/rome/`
- `/it/destinations/`, `/it/where-to/` (il quiz "Dove vado?"), `/it/community/`, `/it/rules/`, ecc.

Le pagine di stati e città sono statiche e indicizzabili: ognuna ha titolo e descrizione propri, indirizzo canonico,
collegamenti tra le lingue (hreflang), anteprima per i social (Open Graph) e dati strutturati. In più: `sitemap.xml`, `robots.txt`, 404.

La parte con gli utenti (account, esperienze, commenti, foto, "mi piace", follower, segnalazioni, moderazione)
usa **Supabase** e si attiva quando compili `config.js` (vedi `SETUP-SUPABASE.md`).
Finché non lo fai, nelle pagine compare un messaggio "funzione attiva quando il sito sarà collegato al database".

## Contenuto della cartella

| File / cartella | A cosa serve |
|---|---|
| `public/` | Il sito già generato: è la cartella da pubblicare. |
| `build.py` | Il generatore: rifà tutte le pagine partendo da `data.json`. |
| `data.json` | Stati, città, nomi nelle 4 lingue, descrizioni, posti da vedere, coordinate ed etichette del quiz. |
| `config.js` | Indirizzo e chiave pubblica ("anon") del tuo progetto Supabase. |
| `supabase/schema.sql` | Tabelle (profili, esperienze, commenti, diari...), regole di sicurezza, controlli anti-spam e archivio foto. Si può rieseguire intero senza errori. |
| `SETUP-SUPABASE.md` | Guida passo passo: Supabase, login con Google, primo amministratore. |
| `src/` | CSS e JavaScript del sito (`app.js` è la parte con gli utenti, `diaries.js` i diari, `share.js` la condivisione). |
| `.github/workflows/deploy.yml` | Pubblica su GitHub Pages e aggiorna il sito (e le anteprime) ogni ora. |

## Diari di viaggio
Chi ha un account può creare un **diario** (titolo, date, città, copertina, pubblico o privato) e scrivere un giorno alla volta: testo, umore,
posti visti, fino a 4 foto con descrizione e spesa. Finché il viaggio è in corso il diario si legge come linea del tempo; quando è concluso
(pulsante "Termina il viaggio" o data di ritorno passata) si legge come un **libro**: copertina, pagine rigate con foto a polaroid, indice e sfoglio.
Gli altri lettori possono mettere "Mi piace", segnalare e condividere. Il diario **privato** è davvero privato: lo protegge il database, nemmeno i moderatori lo leggono.
Pagine: `/it/diaries/` (elenco), `/it/diary/?id=...` (diario). Il diario compare anche in home ("Diari in corso") e nel profilo.

## Condivisione sui social
Le guide delle città hanno un pulsante **Condividi**, e anche la pagina di ogni esperienza. Si apre una finestra con:
- **Facebook** e **WhatsApp**: condividono il link della pagina (con `?utm_source=share` per vedere nelle statistiche quante visite arrivano dalle condivisioni);
- **Instagram**: non permette di condividere link dal browser, quindi si crea un'**immagine** (post 4:5 o storia 9:16) con titolo, foto, nome del sito e indirizzo, da pubblicare dal telefono (foglio di condivisione) o da scaricare; c'è anche il testo da incollare con gli hashtag;
- copia del link e "Altre app" (menu di condivisione del telefono).

Limite importante: l'anteprima che Facebook e WhatsApp mostrano per un link viene letta dalla pagina senza eseguire JavaScript.
Le pagine delle **città** hanno titolo e descrizione, quindi l'anteprima funziona (manca ancora un'immagine `og:image`).
Le pagine delle **esperienze** si compilano con JavaScript, quindi l'anteprima sarà generica: per averla personalizzata servono pagine
generate in anticipo (vedi la lista delle cose da fare). L'immagine per Instagram invece è già personalizzata.

## Pagine dinamiche (non indicizzate)
`/it/account/`, `/it/user/?u=nome`, `/it/experience/?id=...`, `/it/diaries/`, `/it/diary/?id=...`, `/it/moderation/`: si caricano con JavaScript dal database.
Esperienze e diari quindi non compaiono su Google, a differenza delle pagine di stati e città.

## Pubblicare su GitHub Pages (consigliato: aggiornamento automatico)
Con questa strada GitHub rigenera e ripubblica il sito **ogni ora**: legge da Supabase le esperienze e i diari pubblici e crea le
**pagine di anteprima** (vedi sotto), quindi i link condivisi mostrano titolo, estratto e foto giusti.
1. Segui `SETUP-SUPABASE.md` fino al punto 3 (progetto, tabelle, login con Google).
2. Crea un repository su GitHub (pubblico: le automazioni sono gratuite senza limiti) e caricaci **tutto il contenuto di questa cartella**,
   compresa la cartella nascosta `.github` (la strada più sicura è usare `git` o GitHub Desktop; non serve caricare `public/`, che si rigenera).
3. **Settings → Pages → Build and deployment → Source: "GitHub Actions"**.
4. **Settings → Secrets and variables → Actions**:
   - *Secrets*: `SUPABASE_URL` e `SUPABASE_ANON_KEY` (Project URL e chiave "anon public" di Supabase);
   - *Variables*: `SITE_URL` (es. `https://tuonome.github.io`) e `BASE_PATH` (es. `/nome-repo`; lascialo vuoto se usi un dominio tuo alla radice).
5. Scheda **Actions → deploy → Run workflow**. Dopo un paio di minuti il sito è online; poi si aggiorna da solo ogni ora e a ogni modifica.
6. Per un dominio tuo: **Settings → Pages → Custom domain**, poi imposta `SITE_URL` sul nuovo indirizzo (es. `https://tuodominio.it`), cancella `BASE_PATH` e rilancia il deploy: sitemap, robots.txt e link si aggiornano da soli.
7. Invia `sitemap.xml` a Google Search Console, meglio dopo aver messo il dominio definitivo. In una sottocartella (`/mappamondo`) i motori non leggono `robots.txt`, che vale solo alla radice del dominio, quindi non trovano la sitemap da soli.

Il lavoro orario interroga Supabase, quindi tiene anche sveglio il progetto gratuito (non serve più un file a parte).
Se un'esecuzione fallisce (per esempio Supabase non risponde) resta online la versione precedente.

**Alternativa manuale** (senza anteprime aggiornate): `python3 build.py --site https://tuosito --base /nome-repo`, poi carica il contenuto di `public/`.

## Anteprime per Facebook, WhatsApp e Google
Per ogni esperienza e ogni diario **pubblico** il sito crea una pagina leggibile, per esempio `/it/e/<id>/` e `/it/d/<id>/`, con titolo,
estratto, foto, dati strutturati e collegamento alla pagina interattiva (Mi piace, commenti, vista a libro). Il pulsante Condividi usa questi indirizzi.
- Le pagine nascono al **giro orario successivo**. Nel frattempo chi apre un link appena condiviso viene portato alla pagina interattiva,
  ma l'anteprima social può risultare vuota; dopo il giro successivo si può chiedere a Facebook di rileggerla con lo strumento "Sharing Debugger".
- Contenuti nascosti dalla moderazione, resi privati o cancellati spariscono dalle anteprime al giro successivo.
- Le pagine entrano anche nella mappa del sito, quindi Google può indicizzarle.
- Il limite predefinito è 500 esperienze e 500 diari (`--max-previews`).

## Aggiungere o modificare città e stati
Modifica `data.json` e rilancia `build.py`. Per ogni città servono `id`, `ll` (`[longitudine, latitudine]`), `n` (nome in it, en, es, fr),
`d` (descrizione in it ed en), `p` (posti da non perdere). In `TAGS`, con lo stesso `id`, metti le etichette per i filtri di Destinazioni; `europe` serve anche al quiz.
Gli indirizzi si ricavano dai nomi: se cambi un nome, cambia anche l'indirizzo. Le esperienze sono legate all'`id` della città: non cambiarlo.

## Guide complete delle città (`guides/`)
Una città con il file `guides/<id>.json` ha la pagina completa (posti, quando andare, meteo, itinerari, dove dormire, cibo, trasporti, costi, consigli); le altre restano nella versione breve.

`places` è in ordine di importanza; i primi `must` posti hanno l’etichetta «Da non perdere». La foto delle schede è quella del primo posto, o del posto indicato in `cover`. Le foto verticali nelle schede si vedono intere, con il bordo allungato e sfocato ai lati. `"tall": 1` in un posto (torri, statue, facciate alte) evita il taglio della foto sul telefono; la sua miniatura in `s/` va ritagliata partendo dall’alto.

Campi facoltativi: `notice` in ogni lingua (titolo, testi, link) mostra un avviso datato sopra la guida, per i paesi sconsigliati; `far: "driving"` fa partire in auto i percorsi delle gite. A sud dell’equatore le `seasons` cominciano dalla primavera di settembre.

Le sezioni sono quattro tab, con il meteo richiuso dentro Quando; Consigli ne contiene altre cinque (dormire, mangiare, muoversi, costi, pratici). In ogni lingua `teaser` è la riga per la scheda e per Google, `facts` il riepilogo in alto, e ogni posto ha descrizione, consiglio, riga breve e approfondimento. Le miniature quadrate da 192 px stanno in `guides/img/<id>/s/`.

Ogni posto e ogni tappa extra (`stops`) ha `ll`, longitudine e latitudine, per la mappa.

- **Mappa dei posti** (`src/map.js`): Leaflet è copiato in `src/`; lo sfondo viene da `tile.openstreetmap.org` e si carica solo premendo il pulsante. Le [regole di OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) chiedono l'attribuzione visibile e vietano di salvare le mappe per l'uso senza internet: non toglierla e non aggiungere quel dominio a `sw.js`. Nel PDF la mappa è a parte (`MMMap.print`), con la scritta © OpenStreetMap e l'indirizzo della licenza per esteso, come chiedono le [linee guida](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines).
- **Il mio viaggio** (`/it/trip/`, `src/trip.js`, testi in `trip_texts.py`): tutto nel browser (`localStorage.trips`), nessuna tabella su Supabase. "Inizia il diario" riempie il modulo dei diari.
- **Porta con te** (`src/offline.js`): copia la guida nella Cache Storage (`off-<città>-<lingua>-<versione>`), la aggiorna quando il sito cambia, oppure la stampa in PDF.

Il blocco `quiz` di ogni guida raccoglie i dati per il questionario "Dove vado?" (punteggi in `src/quiz.js`; con `advise_against` la città non viene proposta): giorni consigliati (`days`, minimo e massimo), spesa al giorno a persona in euro (`cost_day`), voto dei mesi (`months`: 3 ideale, 2 buono, 1 possibile), interessi e compagnia da 0 a 3 (`interests`, `company`), ritmo, grandezza, mare (`sea`), quanto si gira a piedi (`walkable`, 0-3), affollamento (`crowds`, 0-3) e gite in giornata. Il clima mese per mese è in `climate`.

Itinerari: `itin` elenca le tappe di ogni giornata, `plans` quali giornate formano ogni durata (oggi 1, 3 e 5 giorni), `stops` le tappe senza scheda propria.
- I dati comuni (indirizzi, clima, tappe) stanno in cima al file, i testi nei blocchi `it`, `en`, `es`, `fr`, sempre nello stesso ordine. Dopo ogni controllo di prezzi e orari aggiorna `checked`.
- Le foto vanno in `guides/img/<id>/<posto>.webp`, con autore, licenza, link e misure in `credits.json`: senza crediti una foto non viene pubblicata. Si salvano già rimpicciolite, larghe 640 px (sul computer la pagina le mostra larghe circa 380 px: il margine serve agli schermi ad alta densità).

## Cosa NON c'è ancora
- Non ho potuto provare il sito con un Supabase vero né il login Google vero: il codice è stato provato con un Supabase simulato.
  Il file SQL non è stato eseguito su un Postgres vero: se Supabase segnala un errore, va corretto.
- Cancellazione dell'account ed esportazione dei dati (GDPR), notifiche e aggiornamenti in tempo reale.
- Privacy e Termini sono vuoti: servono testi veri, meglio se rivisti da un professionista.
- Le descrizioni delle città le ho scritte io da conoscenze generali, senza fonti: vanno riviste.
- L'immagine di anteprima dei contenuti è la loro prima foto; senza foto si usa `src/og-default.png`, un'immagine generica da sostituire con la tua grafica.
- Il globo carica i confini dei paesi da jsDelivr (con impronta di controllo); la libreria di Supabase è in `src/supabase.js`; i font vengono da Google Fonts.
- Ogni pagina ha una Content-Security-Policy generata da `build.py`: se aggiungi un servizio esterno va aggiunto in `with_csp()`.
