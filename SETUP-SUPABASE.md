# Collegare il sito a Supabase (piano gratuito)

Tempo previsto: circa 45 minuti. Ti servono un account Supabase e un account Google.
Non incollare mai password, la chiave `service_role` di Supabase o il "Client Secret" di Google in questi file né in chat:
il Client Secret va solo nelle impostazioni di Supabase.

## 1. Creare il progetto
1. Vai su supabase.com, accedi e scegli **New project**.
2. Nome a piacere, scegli una password per il database (conservala), e come regione **Europa (Francoforte)**.
3. Attendi un paio di minuti che il progetto sia pronto.

## 2. Creare le tabelle e le regole di sicurezza
1. Nel menu a sinistra apri **SQL Editor → New query**.
2. Apri il file `supabase/schema.sql`, copia **tutto** il contenuto, incollalo e premi **Run**.
3. Se avevi già eseguito una versione precedente, riesegui **tutto** il file: è scritto per poter essere rieseguito e aggiunge i diari e le segnalazioni dei diari.
4. Deve comparire "Success". Se compare un errore, copia il messaggio completo e mandamelo: non l'ho potuto
   provare su un Postgres vero, quindi può servire qualche ritocco.
5. In **Storage** devono esistere due bucket: `avatars` e `photos` (le foto dei diari usano `photos`).

## 3. Accesso con Google
1. In Supabase: **Authentication → Providers → Google**, attiva Google. Copia l'indirizzo
   **Callback URL (for OAuth)**, simile a `https://XXXX.supabase.co/auth/v1/callback`.
2. Su console.cloud.google.com crea un progetto, poi **API e servizi → Schermata consenso OAuth**:
   tipo **Esterno**, nome "Mappamondo", la tua email come contatto.
3. **Credenziali → Crea credenziali → ID client OAuth → Applicazione web**. In "URI di reindirizzamento autorizzati"
   incolla il Callback URL di Supabase. Crea e copia **ID client** e **Client secret**.
4. Torna in Supabase e incolla i due valori nella scheda Google, poi **Save**.
5. In Supabase: **Authentication → URL Configuration**. Come **Site URL** metti l'indirizzo del tuo sito;
   in **Redirect URLs** aggiungi `https://IL-TUO-SITO/**` (e, per le prove sul tuo computer, `http://localhost:8000/**`).
6. Finché la schermata di consenso Google è in modalità "Test", possono accedere solo gli utenti che aggiungi come
   "utenti di test". Per aprirlo a tutti vai su "Pubblica app" (per gli accessi base non dovrebbe servire una verifica: controlla le istruzioni di Google).

## 4. Collegare il sito
1. In Supabase: **Project Settings → API**. Copia **Project URL** e la chiave **anon public**.
2. Apri `config.js` e sostituisci i due valori.
3. Per pubblicare segui il README ("Pubblicare su GitHub Pages"): con l'automazione di GitHub non serve nemmeno modificare `config.js`, perché i due valori si mettono nei "secrets" del repository.

## 5. Primo accesso e moderatori
1. Apri il sito, premi **Accedi**, entra con Google e scegli nome utente, paese e conferma di avere almeno 14 anni.
2. In Supabase **SQL Editor** esegui (con il tuo nome utente):
   `update public.profiles set role = 'admin' where username = 'IL_TUO_NOME_UTENTE';`
3. Ricarica il sito: nel tuo profilo compare il pulsante **Moderazione** (indirizzo `/it/moderation/`).
4. Per nominare un moderatore: stessa istruzione con `role = 'moderator'`.

## 6. Prova da fare (consiglio: con due account Google diversi)
- Scrivere un'esperienza con foto, e vederla nella pagina della città e in Community.
- Mettere "Mi piace" (non si può sulle proprie), commentare, rispondere a un commento.
- Segnalare un contenuto dall'altro account: la segnalazione compare in Moderazione; con 3 segnalazioni di persone diverse il contenuto si nasconde da solo.
- Seguire un altro utente e controllare badge, follower e luoghi visitati.
- Creare un diario (pubblico e privato), scrivere un giorno con foto, terminare il viaggio e sfogliarlo come libro. Con l'altro account: verificare che il diario privato non si veda, mettere "Mi piace" e segnalare quello pubblico.

## 7. Piano gratuito: cose da sapere
- Per quanto avevo trovato, i progetti gratuiti vanno **in pausa dopo circa una settimana senza attività**. L'automazione di GitHub (`deploy.yml`) interroga Supabase ogni ora e quindi lo tiene sveglio.
- Spazio file e database sono limitati (controlla i valori attuali nella pagina dei prezzi di Supabase). Le foto vengono ridotte a 2000 px e il limite per foto è 2 MB.
- Controlla se il piano gratuito include i backup: se no, esporta ogni tanto i dati.
- Se il sito cresce, il piano a pagamento toglie la pausa e aggiunge i backup.

## 8. Cose che mancano
- **Cancellazione dell'account** e esportazione dei dati (diritti GDPR): non sono ancora implementate.
- **Privacy e Termini** sono vuoti e servono testi veri.
- Le pagine delle esperienze si caricano con JavaScript e non vengono indicizzate da Google (le pagine di stati e città sì).
- Le notifiche e gli aggiornamenti in tempo reale non ci sono: la pagina si aggiorna dopo le azioni.

## Eliminazione account ed esportazione dati (GDPR)

Dopo `schema.sql`, esegui nell'SQL Editor anche `supabase/delete_account.sql` (una volta sola).
Nella pagina del tuo profilo compaiono poi "Scarica i miei dati" (JSON) ed "Elimina il mio account":
il sito rimuove prima le tue foto dallo Storage, poi la funzione `delete_my_account()` cancella l'utente e,
a cascata, profilo, esperienze, commenti, like, follow, diari e voci.

## Testi legali (Privacy e Termini)

Le pagine Privacy e Termini sono ora scritte in 4 lingue, ma sono un **modello generico**: fatti rivedere da chi se ne intende
prima di aprire al pubblico. In GitHub, *Settings -> Secrets and variables -> Actions -> Variables*, aggiungi:
`OWNER_NAME` (nome o ragione sociale di chi gestisce il sito) e `CONTACT_EMAIL` (email di contatto). Finche' mancano,
nelle pagine compaiono i segnaposto tra parentesi quadre.

## Altre novita' senza database

Filtri per interesse nelle destinazioni, ricerca che tollera errori di battitura, "Salva" una citta' (resta sul dispositivo,
pagina "I miei posti salvati"), link "Vai al contenuto", stampa pulita, pulsante "Torna su", app installabile e pagine
gia' visitate disponibili offline.

## Feed "Seguiti", notifiche e commenti sui diari

Dopo `schema.sql` e `delete_account.sql`, esegui nell'SQL Editor anche `supabase/social.sql` (una volta sola; l'avviso "destructive" e' normale).
Crea la tabella dei commenti dei diari, la tabella delle notifiche e i trigger che le generano (mi piace, commenti, risposte, nuovi follower).

- **Seguiti** (icona giornale in alto): esperienze e diari pubblici delle persone che segui.
- **Notifiche** (campanella con numero): si aggiornano al caricamento della pagina e ogni 90 secondi, non in tempo reale.
- **Commenti sui diari**: solo sui diari pubblici; con risposte, segnalazioni, nascondimento automatico dopo 3 segnalazioni e pannello moderatori.
- Le notifiche vecchie non si cancellano da sole: se la tabella cresce, puoi pulirla con
  `delete from public.notifications where created_at < now() - interval '90 days';`

## Gestione del team (admin e moderatori)

Dopo gli altri file SQL, esegui anche `supabase/roles.sql` (una volta sola; l'avviso "destructive" non e' rilevante, non cancella dati).
Il **primo admin** lo crei ancora a mano con `update public.profiles set role = 'admin' where username = 'IL_TUO_NOME';`.
Da quel momento, nel tuo profilo compare "Gestione team": elenco di admin e moderatori, form per aggiungerne (la persona deve essersi gia' registrata),
pulsanti per cambiare o togliere il ruolo e un registro delle ultime 10 modifiche. Non puoi cambiare il tuo stesso ruolo.
Le modifiche passano da una funzione del database che controlla che chi chiama sia admin: non si puo' aggirare dal browser.

## Correzioni di sicurezza (`hardening.sql`)

Come ultimo file, dopo `schema.sql`, `delete_account.sql`, `social.sql` e `roles.sql`, esegui `supabase/hardening.sql` (si può rieseguire, non cancella dati).
Alla fine mostra una tabella di controllo: tutte le righe devono dire `ok`.
Se cambi progetto Supabase o usi un dominio tuo per i file, aggiorna l'indirizzo nella funzione `media_base()`.

## Blocca utente e sospendi account (`blocks.sql`)

Dopo `hardening.sql`, esegui `supabase/blocks.sql` (si può rieseguire). Finché non lo esegui, i pulsanti nuovi restano nascosti.
- **Blocca** (sul profilo di una persona): non ne vedi più i contenuti e non potete interagire. I blocchi si gestiscono dal proprio profilo.
- **Sospendi** (moderatori e admin): 1, 7, 30 giorni o senza scadenza, con motivo. Elenco e storico nella pagina Moderazione.
  Un admin può sospendere un moderatore, che perde anche il ruolo. Nessuno può sospendere un admin: togligli prima il ruolo dalla pagina Team.

## Limiti e permessi (`security2.sql`)

Dopo `blocks.sql`, esegui `supabase/security2.sql` (si può rieseguire e non cancella contenuti). Date decise dal server, limiti giornalieri che non si azzerano cancellando, tetto ai file caricati e permessi minimi. Alla fine ogni riga deve dire `ok`. Se riesegui un file precedente, riesegui poi anche questo.
