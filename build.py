#!/usr/bin/env python3
"""Mappamondo - generatore del sito statico con indirizzi veri.

Uso:
    python3 build.py --site https://tuodominio.it            (sito alla radice del dominio)
    python3 build.py --site https://utente.github.io --base /nome-repo   (GitHub Pages "di progetto")

Legge data.json (stati, città, nomi nelle 4 lingue, descrizioni, tag del quiz)
e scrive tutte le pagine nella cartella public/.
"""
import argparse, datetime, html, json, os, re, shutil, sys, unicodedata, urllib.request
import base64

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import guide_page
from trip_texts import TRIP, OFF

HERE = os.path.dirname(os.path.abspath(__file__))

# identificativo della versione: cambia quando cambia un file del sito, cosi' il browser non usa copie vecchie in cache
import hashlib
_h = hashlib.sha1()
for _root in (os.path.join(HERE, 'src'),):
    for _n in sorted(os.listdir(_root)):
        _h.update(open(os.path.join(_root, _n), 'rb').read())
for _root, _d, _ns in sorted(os.walk(os.path.join(HERE, 'guides'))):
    for _n in sorted(_ns):
        _h.update(open(os.path.join(_root, _n), 'rb').read())
for _f in ('data.json', 'build.py', 'guide_page.py', 'config.js'):
    if os.path.exists(os.path.join(HERE, _f)):
        _h.update(open(os.path.join(HERE, _f), 'rb').read())
BUILD = _h.hexdigest()[:10]
ap = argparse.ArgumentParser()
ap.add_argument('--site', default='https://example.com', help='URL pubblico del sito, senza / finale')
ap.add_argument('--base', default='', help='prefisso del percorso se il sito sta in una sottocartella, es. /mappamondo')
ap.add_argument('--owner', default=os.environ.get('OWNER_NAME') or '[NOME DEL TITOLARE]', help='nome di chi gestisce il sito (testi legali)')
ap.add_argument('--contact', default=os.environ.get('CONTACT_EMAIL') or '[EMAIL DI CONTATTO]', help='email di contatto (testi legali)')
ap.add_argument('--out', default=os.path.join(HERE, 'public'))
ap.add_argument('--fetch', action='store_true', help='legge da Supabase esperienze e diari pubblici e crea le pagine di anteprima (servono SUPABASE_URL e SUPABASE_ANON_KEY)')
ap.add_argument('--max-previews', type=int, default=500, help='massimo di esperienze e di diari per cui creare l\'anteprima')
A = ap.parse_args()
SITE, BASE, OUT = A.site.rstrip('/'), A.base.rstrip('/'), A.out
if BASE and not BASE.startswith('/'):
    BASE = '/' + BASE
if BASE and SITE.endswith(BASE):            # SITE_URL scritto gia' con la sottocartella: senza questo gli indirizzi avrebbero /mappamondo due volte
    SITE = SITE[:-len(BASE)]
UUID = re.compile(r'^[0-9a-fA-F-]{36}$')


def api_all(path_):
    base = re.sub(r'/rest/v1/?$', '', os.environ['SUPABASE_URL'].rstrip('/')) + '/rest/v1/'
    key = os.environ['SUPABASE_ANON_KEY']
    out, off = [], 0
    while True:
        req = urllib.request.Request(base + path_ + ('&' if '?' in path_ else '?') + f'limit=1000&offset={off}', headers=({'apikey': key, 'Authorization': 'Bearer ' + key} if key.startswith('eyJ') else {'apikey': key}))   # le chiavi sb_publishable_ non sono JWT
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                chunk = json.load(r)
        except Exception as ex:                       # in GitHub Actions un errore qui blocca la pubblicazione: resta online la versione precedente
            sys.exit(f'Errore leggendo Supabase ({path_.split("?")[0]}): {ex}')
        out += chunk
        if len(chunk) < 1000 or len(out) >= 20000:
            return out
        off += 1000


# Si leggono i dati PRIMA di cancellare la cartella di uscita: se Supabase non risponde, il lavoro si ferma e non si perde nulla.
PREV_EXPS, PREV_DIAS, PREV_ENTS = [], [], {}
if A.fetch:
    if not os.environ.get('SUPABASE_URL') or not os.environ.get('SUPABASE_ANON_KEY'):
        sys.exit('--fetch richiede le variabili SUPABASE_URL e SUPABASE_ANON_KEY')
    nmax = max(1, A.max_previews)
    PREV_EXPS = [x for x in api_all('experiences?select=*,profiles!user_id(username,photo_url,country)&order=created_at.desc')
                 if UUID.match(str(x.get('id', ''))) and not x.get('hidden')][:nmax]
    PREV_DIAS = [d for d in api_all('diaries?select=*,profiles!user_id(username,photo_url,country)&order=created_at.desc')
                 if UUID.match(str(d.get('id', ''))) and d.get('vis') == 'public' and not d.get('hidden')][:nmax]
    for i in range(0, len(PREV_DIAS), 20):
        ids = ','.join(d['id'] for d in PREV_DIAS[i:i + 20])
        for z in api_all(f'diary_entries?select=*&diary_id=in.({ids})&order=entry_date.asc'):
            PREV_ENTS.setdefault(z['diary_id'], []).append(z)


# Un contenuto scritto male (saltando il sito) non deve poter bloccare la pubblicazione di tutto il sito.
def _photos(a):
    return [{'u': p['u'], 'c': str(p.get('c') or '')} for p in (a if isinstance(a, list) else []) if isinstance(p, dict) and str(p.get('u') or '').startswith('https://')]


def _rated(a):
    out = []
    for p in (a if isinstance(a, list) else []):
        if isinstance(p, dict) and p.get('n'):
            r = str(p.get('r') or 5)
            out.append({'n': str(p['n']), 'r': int(r) if r in '12345' else 5})
    return out


for _x in PREV_EXPS:
    _x['photos'] = _photos(_x.get('photos'))
    for _k in ('places', 'eat', 'stay'):
        _x[_k] = _rated(_x.get(_k))
for _es in PREV_ENTS.values():
    for _z in _es:
        _z['photos'] = _photos(_z.get('photos'))
        _z['places'] = [str(p) for p in (_z.get('places') if isinstance(_z.get('places'), list) else []) if isinstance(p, str) and p]

shutil.rmtree(OUT, ignore_errors=True)      # si rigenera sempre tutto: i contenuti rimossi spariscono

data = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
D, T, TAGS, QTAG, QT = data['D'], data['T'], data['TAGS'], data['QTAG'], data['QT']
ONE = {'it': 'città', 'en': 'city', 'es': 'ciudad', 'fr': 'ville'}
D.sort(key=lambda c: not c['c'])   # prima gli stati con almeno una citta', poi quelli con le guide in arrivo (ordine di data.json dentro ogni gruppo)
LANGS = ['it', 'en', 'es', 'fr']
LOCALE = {'it': 'it_IT', 'en': 'en_US', 'es': 'es_ES', 'fr': 'fr_FR'}
LANGNAME = {'it': 'Italiano', 'en': 'English', 'es': 'Español', 'fr': 'Français'}
LEGAL_DATE = '2027-01-01'   # ultima modifica ai testi di Privacy e Termini: aggiornarla solo quando cambiano

SEO = {
    'it': dict(country_t='{n}: guide di viaggio e città da visitare', country_d='Scopri le città e i luoghi da non perdere in {n}: guide di viaggio ed esperienze dei viaggiatori.',
               city_t='{n}, {c}: guida di viaggio e cosa vedere', exp_soon='Le esperienze dei viaggiatori arriveranno presto.',
               home_t='Mappamondo – Guide di viaggio per città e stati', dest_d='Tutte le città e gli stati con una guida di viaggio.',
               exp_t='{c}: l’esperienza di viaggio di {u}', dia_t='{t}: il diario di viaggio di {u}', open_e='Apri l’esperienza: Mi piace e commenti', open_d='Apri il diario: Mi piace e vista a libro', guide='Guida di {c}'),
    'en': dict(country_t='{n}: travel guides and cities to visit', country_d='Discover the cities and must-see places in {n}: travel guides and travelers’ experiences.',
               city_t='{n}, {c}: travel guide and what to see', exp_soon='Traveler experiences are coming soon.',
               home_t='Mappamondo – Travel guides by city and country', dest_d='All cities and countries with a travel guide.',
               exp_t='{c}: {u}’s travel experience', dia_t='{t}: {u}’s travel diary', open_e='Open the experience: likes and comments', open_d='Open the diary: likes and book view', guide='{c} travel guide'),
    'es': dict(country_t='{n}: guías de viaje y ciudades que visitar', country_d='Descubre las ciudades y los lugares imprescindibles de {n}: guías de viaje y experiencias de viajeros.',
               city_t='{n}, {c}: guía de viaje y qué ver', exp_soon='Las experiencias de los viajeros llegarán pronto.',
               home_t='Mappamondo – Guías de viaje por ciudad y país', dest_d='Todas las ciudades y países con guía de viaje.',
               exp_t='{c}: la experiencia de viaje de {u}', dia_t='{t}: el diario de viaje de {u}', open_e='Abrir la experiencia: me gusta y comentarios', open_d='Abrir el diario: me gusta y vista de libro', guide='Guía de {c}'),
    'fr': dict(country_t='{n} : guides de voyage et villes à visiter', country_d='Découvrez les villes et les lieux à ne pas manquer en {n} : guides de voyage et expériences des voyageurs.',
               city_t='{n}, {c} : guide de voyage et que voir', exp_soon='Les expériences des voyageurs arrivent bientôt.',
               home_t='Mappamondo – Guides de voyage par ville et pays', dest_d='Toutes les villes et pays avec un guide de voyage.',
               exp_t='{c} : l’expérience de voyage de {u}', dia_t='{t} : le carnet de voyage de {u}', open_e='Ouvrir l’expérience : j’aime et commentaires', open_d='Ouvrir le carnet : j’aime et vue livre', guide='Guide de {c}'),
}

SUPABASE_JS = BASE + '/assets/supabase.js'        # copia locale in src/: nessun codice esterno con accesso alle sessioni

VID = {
    'it': dict(errActs='Hai fatto troppe azioni oggi, riprova domani.', errRpRate='Hai inviato molte segnalazioni oggi, riprova domani.', errImg='Questa foto non si può leggere o è troppo grande. Prova con un JPG o PNG.', diRmPh='Togli questa foto', vidB='Crea video', vidT='Il video del tuo viaggio', vidMaking='Sto creando il video… tieni aperta questa pagina ({p}%)', vidDl='Scarica il video', vidShare='Condividi', vidAgain='Rifai', vidNoSup='Questo browser non può creare video. Prova con una versione aggiornata di Chrome, Edge, Firefox o Safari.', vidNoPh='Serve almeno una foto per creare il video.', vidErr='Non sono riuscito a creare il video, riprova.', vidHint='Il video è senza musica: aggiungila nell’app social (Instagram, TikTok…) quando lo pubblichi. Viene creato sul tuo dispositivo, non viene caricato sul sito.', vidEnd='Scopri le guide e le esperienze dei viaggiatori', vidPl='Posti da non perdere'),
    'en': dict(errActs='Too many actions today, try again tomorrow.', errRpRate='You have sent many reports today, try again tomorrow.', errImg='This photo cannot be read or is too large. Try a JPG or PNG.', diRmPh='Remove this photo', vidB='Create video', vidT='Your trip video', vidMaking='Creating the video… keep this page open ({p}%)', vidDl='Download video', vidShare='Share', vidAgain='Redo', vidNoSup='This browser cannot create videos. Try an up-to-date Chrome, Edge, Firefox or Safari.', vidNoPh='At least one photo is needed to create the video.', vidErr='Could not create the video, please try again.', vidHint='The video has no music: add it in the social app (Instagram, TikTok…) when you post it. It is made on your device and is not uploaded to the site.', vidEnd='Discover travel guides and travellers’ stories', vidPl='Places not to miss'),
    'es': dict(errActs='Demasiadas acciones hoy, inténtalo mañana.', errRpRate='Has enviado muchas denuncias hoy, inténtalo mañana.', errImg='No se puede leer esta foto o es demasiado grande. Prueba con un JPG o PNG.', diRmPh='Quitar esta foto', vidB='Crear vídeo', vidT='El vídeo de tu viaje', vidMaking='Creando el vídeo… mantén esta página abierta ({p}%)', vidDl='Descargar vídeo', vidShare='Compartir', vidAgain='Rehacer', vidNoSup='Este navegador no puede crear vídeos. Prueba con una versión actualizada de Chrome, Edge, Firefox o Safari.', vidNoPh='Hace falta al menos una foto para crear el vídeo.', vidErr='No se pudo crear el vídeo, inténtalo de nuevo.', vidHint='El vídeo no tiene música: añádela en la app social (Instagram, TikTok…) al publicarlo. Se crea en tu dispositivo y no se sube al sitio.', vidEnd='Descubre guías y experiencias de viajeros', vidPl='Lugares imprescindibles'),
    'fr': dict(errActs='Trop d’actions aujourd’hui, réessaie demain.', errRpRate='Tu as envoyé beaucoup de signalements aujourd’hui, réessaie demain.', errImg='Cette photo est illisible ou trop lourde. Essaie un JPG ou un PNG.', diRmPh='Retirer cette photo', vidB='Créer une vidéo', vidT='La vidéo de ton voyage', vidMaking='Création de la vidéo… garde cette page ouverte ({p} %)', vidDl='Télécharger la vidéo', vidShare='Partager', vidAgain='Refaire', vidNoSup='Ce navigateur ne peut pas créer de vidéos. Essaie une version récente de Chrome, Edge, Firefox ou Safari.', vidNoPh='Il faut au moins une photo pour créer la vidéo.', vidErr='Impossible de créer la vidéo, réessaie.', vidHint='La vidéo est sans musique : ajoute-la dans l’appli sociale (Instagram, TikTok…) en la publiant. Elle est créée sur ton appareil et n’est pas envoyée au site.', vidEnd='Découvre des guides et des récits de voyageurs', vidPl='Lieux incontournables'),
}
# riepilogo della citta' calcolato dalle esperienze
CSUM = {
    'it': dict(csT='Secondo i viaggiatori', csRate='Voto medio', csBud='Spesa tipica a viaggio', csDur='Durata tipica', csWhen='Mese più scelto', csD1='giorno', csDn='giorni', csP1='1 persona', csPn='{n} persone', csN1='Calcolato su 1 esperienza.', csNn='Calcolato su {n} esperienze.'),
    'en': dict(csT='According to travellers', csRate='Average rating', csBud='Typical trip spend', csDur='Typical stay', csWhen='Most popular month', csD1='day', csDn='days', csP1='1 person', csPn='{n} people', csN1='Based on 1 experience.', csNn='Based on {n} experiences.'),
    'es': dict(csT='Según los viajeros', csRate='Nota media', csBud='Gasto típico por viaje', csDur='Duración típica', csWhen='Mes más elegido', csD1='día', csDn='días', csP1='1 persona', csPn='{n} personas', csN1='Calculado con 1 experiencia.', csNn='Calculado con {n} experiencias.'),
    'fr': dict(csT='Selon les voyageurs', csRate='Note moyenne', csBud='Dépense typique par voyage', csDur='Durée typique', csWhen='Mois le plus choisi', csD1='jour', csDn='jours', csP1='1 personne', csPn='{n} personnes', csN1='Calculé sur 1 expérience.', csNn='Calculé sur {n} expériences.'),
}
# blocca utente e sospendi account
SAFE = {
    'it': dict(errBlk='Non puoi interagire con questa persona.', errSusp='Il tuo account è sospeso: puoi leggere, ma non pubblicare. Trovi motivo e scadenza nel tuo profilo.', errSuspReg='Non puoi registrarti: questo indirizzo email appartiene a un account sospeso.', tSusp='Questa persona è sospesa: togli prima la sospensione.', blB='Blocca', blUn='Sblocca', blNote='Hai bloccato', blAsk='Bloccare {u}?', blD='Non vedrai più le sue esperienze, i suoi diari e i suoi commenti. Non vi seguirete più e non potrete commentarvi o mettervi mi piace. Non riceverà nessun avviso.', blList='Persone bloccate', suB='Sospendi', suEdit='Modifica sospensione', suLift='Togli sospensione', suIs='Account sospeso', suMine='Il tuo account è sospeso', suUntil='fino al {d}', suForever='Senza scadenza', suWhy='Motivo', suWhyF='Motivo (lo vedrà anche la persona sospesa)', suNeed='Scrivi il motivo (almeno 3 caratteri).', suCan='Puoi continuare a leggere, scaricare i tuoi dati ed eliminare i tuoi contenuti o l’account.', suT='Sospendere {u}?', suFor='Durata', su1='1 giorno', su7='7 giorni', su30='30 giorni', suHide='Nascondi anche tutti i suoi contenuti pubblici (togliendo la sospensione non tornano visibili da soli)', suList='Account sospesi', suNone='Nessun account sospeso.', suPast='Sospensioni passate', suEnded='terminata', suGone='account eliminato', suMore='Dettagli'),
    'en': dict(errBlk='You cannot interact with this person.', errSusp='Your account is suspended: you can read but not post. See the reason and end date in your profile.', errSuspReg='You cannot sign up: this email address belongs to a suspended account.', tSusp='This person is suspended: lift the suspension first.', blB='Block', blUn='Unblock', blNote='You blocked', blAsk='Block {u}?', blD='You will no longer see their experiences, diaries and comments. You will stop following each other and will not be able to comment on or like each other’s content. They will not be told.', blList='Blocked people', suB='Suspend', suEdit='Change suspension', suLift='Lift suspension', suIs='Account suspended', suMine='Your account is suspended', suUntil='until {d}', suForever='No end date', suWhy='Reason', suWhyF='Reason (the suspended person will see it too)', suNeed='Write the reason (at least 3 characters).', suCan='You can still read, download your data and delete your content or account.', suT='Suspend {u}?', suFor='Duration', su1='1 day', su7='7 days', su30='30 days', suHide='Also hide all their public content (it does not come back by itself when the suspension is lifted)', suList='Suspended accounts', suNone='No suspended accounts.', suPast='Past suspensions', suEnded='ended', suGone='deleted account', suMore='Details'),
    'es': dict(errBlk='No puedes interactuar con esta persona.', errSusp='Tu cuenta está suspendida: puedes leer, pero no publicar. Verás el motivo y la fecha de fin en tu perfil.', errSuspReg='No puedes registrarte: este correo pertenece a una cuenta suspendida.', tSusp='Esta persona está suspendida: quita antes la suspensión.', blB='Bloquear', blUn='Desbloquear', blNote='Has bloqueado a', blAsk='¿Bloquear a {u}?', blD='Ya no verás sus experiencias, diarios ni comentarios. Dejaréis de seguiros y no podréis comentaros ni daros me gusta. No recibirá ningún aviso.', blList='Personas bloqueadas', suB='Suspender', suEdit='Cambiar suspensión', suLift='Quitar suspensión', suIs='Cuenta suspendida', suMine='Tu cuenta está suspendida', suUntil='hasta el {d}', suForever='Sin fecha de fin', suWhy='Motivo', suWhyF='Motivo (también lo verá la persona suspendida)', suNeed='Escribe el motivo (al menos 3 caracteres).', suCan='Puedes seguir leyendo, descargar tus datos y eliminar tus contenidos o tu cuenta.', suT='¿Suspender a {u}?', suFor='Duración', su1='1 día', su7='7 días', su30='30 días', suHide='Ocultar también todos sus contenidos públicos (no vuelven solos al quitar la suspensión)', suList='Cuentas suspendidas', suNone='Ninguna cuenta suspendida.', suPast='Suspensiones pasadas', suEnded='terminada', suGone='cuenta eliminada', suMore='Detalles'),
    'fr': dict(errBlk='Tu ne peux pas interagir avec cette personne.', errSusp='Ton compte est suspendu : tu peux lire, mais pas publier. Le motif et la date de fin sont dans ton profil.', errSuspReg='Inscription impossible : cette adresse e-mail appartient à un compte suspendu.', tSusp='Cette personne est suspendue : lève d’abord la suspension.', blB='Bloquer', blUn='Débloquer', blNote='Tu as bloqué', blAsk='Bloquer {u} ?', blD='Tu ne verras plus ses expériences, carnets et commentaires. Vous ne vous suivrez plus et ne pourrez plus vous commenter ni vous aimer. Cette personne ne sera pas prévenue.', blList='Personnes bloquées', suB='Suspendre', suEdit='Modifier la suspension', suLift='Lever la suspension', suIs='Compte suspendu', suMine='Ton compte est suspendu', suUntil='jusqu’au {d}', suForever='Sans date de fin', suWhy='Motif', suWhyF='Motif (la personne suspendue le verra aussi)', suNeed='Écris le motif (au moins 3 caractères).', suCan='Tu peux toujours lire, télécharger tes données et supprimer tes contenus ou ton compte.', suT='Suspendre {u} ?', suFor='Durée', su1='1 jour', su7='7 jours', su30='30 jours', suHide='Masquer aussi tous ses contenus publics (ils ne réapparaissent pas seuls quand la suspension est levée)', suList='Comptes suspendus', suNone='Aucun compte suspendu.', suPast='Suspensions passées', suEnded='terminée', suGone='compte supprimé', suMore='Détails'),
}
EXTRA_I18N = {
    'it': dict(teamT='Team', teamD='Gestisci chi è admin o moderatore. Solo gli admin vedono questa pagina.', teamNo='Solo gli admin possono vedere questa pagina.', teamAdm='Admin', teamMod='Moderatori', teamNoMod='Nessun moderatore.', teamYou='(tu)', teamToMod='Rendi moderatore', teamToAdmin='Rendi admin', teamRm='Rimuovi dal team', teamAdd='Aggiungi al team', teamRMod='Moderatore', teamRAdm='Admin', teamBtn='Aggiungi', teamReg='La persona deve essersi già registrata sul sito.', teamLog='Ultime modifiche', teamNoLog='Nessuna modifica ancora.', teamConf='Cambiare il ruolo di {u}?', teamConfRm='Togliere il ruolo a {u}? Tornerà un utente normale.', teamLink='Gestione team', tNf='Nessun utente con questo nome.', tSelf='Non puoi cambiare il tuo ruolo.', tForb='Solo gli admin possono farlo.', cancel='Annulla',
               cAuto='Paese suggerito in base al tuo dispositivo: puoi cambiarlo.',
               feedT='Seguiti', feedNo='Non segui ancora nessuno. Trova persone nella Community e premi “Segui” sul loro profilo.', feedExpT='Esperienze di chi segui', feedDiaT='Diari di chi segui', notT='Notifiche', notEmpty='Nessuna notifica per ora.', nLike='{u} ha messo mi piace alla tua esperienza', nComment='{u} ha commentato la tua esperienza', nReply='{u} ha risposto a un tuo commento', nFollow='{u} ha iniziato a seguirti', nDLike='{u} ha messo mi piace al tuo diario', nDComment='{u} ha commentato il tuo diario', nDReply='{u} ha risposto a un tuo commento sul diario',
               trB='Traduci', trOrig='Mostra originale', trSame='Il testo è già nella tua lingua.',
               privT='I tuoi dati', privD='Puoi scaricare una copia dei tuoi dati o eliminare definitivamente il tuo account.', exportB='Scarica i miei dati', delB='Elimina il mio account', delT="Eliminare l'account?", delD='Verranno cancellati per sempre profilo, esperienze, commenti, like, diari e foto. Non si può annullare.', delType='Per confermare scrivi il tuo nome utente:', delBtn='Elimina definitivamente', delErr="Non sono riuscito a eliminare l'account, riprova.",
               loginG='Continua con Google', logout='Esci', over14='Confermo di avere almeno 14 anni', errGeneric='Qualcosa è andato storto, riprova.',
               noBackend='Questa funzione sarà attiva quando il sito sarà collegato al database.', hiddenL='nascosto', visitedL='Luoghi visitati',
               regSignedOut='Accedi con Google per scrivere esperienze, commentare e seguire altre persone.',
               modT='Moderazione', modEmpty='Nessuna segnalazione aperta.', modHide='Nascondi', modRestore='Ripristina', modDismiss='Ignora segnalazione',
               modOpenPost='Apri', modOpen='Segnalazioni aperte', modNo='Questa pagina è riservata ai moderatori.', modExp='Esperienza', modCom='Commento', shKickC='Guida di viaggio', errRateD='Hai raggiunto il limite di 3 diari in 24 ore.', errRateE='Hai raggiunto il limite di 30 giorni scritti in 24 ore.'),
    'en': dict(teamT='Team', teamD='Manage who is an admin or a moderator. Only admins can see this page.', teamNo='Only admins can see this page.', teamAdm='Admins', teamMod='Moderators', teamNoMod='No moderators.', teamYou='(you)', teamToMod='Make moderator', teamToAdmin='Make admin', teamRm='Remove from team', teamAdd='Add to the team', teamRMod='Moderator', teamRAdm='Admin', teamBtn='Add', teamReg='The person must have already signed up on the site.', teamLog='Latest changes', teamNoLog='No changes yet.', teamConf='Change the role of {u}?', teamConfRm='Remove the role from {u}? They will become a regular user.', teamLink='Team management', tNf='No user with this name.', tSelf='You cannot change your own role.', tForb='Only admins can do this.', cancel='Cancel',
               cAuto='Country suggested from your device: you can change it.',
               feedT='Following', feedNo='You are not following anyone yet. Find people in the Community and press “Follow” on their profile.', feedExpT='Experiences from people you follow', feedDiaT='Diaries from people you follow', notT='Notifications', notEmpty='No notifications yet.', nLike='{u} liked your experience', nComment='{u} commented on your experience', nReply='{u} replied to your comment', nFollow='{u} started following you', nDLike='{u} liked your diary', nDComment='{u} commented on your diary', nDReply='{u} replied to your comment on the diary',
               trB='Translate', trOrig='Show original', trSame='This text is already in your language.',
               privT='Your data', privD='You can download a copy of your data or permanently delete your account.', exportB='Download my data', delB='Delete my account', delT='Delete your account?', delD='Your profile, experiences, comments, likes, diaries and photos will be deleted forever. This cannot be undone.', delType='To confirm, type your username:', delBtn='Delete permanently', delErr='Could not delete the account, please try again.',
               loginG='Continue with Google', logout='Log out', over14='I confirm I am at least 14 years old', errGeneric='Something went wrong, please try again.',
               noBackend='This feature will be active once the site is connected to the database.', hiddenL='hidden', visitedL='Visited places',
               regSignedOut='Log in with Google to write experiences, comment and follow other people.',
               modT='Moderation', modEmpty='No open reports.', modHide='Hide', modRestore='Restore', modDismiss='Dismiss report',
               modOpenPost='Open', modOpen='Open reports', modNo='This page is for moderators only.', modExp='Experience', modCom='Comment', shKickC='Travel guide', errRateD='You reached the limit of 3 diaries in 24 hours.', errRateE='You reached the limit of 30 diary days in 24 hours.'),
    'es': dict(teamT='Equipo', teamD='Gestiona quién es admin o moderador. Solo los admins ven esta página.', teamNo='Solo los admins pueden ver esta página.', teamAdm='Admins', teamMod='Moderadores', teamNoMod='Sin moderadores.', teamYou='(tú)', teamToMod='Hacer moderador', teamToAdmin='Hacer admin', teamRm='Quitar del equipo', teamAdd='Añadir al equipo', teamRMod='Moderador', teamRAdm='Admin', teamBtn='Añadir', teamReg='La persona debe haberse registrado ya en el sitio.', teamLog='Últimos cambios', teamNoLog='Aún no hay cambios.', teamConf='¿Cambiar el rol de {u}?', teamConfRm='¿Quitar el rol a {u}? Volverá a ser un usuario normal.', teamLink='Gestión del equipo', tNf='No hay ningún usuario con ese nombre.', tSelf='No puedes cambiar tu propio rol.', tForb='Solo los admins pueden hacerlo.', cancel='Cancelar',
               cAuto='País sugerido según tu dispositivo: puedes cambiarlo.',
               feedT='Siguiendo', feedNo='Todavía no sigues a nadie. Encuentra personas en la Comunidad y pulsa «Seguir» en su perfil.', feedExpT='Experiencias de quien sigues', feedDiaT='Diarios de quien sigues', notT='Notificaciones', notEmpty='Aún no hay notificaciones.', nLike='A {u} le gustó tu experiencia', nComment='{u} comentó tu experiencia', nReply='{u} respondió a tu comentario', nFollow='{u} empezó a seguirte', nDLike='A {u} le gustó tu diario', nDComment='{u} comentó tu diario', nDReply='{u} respondió a tu comentario en el diario',
               trB='Traducir', trOrig='Mostrar original', trSame='El texto ya está en tu idioma.',
               privT='Tus datos', privD='Puedes descargar una copia de tus datos o eliminar tu cuenta de forma permanente.', exportB='Descargar mis datos', delB='Eliminar mi cuenta', delT='¿Eliminar la cuenta?', delD='Tu perfil, experiencias, comentarios, likes, diarios y fotos se borrarán para siempre. No se puede deshacer.', delType='Para confirmar, escribe tu nombre de usuario:', delBtn='Eliminar definitivamente', delErr='No se pudo eliminar la cuenta, inténtalo de nuevo.',
               loginG='Continuar con Google', logout='Salir', over14='Confirmo que tengo al menos 14 años', errGeneric='Algo salió mal, inténtalo de nuevo.',
               noBackend='Esta función estará activa cuando el sitio esté conectado a la base de datos.', hiddenL='oculto', visitedL='Lugares visitados',
               regSignedOut='Entra con Google para escribir experiencias, comentar y seguir a otras personas.',
               modT='Moderación', modEmpty='No hay denuncias abiertas.', modHide='Ocultar', modRestore='Restaurar', modDismiss='Ignorar denuncia',
               modOpenPost='Abrir', modOpen='Denuncias abiertas', modNo='Esta página es solo para moderadores.', modExp='Experiencia', modCom='Comentario', shKickC='Guía de viaje', errRateD='Has alcanzado el límite de 3 diarios en 24 horas.', errRateE='Has alcanzado el límite de 30 días escritos en 24 horas.'),
    'fr': dict(teamT='Équipe', teamD='Gérez qui est admin ou modérateur. Seuls les admins voient cette page.', teamNo='Seuls les admins peuvent voir cette page.', teamAdm='Admins', teamMod='Modérateurs', teamNoMod='Aucun modérateur.', teamYou='(vous)', teamToMod='Nommer modérateur', teamToAdmin='Nommer admin', teamRm='Retirer de l’équipe', teamAdd='Ajouter à l’équipe', teamRMod='Modérateur', teamRAdm='Admin', teamBtn='Ajouter', teamReg='La personne doit déjà être inscrite sur le site.', teamLog='Dernières modifications', teamNoLog='Aucune modification pour l’instant.', teamConf='Changer le rôle de {u} ?', teamConfRm='Retirer le rôle de {u} ? Elle redeviendra un utilisateur normal.', teamLink='Gestion de l’équipe', tNf='Aucun utilisateur avec ce nom.', tSelf='Vous ne pouvez pas changer votre propre rôle.', tForb='Seuls les admins peuvent le faire.', cancel='Annuler',
               cAuto='Pays suggéré d’après votre appareil : vous pouvez le modifier.',
               feedT='Abonnements', feedNo='Vous ne suivez personne pour l’instant. Trouvez des gens dans la Communauté et appuyez sur « Suivre » sur leur profil.', feedExpT='Expériences des personnes suivies', feedDiaT='Carnets des personnes suivies', notT='Notifications', notEmpty='Aucune notification pour l’instant.', nLike='{u} a aimé votre expérience', nComment='{u} a commenté votre expérience', nReply='{u} a répondu à votre commentaire', nFollow='{u} a commencé à vous suivre', nDLike='{u} a aimé votre carnet', nDComment='{u} a commenté votre carnet', nDReply='{u} a répondu à votre commentaire sur le carnet',
               trB='Traduire', trOrig='Afficher l’original', trSame='Le texte est déjà dans votre langue.',
               privT='Vos données', privD='Vous pouvez télécharger une copie de vos données ou supprimer définitivement votre compte.', exportB='Télécharger mes données', delB='Supprimer mon compte', delT='Supprimer le compte ?', delD='Votre profil, expériences, commentaires, likes, carnets et photos seront supprimés pour toujours. Action irréversible.', delType="Pour confirmer, saisissez votre nom d'utilisateur :", delBtn='Supprimer définitivement', delErr='Impossible de supprimer le compte, réessayez.',
               loginG='Continuer avec Google', logout='Se déconnecter', over14='Je confirme avoir au moins 14 ans', errGeneric='Une erreur est survenue, réessayez.',
               noBackend='Cette fonction sera active quand le site sera relié à la base de données.', hiddenL='masqué', visitedL='Lieux visités',
               regSignedOut='Connectez-vous avec Google pour écrire des expériences, commenter et suivre d’autres personnes.',
               modT='Modération', modEmpty='Aucun signalement ouvert.', modHide='Masquer', modRestore='Rétablir', modDismiss='Ignorer le signalement',
               modOpenPost='Ouvrir', modOpen='Signalements ouverts', modNo='Cette page est réservée aux modérateurs.', modExp='Expérience', modCom='Commentaire', shKickC='Guide de voyage', errRateD='Vous avez atteint la limite de 3 carnets en 24 heures.', errRateE='Vous avez atteint la limite de 30 jours écrits en 24 heures.'),
}

e = lambda s: html.escape(str(s), quote=True)


def jsj(o):
    """JSON sicuro da inserire dentro <script>: <, > e & diventano \\uXXXX, cosi' un testo utente non puo' chiudere il tag."""
    return json.dumps(o, ensure_ascii=False).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')


def slug(s):
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def norm(s):
    return unicodedata.normalize('NFD', str(s).lower()).encode('ascii', 'ignore').decode()


cs = {l: {c['id']: slug(c['n'][l]) for c in D} for l in LANGS}
ct = {l: {ci['id']: slug(ci['n'][l]) for c in D for ci in c['c']} for l in LANGS}
for l in LANGS:  # gli indirizzi devono essere unici
    assert len(set(cs[l].values())) == len(cs[l]), 'slug stati duplicati in ' + l
    assert len(set(ct[l].values())) == len(ct[l]), 'slug città duplicati in ' + l


NEW = {
    'it': dict(skip='Vai al contenuto', saveB='♡ Salva', savedB='♥ Salvato', savedT='I miei posti salvati', savedEmpty='Non hai ancora salvato nessuna città. Apri una città e premi “Salva”.',
               savedNote='I posti salvati restano solo su questo dispositivo.', savedRm='Rimuovi', top='Torna su', fAll='Tutti', updated='Ultimo aggiornamento', share_off='Offline',
               ch_art='Arte e cultura', ch_food='Cibo', ch_relax='Relax', ch_fun='Divertimento', ch_europe='Europa', ch_far='Lontano', filtT='Filtra per interesse', filtNone='Nessuna città con questo filtro.'),
    'en': dict(skip='Skip to content', saveB='♡ Save', savedB='♥ Saved', savedT='My saved places', savedEmpty='You have not saved any city yet. Open a city and press “Save”.',
               savedNote='Saved places stay on this device only.', savedRm='Remove', top='Back to top', fAll='All', updated='Last updated', share_off='Offline',
               ch_art='Art & culture', ch_food='Food', ch_relax='Relax', ch_fun='Fun', ch_europe='Europe', ch_far='Far away', filtT='Filter by interest', filtNone='No city matches this filter.'),
    'es': dict(skip='Ir al contenido', saveB='♡ Guardar', savedB='♥ Guardado', savedT='Mis lugares guardados', savedEmpty='Aún no has guardado ninguna ciudad. Abre una ciudad y pulsa «Guardar».',
               savedNote='Los lugares guardados solo se quedan en este dispositivo.', savedRm='Quitar', top='Volver arriba', fAll='Todas', updated='Última actualización', share_off='Sin conexión',
               ch_art='Arte y cultura', ch_food='Comida', ch_relax='Relax', ch_fun='Diversión', ch_europe='Europa', ch_far='Lejos', filtT='Filtrar por interés', filtNone='Ninguna ciudad con este filtro.'),
    'fr': dict(skip='Aller au contenu', saveB='♡ Enregistrer', savedB='♥ Enregistré', savedT='Mes lieux enregistrés', savedEmpty='Vous n’avez encore enregistré aucune ville. Ouvrez une ville et appuyez sur « Enregistrer ».',
               savedNote='Les lieux enregistrés restent uniquement sur cet appareil.', savedRm='Retirer', top='Haut de page', fAll='Toutes', updated='Dernière mise à jour', share_off='Hors ligne',
               ch_art='Art et culture', ch_food='Gastronomie', ch_relax='Détente', ch_fun='Divertissement', ch_europe='Europe', ch_far='Loin', filtT='Filtrer par intérêt', filtNone='Aucune ville pour ce filtre.'),
}
CHIPS = ['art', 'food', 'relax', 'fun', 'europe', 'far']

UTIL = ['destinations', 'community', 'where-to', 'trip', 'about', 'privacy', 'terms', 'rules', 'saved', 'feed', 'notifications', 'team']


def path(l, *parts):
    return f'{BASE}/{l}/' + ''.join(p + '/' for p in parts)


def country_path(l, c):
    return path(l, cs[l][c['id']])


def city_path(l, c, ci):
    return path(l, cs[l][c['id']], ct[l][ci['id']])


pages_for_sitemap = []  # lista di dict lang->path


# ---------------------------------------------------------------- Content-Security-Policy
# Se un giorno un testo malevolo finisse in pagina, il browser rifiuterebbe comunque di eseguirlo: sono ammessi solo i file
# del sito e gli script in linea scritti qui (riconosciuti dalla loro impronta). GitHub Pages non permette intestazioni HTTP: si usa un <meta>.
def supabase_origin():
    u = os.environ.get('SUPABASE_URL', '')
    if not u:
        m = re.search(r"url\s*:\s*'(https?://[^']+)'", open(os.path.join(HERE, 'config.js'), encoding='utf-8').read())
        u = m.group(1) if m else ''
    m = re.match(r'https?://[A-Za-z0-9.:-]+', u)
    return m.group(0) if m else ''


SUPA = supabase_origin()


def with_csp(html_):
    hs = sorted({"'sha256-" + base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode() + "'"
                 for s in re.findall(r'<script>(.*?)</script>', html_, re.S)})
    csp = '; '.join(["default-src 'none'", "script-src 'self' https://cdn.jsdelivr.net/npm/@amcharts/amcharts5-geodata@5.2.0/dist/worldLow.js " + ' '.join(hs),
                     "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
                     f"img-src 'self' data: blob: {SUPA} https://tile.openstreetmap.org", 'media-src blob:', f"connect-src 'self' {SUPA} {SUPA.replace('http', 'ws', 1)}",
                     "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'self'", "object-src 'none'", "frame-src 'none'"])
    return re.sub(r'(<meta charset="utf-8">)', lambda m: m.group(1) + f'<meta http-equiv="Content-Security-Policy" content="{e(csp)}"><meta name="referrer" content="strict-origin-when-cross-origin">', html_, count=1)


# il sito non deve poter essere aperto dentro la pagina di un altro (clic rubati su "Elimina account", "Segui"...)
NOFRAME = "if(self!==top){document.documentElement.style.display='none';try{top.location=self.location}catch(e){}}"


def write(rel, content):
    full = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    if rel.endswith('.html'):
        content = re.sub(r'(assets/[A-Za-z0-9._-]+\.(?:js|css))"', r'\1?v=' + BUILD + '"', content)
        content = with_csp(content)
    with open(full, 'w', encoding='utf-8') as f:
        f.write(content)


LANG_T = {'it': ('Scegli la lingua', 'Chiudi'), 'en': ('Choose your language', 'Close'), 'es': ('Elige el idioma', 'Cerrar'), 'fr': ('Choisissez la langue', 'Fermer')}


def layout(l, sec, title, desc, body, alts, jsonld=None, scripts='', noindex=False, image=None, og_type='website'):
    t = T[l]
    nav = [('destinations', t['mDest']), ('community', t['mComm']), ('diaries', t['mDiary']), ('where-to', t['mAdv']), ('trip', TRIP[l]['nav'])]
    navh = ''.join(f'<a href="{path(l, k)}"' + (' class="on"' if sec == k else '') + f'>{e(v)}</a>' for k, v in nav)
    opts = ''.join(f'<a href="{alts[k]}" lang="{k}" hreflang="{k}" data-l="{k}"' + (' aria-current="true"' if k == l else '') + f'>{LANGNAME[k]}</a>' for k in LANGS)
    globe_i = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9S9 6 12 3z"/></svg>'
    canon = SITE + alts[l]
    hl = ''.join(f'<link rel="alternate" hreflang="{k}" href="{SITE}{alts[k]}">' for k in LANGS)
    hl += f'<link rel="alternate" hreflang="x-default" href="{SITE}{alts["it"]}">'
    img = image or f'{SITE}{BASE}/assets/og-default.png'
    og = (f'<meta property="og:type" content="{og_type}"><meta property="og:site_name" content="Mappamondo">'
          f'<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">'
          f'<meta property="og:url" content="{canon}"><meta property="og:locale" content="{LOCALE[l]}">'
          + ''.join(f'<meta property="og:locale:alternate" content="{LOCALE[k]}">' for k in LANGS if k != l)
          + f'<meta property="og:image" content="{e(img)}">' + ('' if image else '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')
          + f'<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{e(img)}">')
    ld = ''.join(f'<script type="application/ld+json">{jsj(j)}</script>' for j in (jsonld or []))
    countries = [c for c in D]
    robots = '<meta name="robots" content="noindex">' if noindex else ''
    foot_c = ''.join(f'<a href="{country_path(l, c)}">{e(c["n"][l])}</a>' for c in countries)
    logo = ('<svg class="lg" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" stroke-width="2"/>'
            '<path d="M16 5l4 11-4 11-4-11z" fill="currentColor"/><circle cx="16" cy="16" r="2" fill="var(--bg)"/></svg>')
    return f'''<!DOCTYPE html>
<html lang="{l}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
<link rel="canonical" href="{canon}">{robots}{hl}{og}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Figtree:wght@400..700&display=swap">
<link rel="manifest" href="{BASE}/manifest.webmanifest"><meta name="theme-color" content="#0E7C86"><link rel="apple-touch-icon" href="{BASE}/assets/icon-192.png">
<link rel="stylesheet" href="{BASE}/assets/site.css">
<script>{NOFRAME}</script>
<script>try{{var th=localStorage.getItem('theme');if(th)document.documentElement.setAttribute('data-theme',th)}}catch(e){{}}</script>
{ld}</head>
<body>
<a class="skip" href="#main">{e(NEW[l]['skip'])}</a>
<header><a class="logo" href="{path(l)}">{logo}Mappamondo</a>
<button id="mb" class="ic" type="button" aria-label="Menu">☰</button>
<nav id="nav">{navh}</nav>
<div class="tools"><div class="srch"><input id="q" type="search" autocomplete="off" aria-label="{e(t['search'])}" placeholder="{e(t['search'])}"><div id="sr" hidden></div></div>
<a id="acc" class="ic" href="{path(l, 'account')}" style="text-decoration:none;white-space:nowrap">👤 {e(t['loginS'])}</a>
<button id="th" class="ic" type="button" aria-label="Theme">🌓</button>
<button id="lang" class="ic" type="button" aria-haspopup="dialog" aria-label="{e(LANG_T[l][0])}: {LANGNAME[l]}">{globe_i}{LANGNAME[l]}</button></div></header>
<dialog id="langd" aria-labelledby="langt"><div class="lgh"><h2 id="langt">{e(LANG_T[l][0])}</h2><button type="button" class="ic" aria-label="{e(LANG_T[l][1])}">✕</button></div>{opts}</dialog>
<main id="main">{body}</main><button id="top" class="ic" type="button" aria-label="{e(NEW[l]['top'])}" hidden>↑</button>
<footer><div class="fin">
<div><h4>Mappamondo</h4>{e(t['tag'])}</div>
<div><h4>{e(t['explore'])}</h4><a href="{path(l)}">{e(t['mHome'])}</a><a href="{path(l, 'destinations')}">{e(t['mDest'])}</a><a href="{path(l, 'community')}">{e(t['mComm'])}</a><a href="{path(l, 'diaries')}">{e(t['mDiary'])}</a><a href="{path(l, 'trip')}">{e(TRIP[l]['nav'])}</a><a href="{path(l, 'saved')}">♥ {e(NEW[l]['savedT'])}</a><a href="{path(l, 'where-to')}">{e(t['mAdv'])}</a></div>
<div><h4>{e(t['countries'])}</h4>{foot_c}</div>
<div><h4>{e(t['info'])}</h4><a href="{path(l, 'about')}">{e(t['mAbout'])}</a><a href="{path(l, 'privacy')}">{e(t['priv'])}</a><a href="{path(l, 'terms')}">{e(t['terms'])}</a><a href="{path(l, 'rules')}">{e(t['rulesT'])}</a></div>
</div><div class="cp">© {datetime.date.today().year} Mappamondo · {e(t['rights'])}</div></footer>
<script>window.SITE_CFG={jsj({'lang': l, 'search': f'{BASE}/assets/search-{l}.json?v={BUILD}', 'none': t['none'], 'base': BASE, 'v': BUILD, 'sw': f'{BASE}/sw.js', 'saveB': NEW[l]['saveB'], 'savedB': NEW[l]['savedB']})}</script>
<script src="{BASE}/assets/site.js" defer></script>
<script src="{BASE}/assets/config.js"></script>
<script>window.APP_CFG=Object.assign(window.APP_CFG||{{}},{jsj({'lang': l, 'base': BASE})})</script>
<script src="{SUPABASE_JS}" defer></script>
<script src="{BASE}/assets/i18n-{l}.js" defer></script><script src="{BASE}/assets/cities-{l}.js" defer></script>
<script src="{BASE}/assets/share.js" defer></script>
<script src="{BASE}/assets/app.js" defer></script>
<script src="{BASE}/assets/diaries.js" defer></script>
<script src="{BASE}/assets/video.js" defer></script>{scripts}
</body></html>'''


def emit(key_parts, builder, index=True, lastmod=None):
    """Crea la stessa pagina nelle 4 lingue. key_parts(l) -> lista di segmenti dell'indirizzo."""
    alts = {l: path(l, *key_parts(l)) for l in LANGS}
    if index:
        pages_for_sitemap.append((alts, lastmod))
    for l in LANGS:
        title, desc, sec, body, extra = builder(l, alts)
        html_ = layout(l, sec, title, desc, body, alts, **extra)
        write('/'.join([l] + key_parts(l) + ['index.html']), html_)


def desc_of(ci, l):
    return ci['d'].get(l) or ci['d'].get('en') or ''


def tile(href, name, sub, tags=None):
    dt = f' data-tags="{e(" ".join(tags))}"' if tags is not None else ''
    return f'<a class="tile" href="{href}"{dt}><b>{e(name)}</b><span>{e(sub)}</span></a>'


GUIDES = {ci['id']: g for c in D for ci in c['c'] if (g := guide_page.load(ci['id']))}


def city_cards(l, teaser=False):
    """Griglia di tutte le citta' con la foto; teaser aggiunge la frase (solo su schermi larghi)."""
    return '<div class="cgrid">' + ''.join(
        guide_page.mini(ci['id'], GUIDES[ci['id']], l, city_path(l, c, ci), ci['n'][l], c['n'][l], BASE, [x for x in TAGS.get(ci['id'], []) if x in CHIPS], teaser)
        for c in D for ci in c['c'] if ci['id'] in GUIDES) + '</div>'


def soon_states(l):
    """Gli stati senza citta', in una riga compatta."""
    x = ''.join(f'<a class="chip" href="{country_path(l, c)}">{e(c["n"][l])}</a>' for c in D if not c['c'])
    s = T[l]['soonC']
    return f'<section id="soon"><div class="sh"><h2>{e(s[0].upper() + s[1:])}</h2></div><div class="chips">{x}</div></section>' if x else ''


# ---------------------------------------------------------------- home
def home_builder(l, alts):
    t = T[l]
    countries = [{'id': c['id'], 'll': c['ll'], 'name': c['n'][l]} for c in D]
    urls = {c['id']: country_path(l, c) for c in D}
    # un puntino per ogni citta', nella sua posizione; gli stati senza citta' non ne hanno
    cities = [{'id': ci['id'], 'name': ci['n'][l], 'll': ci['ll'], 'country': c['id'], 'url': city_path(l, c, ci)} for c in D for ci in c['c']]
    globe = ('<div class="gl"><canvas></canvas><div class="gb">'
             '<button type="button" class="ic" data-z="1" aria-label="Zoom in">＋</button>'
             '<button type="button" class="ic" data-z="-1" aria-label="Zoom out">－</button></div></div>')
    hero = (f'<section class="hero"><div class="hero-t"><h1>Mappamondo</h1><p>{e(t["tag"])}</p>'
            f'<a class="cta" href="{path(l, "where-to")}">{e(t["mAdv"])}</a><span>{e(t["advIntro"])}</span></div>{globe}</section>')
    body = (hero + f'<div class="sh"><h2>{e(t["cities"])}</h2><a class="back" href="{path(l, "destinations")}">{e(t["seeAll"])}</a></div>' + city_cards(l) + soon_states(l)
            + f'<div class="sh"><h2>{e(t["latest"])}</h2><a class="back" href="{path(l, "community")}">{e(t["seeAll"])}</a></div><div id="exp-latest" data-n="4"></div>'
            + f'<div class="sh"><h2>{e(t["diLive"])}</h2><a class="back" href="{path(l, "diaries")}">{e(t["seeAllM"])}</a></div><div id="dia-live"></div>')
    scripts = (f'<script>window.SITE={jsj({"lang": l, "urls": urls, "countries": countries, "cities": cities})}</script>'
               f'<script src="{BASE}/assets/globe.js" defer></script>')
    ld = [{'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'Mappamondo', 'url': SITE + alts[l], 'inLanguage': l}]
    return SEO[l]['home_t'], t['tag'], 'home', body, dict(jsonld=ld, scripts=scripts)


emit(lambda l: [], home_builder)


# ---------------------------------------------------------------- destinations
def dest_builder(l, alts):
    t = T[l]
    nw = NEW[l]
    chips = f'<div class="chips" role="group" aria-label="{e(nw["filtT"])}"><button type="button" class="chip on" data-f="">{e(nw["fAll"])}</button>' + ''.join(f'<button type="button" class="chip" data-f="{k}" aria-pressed="false">{e(nw["ch_" + k])}</button>' for k in CHIPS) + '</div>'
    out = f'<h1>{e(t["mDest"])}</h1>{chips}<p class="note" id="filtnone" hidden>{e(nw["filtNone"])}</p>'
    out += city_cards(l, True) + soon_states(l)
    return f'{t["mDest"]} | Mappamondo', SEO[l]['dest_d'], 'destinations', out, {}


emit(lambda l: ['destinations'], dest_builder)


# ---------------------------------------------------------------- countries and cities
def trip_scripts(l):
    cfg = {'lang': l, 'url': path(l, 'trip'), 'diaries': path(l, 'diaries'), 'diary': path(l, 'diary'), 'data': f'{BASE}/assets/trip-{l}.json?v={BUILD}', 't': TRIP[l]}
    return f'<script>window.TRIP={jsj(cfg)}</script><script src="{BASE}/assets/trip.js" defer></script>'


def off_scripts(l, cid='', name=''):
    cfg = {'c': cid, 'n': name, 't': OFF[l], 'also': [path(l, 'trip'), path(l, 'saved')],
           'files': [f'{BASE}/assets/{x}?v={BUILD}' for x in (f'trip-{l}.json', f'search-{l}.json', 'leaflet.js', 'leaflet.css')]}
    return f'<script>window.OFF={jsj(cfg)}</script><script src="{BASE}/assets/offline.js" defer></script>'


def take_dialog(l, cid, g):
    x = OFF[l]
    mb = max(1, round(sum(os.path.getsize(f) for f, _ in guide_page.images(cid, g)) / 1e6 + .9))
    return (f'<dialog id="taked" class="dlg" aria-labelledby="tkt"><div class="lgh"><h2 id="tkt">{e(x["title"])}</h2><button type="button" class="ic tkx" aria-label="{e(x["close"])}">✕</button></div>'
            f'<button type="button" id="tk-save">{e(x["save"])}</button><button type="button" class="ic" id="tk-rm" hidden>{e(x["rm"])}</button><p class="note">{e(x["saveN"].format(m=mb))}</p>'
            f'<label class="pck"><input type="checkbox" id="tk-map" checked> <span>{e(TRIP[l]["pmap"])}<small>{e(TRIP[l]["pmapN"])}</small></span></label><button type="button" class="ic" id="tk-pdf">{e(x["pdf"])}</button><p class="note">{e(x["pdfN"])}</p><p id="tk-msg" role="status"></p></dialog>')


for c in D:
    def country_builder(l, alts, c=c):
        t = T[l]
        n = c['n'][l]
        crumb = f'<a class="back" href="{path(l)}">{e(t["back"])}</a>'
        if c['c']:
            grid = '<div class="grid">' + ''.join(guide_page.card(ci['id'], GUIDES[ci['id']], l, city_path(l, c, ci), ci['n'][l], BASE) if ci['id'] in GUIDES else tile(city_path(l, c, ci), ci['n'][l], '') for ci in c['c']) + '</div>'
        else:
            grid = f'<p>{e(t["noGuideC"])}</p><div class="grid">' + ''.join(tile(city_path(l, x, y), y['n'][l], x['n'][l]) for x in D for y in x['c']) + '</div>'
        body = f'{crumb}<h1>{e(n)}</h1><h2>{e(t["cities"])}</h2>{grid}'
        ld = [{'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Mappamondo', 'item': SITE + path(l)},
            {'@type': 'ListItem', 'position': 2, 'name': n, 'item': SITE + alts[l]}]}]
        return SEO[l]['country_t'].format(n=n), SEO[l]['country_d'].format(n=n), 'destinations', body, dict(jsonld=ld)

    emit(lambda l, c=c: [cs[l][c['id']]], country_builder)

    for ci in c['c']:
        def city_builder(l, alts, c=c, ci=ci):
            t = T[l]
            n, cn = ci['n'][l], c['n'][l]
            d = GUIDES[ci['id']][l]['teaser'] if ci['id'] in GUIDES else desc_of(ci, l)
            places = ''.join(f'<div class="place"><span>📍 {e(p)}</span></div>' for p in ci['p'])
            body = (f'<a class="back" href="{country_path(l, c)}">← {e(cn)}</a><h1>{e(n)}</h1><p>{e(d)}</p>'
                    f'<p><button type="button" class="ic" id="sharebtn" data-title="{e(n + ", " + cn)}" data-quote="{e(d)}">↗ {e(t["shT"])}</button> <button type="button" class="ic" id="fav" data-id="{e(ci["id"])}">{e(NEW[l]["saveB"])}</button></p>'
                    f'<div class="box"><b>{e(t["must"])}</b> <span class="lbl">{e(t["lEd"])}</span>{places}</div><div id="city-sum"></div>'
                    f'<div id="exp-share" data-city="{e(ci["id"])}"></div><h2>{e(t["comm"])}</h2><div id="exp-city" data-city="{e(ci["id"])}"></div>')
            g = GUIDES.get(ci['id'])
            if g:                                                # guida completa: guides/<id>.json
                toc, secs = guide_page.render(ci['id'], g, l, ci['n']['es' if c['id'] == 'spagna' else 'en'], BASE)
                body = (f'<a class="back" href="{country_path(l, c)}">← {e(cn)}</a><h1>{e(n)}</h1>' + guide_page.intro(g, l)
                        + f'<p><button type="button" class="ic" id="sharebtn" data-title="{e(n + ", " + cn)}" data-quote="{e(d)}">↗ {e(t["shT"])}</button> <button type="button" class="ic" id="fav" data-id="{e(ci["id"])}">{e(NEW[l]["saveB"])}</button> <a class="ic tbar" id="tripbar" href="{path(l, "trip")}?c={e(ci["id"])}">{e(TRIP[l]["btn"])}</a> <button type="button" class="ic" id="take" aria-haspopup="dialog" hidden>{e(OFF[l]["btn"])}</button></p>' + take_dialog(l, ci['id'], g)
                        + toc + secs + f'<div id="city-sum"></div><div id="exp-share" data-city="{e(ci["id"])}"></div><h2>{e(t["comm"])}</h2><div id="exp-city" data-city="{e(ci["id"])}"></div>')
            scripts = f'<script src="{BASE}/assets/map.js" defer></script>' + trip_scripts(l) + off_scripts(l, ci['id'], n) if g else ''
            ld = [{'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
                      {'@type': 'ListItem', 'position': 1, 'name': 'Mappamondo', 'item': SITE + path(l)},
                      {'@type': 'ListItem', 'position': 2, 'name': cn, 'item': SITE + country_path(l, c)},
                      {'@type': 'ListItem', 'position': 3, 'name': n, 'item': SITE + alts[l]}]},
                  {'@context': 'https://schema.org', '@type': 'TouristDestination', 'name': n, 'description': d, 'url': SITE + alts[l],
                   'inLanguage': l, 'containedInPlace': {'@type': 'Country', 'name': cn},
                   'geo': {'@type': 'GeoCoordinates', 'latitude': ci['ll'][1], 'longitude': ci['ll'][0]},
                   'touristType': [], 'includesAttraction': [{'@type': 'TouristAttraction', 'name': p} for p in ([x['n'] for x in guide_page.places(g, l)] if g else ci['p'])]}]
            ld[1].pop('touristType')
            return SEO[l]['city_t'].format(n=n, c=cn), d, 'destinations', body, dict(jsonld=ld, scripts=scripts)

        emit(lambda l, c=c, ci=ci: [cs[l][c['id']], ct[l][ci['id']]], city_builder)


# ---------------------------------------------------------------- il mio viaggio
def trip_builder(l, alts):
    x = TRIP[l]
    body = (f'<div id="trip"><h1>{e(x["title"])}</h1><p class="sub">{e(x["intro"])}</p><p class="note">…</p></div>')
    return f'{x["title"]} | Mappamondo', x['desc'], 'trip', body, dict(scripts=f'<script src="{BASE}/assets/map.js" defer></script>' + trip_scripts(l) + off_scripts(l))


emit(lambda l: ['trip'], trip_builder)
for l in LANGS:
    write(f'assets/trip-{l}.json', json.dumps({ci['id']: {'n': ci['n'][l], 'co': c['n'][l], 'u': city_path(l, c, ci), **guide_page.trip_data(ci['id'], GUIDES[ci['id']], l, ci['n']['es' if c['id'] == 'spagna' else 'en'], BASE)}
                                               for c in D for ci in c['c'] if ci['id'] in GUIDES}, ensure_ascii=False))


# ---------------------------------------------------------------- quiz (where-to)
QUIZ_T = {'it': ('← Domanda precedente', 'Adatta a quello che hai scelto:', 'Budget'), 'en': ('← Previous question', 'Matches what you chose:', 'Budget'),
          'es': ('← Pregunta anterior', 'Encaja con lo que has elegido:', 'Presupuesto'), 'fr': ('← Question précédente', 'Correspond à vos choix :', 'Budget')}


def quiz_builder(l, alts):
    t = T[l]
    # solo citta' con la guida pronta e senza avviso; i dati vengono dal blocco "quiz" della guida
    cities = []
    for c in D:
        for ci in c['c']:
            g = GUIDES.get(ci['id'])
            if not g or g['quiz'].get('advise_against'):
                continue
            z = g['quiz']
            cities.append({'eu': 'europe' in TAGS.get(ci['id'], []), 'h': guide_page.card(ci['id'], g, l, city_path(l, c, ci), ci['n'][l], BASE),
                           'z': {'i': z['interests'], 'c': z['company'], 'p': z['pace'], 's': z['size'], 'm': z['months'], 'b': z['cost_day']['mid'], 'd': z['days'][0]}})
    qz = {'t': dict({k: t[k] for k in ('of', 'rec', 'alt', 'again')}, prev=QUIZ_T[l][0], why=QUIZ_T[l][1], bud=QUIZ_T[l][2]),
          'q': QT[l]['q'], 'o': QT[l]['o'], 'tag': QTAG, 'cities': cities}
    body = (f'<h1>{e(t["advTitle"])}</h1><p class="sub">{e(t["advIntro"])}</p><div id="quiz"></div>'
            f'<noscript><p class="note">JavaScript</p></noscript>')
    scripts = f'<script>window.QZ={jsj(qz)}</script><script src="{BASE}/assets/quiz.js" defer></script>'
    return f'{t["mAdv"]} | Mappamondo', t['advIntro'], 'where-to', body, dict(scripts=scripts)


emit(lambda l: ['where-to'], quiz_builder)



def legal_sections(l, kind):
    o, c = html.escape(A.owner), html.escape(A.contact)
    L = {
    'it': {
     'privacy': [
      ('Titolare del trattamento', f'Il titolare del trattamento è {o}, contattabile all’indirizzo {c}.'),
      ('Quali dati raccogliamo', 'Se ti registri con Google riceviamo il tuo indirizzo email e l’identificativo dell’account; non riceviamo la tua password. Nel profilo inserisci nome utente, paese e la conferma di avere almeno 14 anni; puoi aggiungere una foto. Tutto ciò che pubblichi (esperienze, commenti, diari, foto, posti consigliati) è memorizzato e, se pubblico, visibile a tutti. Se non ti registri non raccogliamo dati personali.'),
      ('Perché li usiamo', 'Per farti accedere, mostrare i tuoi contenuti, permettere like, commenti e follow, moderare le segnalazioni e prevenire abusi (limiti di pubblicazione). Non vendiamo i dati e non facciamo profilazione pubblicitaria.'),
      ('Base giuridica', 'L’esecuzione del servizio che richiedi registrandoti, il tuo consenso (ad esempio quando pubblichi contenuti pubblici) e il legittimo interesse a mantenere il sito sicuro.'),
      ('Con chi li condividiamo', 'Usiamo fornitori che trattano i dati per nostro conto: Supabase (database, accesso e archiviazione file, server nell’Unione Europea), Google (accesso con Google), GitHub (hosting delle pagine) e Google Fonts (caratteri; il tuo indirizzo IP viene visto dal servizio quando carichi la pagina). Il globo della home scarica i confini dei paesi da jsDelivr, che vede il tuo indirizzo IP. Le mappe delle guide usano le immagini di OpenStreetMap (OpenStreetMap Foundation), che riceve il tuo indirizzo IP e l’indirizzo del nostro sito solo se premi il pulsante per mostrare la mappa o se la metti nel PDF.'),
      ('Cookie e archiviazione locale', 'Non usiamo cookie di pubblicità o di tracciamento. Il browser conserva solo dati tecnici: tema chiaro/scuro, lingua, i luoghi che salvi, i viaggi che prepari e le guide che salvi per usarle senza internet, e la sessione di accesso se sei registrato.'),
      ('Traduzione dei testi', 'Il pulsante “Traduci” usa, quando c’è, il traduttore del tuo browser: il testo resta sul tuo dispositivo. Altrimenti apre Google Traduttore in una nuova scheda e invia a Google il testo da tradurre solo se premi il pulsante.'),
      ('Per quanto tempo', 'Conserviamo i dati finché il tuo account esiste. Quando elimini l’account dal tuo profilo, cancelliamo profilo, contenuti e foto. Copie tecniche di sicurezza possono restare per un breve periodo. Se l’account era sospeso, conserviamo fino alla fine della sospensione un’impronta cifrata dell’email, solo per impedire una nuova iscrizione.'),
      ('I tuoi diritti', 'Puoi accedere ai tuoi dati e scaricarli dal profilo (“Scarica i miei dati”), correggerli, eliminarli (“Elimina il mio account”), opporti al trattamento o chiedere la limitazione scrivendo a ' + c + '. Puoi anche presentare reclamo al Garante per la protezione dei dati personali.'),
      ('Minori', 'Il servizio è riservato a chi ha almeno 14 anni.'),
      ('Modifiche', 'Possiamo aggiornare questa informativa; la data qui sotto indica l’ultima versione.')],
     'terms': [
      ('Il servizio', f'Mappamondo è un sito di guide di viaggio con contenuti scritti dagli utenti, gestito da {o}. Usandolo accetti questi termini.'),
      ('Account', 'Per pubblicare serve un account. Sei responsabile di ciò che pubblichi con il tuo account. Scegli un nome utente che non violi diritti di altri.'),
      ('I tuoi contenuti', 'Resti titolare di testi e foto che pubblichi. Ci concedi una licenza gratuita, non esclusiva, per mostrarli e condividerli sul sito e nelle anteprime social, finché restano online. Pubblica solo contenuti tuoi o che hai il diritto di usare.'),
      ('Regole', 'I contenuti devono rispettare le regole della community: niente odio, molestie, spam, truffe, contenuti illegali o dati personali di altri. Le segnalazioni possono nascondere un contenuto in attesa di verifica; i moderatori possono rimuovere contenuti o sospendere account.'),
      ('Informazioni di viaggio', 'Guide ed esperienze sono indicative e possono essere errate o datate. Verifica sempre orari, prezzi, requisiti d’ingresso e sicurezza prima di partire.'),
      ('Responsabilità', 'Il servizio è offerto “così com’è”, senza garanzie. Nei limiti consentiti dalla legge non rispondiamo di danni derivanti dall’uso del sito o dai contenuti degli utenti.'),
      ('Chiusura dell’account', 'Puoi eliminare il tuo account in qualsiasi momento dal profilo. Possiamo sospendere chi viola questi termini.'),
      ('Legge applicabile', 'Si applica la legge italiana, salvi i diritti inderogabili del consumatore.'),
      ('Contatti', f'Per domande o richieste: {c}.')]},
    'en': {
     'privacy': [
      ('Data controller', f'The data controller is {o}, reachable at {c}.'),
      ('What we collect', 'If you sign up with Google we receive your email address and account identifier; we never receive your password. In your profile you enter a username, a country and a confirmation that you are at least 14; you may add a photo. Everything you publish (experiences, comments, diaries, photos, recommended places) is stored and, when public, visible to everyone. If you do not sign up we collect no personal data.'),
      ('Why we use it', 'To sign you in, show your content, enable likes, comments and follows, handle reports and prevent abuse (posting limits). We do not sell data and do not do advertising profiling.'),
      ('Legal basis', 'Performing the service you request by signing up, your consent (for example when you publish public content) and our legitimate interest in keeping the site safe.'),
      ('Who we share it with', 'Providers acting on our behalf: Supabase (database, sign-in and file storage, servers in the European Union), Google (Google sign-in), GitHub (page hosting) and Google Fonts (typefaces; the service sees your IP address when the page loads). The globe on the home page downloads country borders from jsDelivr, which sees your IP address. Maps in the guides use images from OpenStreetMap (OpenStreetMap Foundation), which receives your IP address and our site’s address only if you press the button to show the map or include it in the PDF.'),
      ('Cookies and local storage', 'We use no advertising or tracking cookies. Your browser stores only technical data: light/dark theme, language, the places you save, the trips you plan and the guides you save for offline use, and the sign-in session if you are registered.'),
      ('Translation', 'The “Translate” button uses your browser’s built-in translator when available: the text stays on your device. Otherwise it opens Google Translate in a new tab and sends the text to Google only if you press the button.'),
      ('How long', 'We keep data while your account exists. When you delete your account from your profile we erase profile, content and photos. Technical safety copies may remain for a short time. If the account was suspended, we keep a hashed fingerprint of the email until the suspension ends, only to prevent signing up again.'),
      ('Your rights', 'You can access and download your data from your profile (“Download my data”), correct it, delete it (“Delete my account”), object to or ask to restrict processing by writing to ' + c + '. You may also complain to your data protection authority.'),
      ('Minors', 'The service is for people aged 14 or over.'),
      ('Changes', 'We may update this notice; the date below shows the latest version.')],
     'terms': [
      ('The service', f'Mappamondo is a travel guide site with user-written content, run by {o}. By using it you accept these terms.'),
      ('Accounts', 'You need an account to publish. You are responsible for what you publish with your account. Choose a username that does not infringe others’ rights.'),
      ('Your content', 'You keep ownership of the text and photos you publish. You grant us a free, non-exclusive licence to display and share them on the site and in social previews while they stay online. Only publish content that is yours or that you may use.'),
      ('Rules', 'Content must follow the community rules: no hate, harassment, spam, scams, illegal content or other people’s personal data. Reports may hide content pending review; moderators may remove content or suspend accounts.'),
      ('Travel information', 'Guides and experiences are indicative and may be wrong or outdated. Always check opening hours, prices, entry requirements and safety before you travel.'),
      ('Liability', 'The service is provided “as is”, without warranties. To the extent allowed by law we are not liable for damage arising from use of the site or from user content.'),
      ('Closing your account', 'You can delete your account at any time from your profile. We may suspend anyone who breaks these terms.'),
      ('Governing law', 'Italian law applies, without prejudice to mandatory consumer rights.'),
      ('Contact', f'For questions or requests: {c}.')]},
    'es': {
     'privacy': [
      ('Responsable del tratamiento', f'El responsable es {o}, contacto: {c}.'),
      ('Qué datos recogemos', 'Si te registras con Google recibimos tu correo y el identificador de la cuenta; nunca tu contraseña. En el perfil indicas nombre de usuario, país y la confirmación de tener al menos 14 años; puedes añadir una foto. Lo que publicas (experiencias, comentarios, diarios, fotos, lugares) se guarda y, si es público, lo ve cualquiera. Sin registro no recogemos datos personales.'),
      ('Para qué los usamos', 'Para iniciar sesión, mostrar tus contenidos, permitir likes, comentarios y seguimientos, gestionar denuncias y evitar abusos. No vendemos datos ni hacemos perfiles publicitarios.'),
      ('Base jurídica', 'La prestación del servicio que solicitas al registrarte, tu consentimiento (por ejemplo al publicar contenido público) y nuestro interés legítimo en mantener el sitio seguro.'),
      ('Con quién los compartimos', 'Proveedores que actúan por nuestra cuenta: Supabase (base de datos, acceso y archivos, servidores en la Unión Europea), Google (inicio de sesión), GitHub (alojamiento) y Google Fonts (tipografías; el servicio ve tu IP al cargar la página). El globo de la portada descarga las fronteras de los países desde jsDelivr, que ve tu dirección IP. Los mapas de las guías usan imágenes de OpenStreetMap (OpenStreetMap Foundation), que recibe tu dirección IP y la dirección de nuestro sitio solo si pulsas el botón para mostrar el mapa o lo incluyes en el PDF.'),
      ('Cookies y almacenamiento local', 'No usamos cookies publicitarias ni de seguimiento. El navegador guarda solo datos técnicos: tema claro/oscuro, idioma, los lugares que guardas, los viajes que preparas, las guías que guardas para usarlas sin internet y la sesión si estás registrado.'),
      ('Traducción', 'El botón «Traducir» usa el traductor del navegador cuando existe: el texto no sale de tu dispositivo. Si no, abre Google Traductor en otra pestaña y envía el texto a Google solo si pulsas el botón.'),
      ('Cuánto tiempo', 'Mientras exista tu cuenta. Al eliminarla desde tu perfil borramos perfil, contenidos y fotos. Pueden quedar copias técnicas de seguridad durante poco tiempo. Si la cuenta estaba suspendida, conservamos hasta el fin de la suspensión una huella cifrada del correo, solo para impedir un nuevo registro.'),
      ('Tus derechos', 'Puedes acceder y descargar tus datos desde el perfil («Descargar mis datos»), rectificarlos, eliminarlos («Eliminar mi cuenta»), oponerte o pedir la limitación escribiendo a ' + c + '. También puedes reclamar ante tu autoridad de protección de datos.'),
      ('Menores', 'El servicio es para mayores de 14 años.'),
      ('Cambios', 'Podemos actualizar este aviso; la fecha de abajo indica la última versión.')],
     'terms': [
      ('El servicio', f'Mappamondo es un sitio de guías de viaje con contenido de los usuarios, gestionado por {o}. Al usarlo aceptas estos términos.'),
      ('Cuentas', 'Para publicar necesitas una cuenta. Eres responsable de lo que publicas. Elige un nombre de usuario que no vulnere derechos ajenos.'),
      ('Tus contenidos', 'Sigues siendo titular de tus textos y fotos. Nos concedes una licencia gratuita y no exclusiva para mostrarlos y compartirlos en el sitio y en vistas previas sociales mientras estén en línea. Publica solo contenido tuyo o que puedas usar.'),
      ('Normas', 'Nada de odio, acoso, spam, estafas, contenido ilegal ni datos personales ajenos. Las denuncias pueden ocultar un contenido hasta revisarlo; los moderadores pueden retirar contenidos o suspender cuentas.'),
      ('Información de viaje', 'Las guías y experiencias son orientativas y pueden ser inexactas o antiguas. Comprueba siempre horarios, precios, requisitos de entrada y seguridad antes de viajar.'),
      ('Responsabilidad', 'El servicio se ofrece «tal cual», sin garantías. En la medida permitida por la ley no respondemos de daños derivados del uso del sitio o del contenido de los usuarios.'),
      ('Cierre de cuenta', 'Puedes eliminar tu cuenta cuando quieras desde el perfil. Podemos suspender a quien incumpla estos términos.'),
      ('Ley aplicable', 'Se aplica la ley italiana, sin perjuicio de los derechos irrenunciables del consumidor.'),
      ('Contacto', f'Para dudas o solicitudes: {c}.')]},
    'fr': {
     'privacy': [
      ('Responsable du traitement', f'Le responsable est {o}, joignable à {c}.'),
      ('Données collectées', 'Si vous vous inscrivez avec Google, nous recevons votre e-mail et l’identifiant du compte, jamais votre mot de passe. Dans le profil vous indiquez un nom d’utilisateur, un pays et la confirmation d’avoir au moins 14 ans ; vous pouvez ajouter une photo. Ce que vous publiez (expériences, commentaires, carnets, photos, lieux) est conservé et, s’il est public, visible par tous. Sans inscription, nous ne collectons aucune donnée personnelle.'),
      ('Finalités', 'Vous connecter, afficher vos contenus, permettre likes, commentaires et abonnements, traiter les signalements et prévenir les abus. Nous ne vendons pas les données et ne faisons pas de profilage publicitaire.'),
      ('Base juridique', 'L’exécution du service demandé en vous inscrivant, votre consentement (par exemple en publiant du contenu public) et notre intérêt légitime à sécuriser le site.'),
      ('Destinataires', 'Prestataires agissant pour notre compte : Supabase (base de données, connexion et fichiers, serveurs dans l’Union européenne), Google (connexion), GitHub (hébergement) et Google Fonts (polices ; le service voit votre adresse IP au chargement de la page). Le globe de la page d’accueil télécharge les frontières des pays depuis jsDelivr, qui voit votre adresse IP. Les cartes des guides utilisent des images d’OpenStreetMap (OpenStreetMap Foundation), qui reçoit votre adresse IP et l’adresse de notre site uniquement si vous appuyez sur le bouton pour afficher la carte ou si vous l’incluez dans le PDF.'),
      ('Cookies et stockage local', 'Aucun cookie publicitaire ou de suivi. Le navigateur ne garde que des données techniques : thème clair/sombre, langue, les lieux enregistrés, les voyages que vous préparez, les guides enregistrés pour l’utilisation sans internet et la session si vous êtes inscrit.'),
      ('Traduction', 'Le bouton « Traduire » utilise le traducteur du navigateur quand il existe : le texte reste sur votre appareil. Sinon il ouvre Google Traduction dans un nouvel onglet et n’envoie le texte à Google que si vous appuyez sur le bouton.'),
      ('Durée', 'Tant que votre compte existe. Quand vous le supprimez depuis votre profil, nous effaçons profil, contenus et photos. Des copies techniques de sécurité peuvent subsister brièvement. Si le compte était suspendu, nous gardons jusqu’à la fin de la suspension une empreinte chiffrée de l’e-mail, uniquement pour empêcher une réinscription.'),
      ('Vos droits', 'Vous pouvez accéder à vos données et les télécharger depuis le profil (« Télécharger mes données »), les rectifier, les supprimer (« Supprimer mon compte »), vous opposer ou demander la limitation en écrivant à ' + c + '. Vous pouvez aussi saisir votre autorité de protection des données.'),
      ('Mineurs', 'Le service est réservé aux personnes de 14 ans ou plus.'),
      ('Modifications', 'Nous pouvons mettre à jour cette information ; la date ci-dessous indique la dernière version.')],
     'terms': [
      ('Le service', f'Mappamondo est un site de guides de voyage avec contenus d’utilisateurs, géré par {o}. En l’utilisant vous acceptez ces conditions.'),
      ('Comptes', 'Un compte est nécessaire pour publier. Vous êtes responsable de ce que vous publiez. Choisissez un nom d’utilisateur qui ne porte pas atteinte aux droits d’autrui.'),
      ('Vos contenus', 'Vous restez titulaire de vos textes et photos. Vous nous accordez une licence gratuite et non exclusive pour les afficher et les partager sur le site et dans les aperçus sociaux tant qu’ils sont en ligne. Ne publiez que ce qui est à vous ou que vous pouvez utiliser.'),
      ('Règles', 'Pas de haine, harcèlement, spam, arnaque, contenu illégal ni données personnelles d’autrui. Les signalements peuvent masquer un contenu en attendant vérification ; les modérateurs peuvent retirer des contenus ou suspendre des comptes.'),
      ('Informations de voyage', 'Guides et expériences sont indicatifs et peuvent être inexacts ou dépassés. Vérifiez toujours horaires, prix, conditions d’entrée et sécurité avant de partir.'),
      ('Responsabilité', 'Le service est fourni « tel quel », sans garantie. Dans la mesure permise par la loi, nous ne répondons pas des dommages liés à l’usage du site ou aux contenus des utilisateurs.'),
      ('Fermeture du compte', 'Vous pouvez supprimer votre compte à tout moment depuis le profil. Nous pouvons suspendre quiconque enfreint ces conditions.'),
      ('Droit applicable', 'Le droit italien s’applique, sans préjudice des droits impératifs du consommateur.'),
      ('Contact', f'Pour toute question : {c}.')]},
    }
    return L[l][kind]


def legal_body(l, kind):
    secs = legal_sections(l, kind)
    h = ''.join(f'<h2>{i + 1}. {e(a)}</h2><p>{x}</p>' if '<' in x else f'<h2>{i + 1}. {e(a)}</h2><p>{x}</p>' for i, (a, x) in enumerate(secs))
    return f'<div class="legal">{h}<p class="note">{e(NEW[l]["updated"])}: {LEGAL_DATE}</p></div>'


# ---------------------------------------------------------------- info pages
def community_builder(l, alts):
    t = T[l]
    body = (f'<h1>{e(t["mComm"])}</h1><div id="exp-community"></div>'
            f'<p><a href="{path(l, "rules")}">{e(t["rulesT"])}</a></p>')
    return f'{t["mComm"]} | Mappamondo', t['tag'], 'community', body, {}


emit(lambda l: ['community'], community_builder)


def info_builder(key, label, text_fn):
    def b(l, alts):
        t = T[l]
        return f'{t[label]} | Mappamondo', t['tag'], key, f'<h1>{e(t[label])}</h1>{text_fn(l)}', {}
    return b


emit(lambda l: ['about'], info_builder('about', 'mAbout', lambda l: f'<p>{e(T[l]["aboutT"])}</p>'))
emit(lambda l: ['privacy'], info_builder('privacy', 'priv', lambda l: legal_body(l, 'privacy')))
emit(lambda l: ['terms'], info_builder('terms', 'terms', lambda l: legal_body(l, 'terms')))
emit(lambda l: ['rules'], info_builder('rules', 'rulesT', lambda l: '<div class="box"><ul style="margin:0;padding-left:20px">' + ''.join(f'<li style="margin:6px 0">{e(x)}</li>' for x in T[l]['rulesL']) + '</ul></div>'))


def saved_builder(l, alts):
    nw = NEW[l]
    items = {ci['id']: {'n': ci['n'][l], 'co': c['n'][l], 'u': city_path(l, c, ci)} for c in D for ci in c['c']}
    body = (f'<h1>♥ {e(nw["savedT"])}</h1><p class="note">{e(nw["savedNote"])}</p><div id="saved-list" class="grid"></div><p class="note" id="saved-empty" hidden>{e(nw["savedEmpty"])}</p><div id="off-h" hidden><h2>{e(OFF[l]["list"])}</h2><div id="off-list" class="grid"></div></div>'
            f'<script>window.SAVED={jsj({"items": items, "rm": nw["savedRm"]})}</script>')
    return f'{nw["savedT"]} | Mappamondo', nw['savedNote'], 'saved', body, dict(noindex=True, scripts=off_scripts(l))


emit(lambda l: ['saved'], saved_builder, index=False)

# ---------------------------------------------------------------- pagine dinamiche (non indicizzate)
def dyn_builder(key, cid, label):
    def b(l, alts):
        t = T[l]
        return f'{t[label]} | Mappamondo', t['tag'], key, f'<div id="{cid}"><p class="note">…</p></div>', dict(noindex=True)
    return b


emit(lambda l: ['account'], dyn_builder('account', 'page-account', 'regT'), index=False)
emit(lambda l: ['user'], dyn_builder('user', 'page-user', 'mComm'), index=False)
emit(lambda l: ['experience'], dyn_builder('experience', 'page-exp', 'mComm'), index=False)
emit(lambda l: ['moderation'], dyn_builder('moderation', 'page-mod', 'rulesT'), index=False)
emit(lambda l: ['diaries'], dyn_builder('diaries', 'page-diaries', 'diT'), index=False)


def dyn2(key, cid, label):
    def bld(l, alts):
        return f'{EXTRA_I18N[l][label]} | Mappamondo', T[l]['tag'], key, f'<div id="{cid}"><p class="note">…</p></div>', dict(noindex=True)
    return bld


emit(lambda l: ['feed'], dyn2('feed', 'page-feed', 'feedT'), index=False)
emit(lambda l: ['notifications'], dyn2('notifications', 'page-notif', 'notT'), index=False)
emit(lambda l: ['team'], dyn2('team', 'page-team', 'teamT'), index=False)
emit(lambda l: ['diary'], dyn_builder('diaries', 'page-diary', 'diT'), index=False)

# ---------------------------------------------------------------- anteprime di esperienze e diari (da Supabase)
CITY_BY_ID = {ci['id']: (c, ci) for c in D for ci in c['c']}
MON = {'it': 'gen feb mar apr mag giu lug ago set ott nov dic', 'en': 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
       'es': 'ene feb mar abr may jun jul ago sep oct nov dic', 'fr': 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'}


def dfmt(d, l):
    y, m, dd = str(d)[:10].split('-')
    return f"{int(dd)} {MON[l].split()[int(m) - 1]} {y}"


def drange(a, b, l):
    if not a:
        return ''
    return dfmt(a, l) + (' – ' + dfmt(b, l) if b and b != a else '')


def stars(n):
    return '★' * max(1, min(5, int(n or 5)))


def excerpt(txt, n):
    txt = re.sub(r'\s+', ' ', txt or '').strip()
    return txt if len(txt) <= n else re.sub(r'\s+\S*$', '', txt[:n - 1]) + '…'


def photo_url(items):
    for it in items or []:
        u = (it or {}).get('u') or ''
        if u.startswith('http'):
            return u
    return None


def rlist_html(ic, label, arr, t):
    if not arr:
        return ''
    return (f'<div class="pl"><span class="lbl" style="margin:0">{e(t[label])}</span><ul>'
            + ''.join(f'<li>{ic} {e(x.get("n", ""))} <span class="tag">{"★" * max(1, min(5, int(x.get("r") or 5)))}</span></li>' for x in arr) + '</ul></div>')


def exp_preview(x):
    def b(l, alts):
        t = T[l]; p = x.get('profiles') or {}; user = p.get('username') or '?'
        co, ci = CITY_BY_ID.get(x['city_id'], (None, None))
        cn = ci['n'][l] if ci else x['city_id']
        con = co['n'][l] if co else ''
        title = SEO[l]['exp_t'].format(c=cn, u=user) + ' ' + stars(x['rating'])
        desc = excerpt(x['story'], 155)
        dr = drange(x.get('trip_start'), x.get('trip_end'), l)
        img = photo_url(x.get('photos'))
        guide = f'<a class="ic" href="{city_path(l, co, ci)}" style="text-decoration:none">📍 {e(SEO[l]["guide"].format(c=cn))}</a>' if ci else ''
        body = (f'<a class="back" href="{city_path(l, co, ci) if ci else path(l)}">{"← " + e(cn) if ci else e(t["back"])}</a><h1>{e(cn)}{", " + e(con) if con else ""}</h1>'
                f'<div class="meta"><b>{e(user)}</b> · <span class="sr">{stars(x["rating"])}</span>{" · " + e(dr) if dr else ""}</div>'
                f'<div class="box"><b>{e(t["lTrip"])}</b><div style="white-space:pre-wrap;margin-top:6px">{e(x["story"])}</div></div>'
                + (f'<p class="meta">{e(t["lBud"])}: <b>{e(x["budget_amount"])} {e(x.get("budget_currency") or "")}</b></p>' if x.get('budget_amount') is not None else '')
                + rlist_html('📍', 'lPl', x.get('places'), t) + rlist_html('🍽️', 'lEat', x.get('eat'), t) + rlist_html('🛏️', 'lStay', x.get('stay'), t)
                + ''.join(f'<figure class="fg"><img loading="lazy" alt="{e(ph.get("c") or cn)}" src="{e(ph["u"])}">' + (f'<figcaption>{e(ph.get("c"))}</figcaption>' if ph.get('c') else '') + '</figure>'
                          for ph in (x.get('photos') or []) if str(ph.get('u', '')).startswith('http'))
                + f'<p class="dact"><a class="btn" href="{path(l, "experience")}?id={x["id"]}">{e(SEO[l]["open_e"])}</a>{guide}</p>')
        ld = [{'@context': 'https://schema.org', '@type': 'Review', 'url': SITE + alts[l], 'inLanguage': l, 'datePublished': str(x.get('created_at', ''))[:10],
               'author': {'@type': 'Person', 'name': user}, 'reviewBody': excerpt(x['story'], 400),
               'reviewRating': {'@type': 'Rating', 'ratingValue': int(x.get('rating') or 5), 'bestRating': 5, 'worstRating': 1},
               'itemReviewed': {'@type': 'TouristDestination', 'name': cn, **({'containedInPlace': {'@type': 'Country', 'name': con}} if con else {})}}]
        return title, desc, 'community', body, dict(jsonld=ld, image=img, og_type='article')
    return b


def dia_preview(d, entries):
    def b(l, alts):
        t = T[l]; p = d.get('profiles') or {}; user = p.get('username') or '?'
        title = SEO[l]['dia_t'].format(t=d['title'], u=user)
        es = sorted(entries, key=lambda z: (z['entry_date'], z.get('created_at', '')))
        cities = [CITY_BY_ID[c] for c in (d.get('cities') or []) if c in CITY_BY_ID]
        first_photo = d.get('cover_url') if str(d.get('cover_url') or '').startswith('http') else next((photo_url(z.get('photos')) for z in es if photo_url(z.get('photos'))), None)
        desc = excerpt(d.get('summary') or (es[0]['body'] if es else d['title']), 155)
        dr = drange(d['start_date'], d.get('end_date'), l)
        chips = ''.join(f'<a class="lbl" style="margin:0;text-decoration:none" href="{city_path(l, co, ci)}">📍 {e(ci["n"][l])}</a>' for co, ci in cities)
        ph_n = sum(len(z.get('photos') or []) for z in es)
        tl = ''
        for z in es:
            n = (datetime.date.fromisoformat(z['entry_date']) - datetime.date.fromisoformat(d['start_date'])).days + 1
            cname = CITY_BY_ID[z['city_id']][1]['n'][l] if z.get('city_id') in CITY_BY_ID else ''
            tl += (f'<div class="te"><div class="meta"><b>{(e(t["diDay"]) + " " + str(n) + " · ") if n >= 1 else ""}{e(dfmt(z["entry_date"], l))}</b>'
                   + (f' · 📍 {e(cname)}' if cname else '') + (f' <span class="mood">{e(z["mood"])}</span>' if z.get('mood') else '') + '</div>'
                   + (f'<h3>{e(z["title"])}</h3>' if z.get('title') else '') + f'<div style="white-space:pre-wrap">{e(z["body"])}</div>'
                   + (f'<p class="chips">📍 {" · ".join(e(x) for x in z["places"])}</p>' if z.get('places') else '')
                   + ('<div class="pg2">' + ''.join(f'<figure><img loading="lazy" alt="{e(ph.get("c") or d["title"])}" src="{e(ph["u"])}">' + (f'<figcaption class="note">{e(ph.get("c"))}</figcaption>' if ph.get('c') else '') + '</figure>'
                                                     for ph in z['photos'] if str(ph.get('u', '')).startswith('http')) + '</div>' if z.get('photos') else '')
                   + (f'<p class="meta">💶 {e(z["spent_amount"])} {e(z.get("spent_currency") or "")}</p>' if z.get('spent_amount') else '') + '</div>')
        body = (f'<a class="back" href="{path(l, "diaries")}">{e(t["back"])} {e(t["diT"])}</a>'
                + (f'<img class="dcov" alt="{e(d["title"])}" src="{e(first_photo)}">' if first_photo else '') + f'<h1>{e(d["title"])}</h1>'
                f'<div class="meta"><b>{e(user)}</b> · {e(dr)}{" · " + e(t["diDone"]) if d.get("done") else ""}</div>'
                + (f'<p style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">{chips}</p>' if chips else '')
                + (f'<p style="white-space:pre-wrap">{e(d["summary"])}</p>' if d.get('summary') else '')
                + f'<div class="ds"><div><b>{len(es)}</b><span>{e(t["diDays"])}</span></div><div><b>{ph_n}</b><span>{e(t["lPh"])}</span></div></div>'
                + (f'<div class="tl">{tl}</div>' if tl else f'<p class="note">{e(t["diNoE"])}</p>')
                + f'<p class="dact"><a class="btn" href="{path(l, "diary")}?id={d["id"]}">{e(SEO[l]["open_d"])}</a></p>')
        ld = [{'@context': 'https://schema.org', '@type': 'BlogPosting', 'headline': d['title'], 'url': SITE + alts[l], 'inLanguage': l, 'datePublished': str(d.get('created_at', ''))[:10],
               'author': {'@type': 'Person', 'name': user}, 'description': desc, **({'image': first_photo} if first_photo else {})}]
        return title, desc, 'diaries', body, dict(jsonld=ld, image=first_photo, og_type='article')
    return b


n_prev = {'e': 0, 'd': 0}
for x in PREV_EXPS:
    emit(lambda l, x=x: ['e', x['id']], exp_preview(x), lastmod=str(x.get('created_at') or '')[:10]); n_prev['e'] += 1
for d in PREV_DIAS:
    emit(lambda l, d=d: ['d', d['id']], dia_preview(d, PREV_ENTS.get(d['id'], [])), lastmod=max([str(d.get('created_at') or '')[:10]] + [str(z.get('created_at') or '')[:10] for z in PREV_ENTS.get(d['id'], [])])); n_prev['d'] += 1

# ---------------------------------------------------------------- root, 404, sitemap, robots, search index
alts_root = {l: path(l) for l in LANGS}
root = f'''<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Mappamondo</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="{SITE}{alts_root['it']}">
{''.join(f'<link rel="alternate" hreflang="{k}" href="{SITE}{alts_root[k]}">' for k in LANGS)}<link rel="alternate" hreflang="x-default" href="{SITE}{alts_root['it']}">
<meta http-equiv="refresh" content="0;url={alts_root['it']}">
<script>var l=(function(){{try{{var s=localStorage.getItem('lang');if(s)return s}}catch(e){{}}return(navigator.language||'it').slice(0,2)}})();if(['it','en','es','fr'].indexOf(l)<0)l='it';location.replace('{BASE}/'+l+'/')</script>
</head><body><p>{''.join(f'<a href="{alts_root[k]}">{LANGNAME[k]}</a> ' for k in LANGS)}</p></body></html>'''
write('index.html', root)

write('404.html', f'''<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>404 | Mappamondo</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<script>(function(){{var p=location.pathname,B={jsj(BASE)},m;if(p.indexOf(B+'/')===0){{m=p.slice(B.length).match(/^\\/(it|en|es|fr)\\/(e|d)\\/([0-9a-f-]{{36}})\\/?$/i);if(m)location.replace(B+'/'+m[1]+'/'+(m[2]==='e'?'experience':'diary')+'/?id='+m[3])}}}})()</script>
<link rel="stylesheet" href="{BASE}/assets/site.css"></head><body><main><h1>404</h1>
<p>{''.join(f'<a class="btn" style="margin-right:8px" href="{alts_root[k]}">{LANGNAME[k]}</a>' for k in LANGS)}</p></main></body></html>''')

sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
for alts, lastmod in pages_for_sitemap:
    for l in LANGS:
        sm.append(f'<url><loc>{SITE}{alts[l]}</loc>' + (f'<lastmod>{lastmod}</lastmod>' if lastmod else '')   # solo date vere: con "oggi" ovunque Google le ignora
                 
                  + ''.join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}{alts[k]}"/>' for k in LANGS)
                  + f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}{alts["it"]}"/></url>')
sm.append('</urlset>')
write('sitemap.xml', '\n'.join(sm))
write('robots.txt', f'User-agent: *\nAllow: /\n\nSitemap: {SITE}{BASE}/sitemap.xml\n')
write('.nojekyll', '')

for l in LANGS:
    idx = []
    for c in D:
        idx.append({'n': c['n'][l], 'u': country_path(l, c), 'k': ' '.join(norm(c['n'][k]) for k in LANGS)})
        for ci in c['c']:
            idx.append({'n': f'{ci["n"][l]}, {c["n"][l]}', 'u': city_path(l, c, ci), 'k': ' '.join(norm(ci['n'][k]) for k in LANGS)})
    for c in D:                                                 # i posti delle guide complete, dopo stati e citta'
        for ci in c['c']:
            for p, *alt in zip(*(guide_page.places(GUIDES[ci['id']], k) for k in [l] + LANGS)) if ci['id'] in GUIDES else []:
                idx.append({'n': f'{p["n"]}, {ci["n"][l]}', 'u': f'{city_path(l, c, ci)}#p-{p["id"]}', 'k': ' '.join(dict.fromkeys(norm(' '.join([x['n'] for x in alt] + [p.get('q', '')])).replace(' · ', ' ').split()))})
    write(f'assets/search-{l}.json', json.dumps(idx, ensure_ascii=False))

os.makedirs(os.path.join(OUT, 'assets'), exist_ok=True)
for l in LANGS:
    i18n = dict(T[l]); i18n.update(EXTRA_I18N[l]); i18n.update(VID[l]); i18n.update(SAFE[l]); i18n.update(CSUM[l])
    write(f'assets/i18n-{l}.js', 'window.I18N=' + json.dumps(i18n, ensure_ascii=False) + ';')
    cities = {ci['id']: {'n': ci['n'][l], 'c': c['n'][l], 'u': city_path(l, c, ci)} for c in D for ci in c['c']}
    write(f'assets/cities-{l}.js', 'window.CITIES=' + json.dumps(cities, ensure_ascii=False) + ';')
shutil.copy(os.path.join(HERE, 'config.js'), os.path.join(OUT, 'assets', 'config.js'))
for f in ('site.css', 'site.js', 'globe.js', 'quiz.js', 'app.js', 'share.js', 'diaries.js', 'video.js', 'supabase.js', 'map.js', 'trip.js', 'offline.js', 'leaflet.js', 'leaflet.css', 'og-default.png'):
    shutil.copy(os.path.join(HERE, 'src', f), os.path.join(OUT, 'assets', f))

for cid, g in GUIDES.items():
    for f, to in guide_page.images(cid, g):
        dst = os.path.join(OUT, 'assets', 'guides', cid, to)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy(f, dst)

# ---------------------------------------------------------------- app installabile (PWA)
# le icone sono gia' pronte in src/ (niente Pillow: sul server di GitHub non c'e')
for px in (192, 512):
    shutil.copy(os.path.join(HERE, 'src', f'icon-{px}.png'), os.path.join(OUT, 'assets', f'icon-{px}.png'))
write('manifest.webmanifest', json.dumps({
    'name': 'Mappamondo', 'short_name': 'Mappamondo', 'start_url': f'{BASE}/', 'scope': f'{BASE}/', 'display': 'standalone',
    'background_color': '#0A1522', 'theme_color': '#0E7C86', 'description': T['it']['tag'],
    'icons': [{'src': f'{BASE}/assets/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
              {'src': f'{BASE}/assets/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]}, ensure_ascii=False))
write('sw.js', """// cache semplice: pagine e risorse visitate restano disponibili offline; i dati (Supabase) non vengono mai messi in cache
const V = 'mm-%s';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(k => k.add('%s/404.html')).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mm-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(k => k.put(r, c)); } return res; })
    .catch(() => caches.match(r, { ignoreVary: true }).then(m => m || caches.match(r, { ignoreVary: true, ignoreSearch: true }))   // le guide salvate (off-...) restano anche quando cambia la versione
      .then(m => m || (r.mode === 'navigate' ? caches.match('%s/' + (u.pathname.slice(%d).match(/^\\/(it|en|es|fr)\\//) || ['/it/'])[0].slice(1) + 'saved/').then(s => s || caches.match('%s/404.html')) : null))
      .then(m => m || Response.error())));
});
""" % (BUILD, BASE, BASE, len(BASE), BASE))


n_pages = len(pages_for_sitemap) * len(LANGS)
print(f'ok: {n_pages} pagine HTML ({len(pages_for_sitemap)} per lingua x {len(LANGS)} lingue) in {OUT}')
if A.fetch:
    print(f"anteprime create: {n_prev['e']} esperienze e {n_prev['d']} diari (x {len(LANGS)} lingue)")
