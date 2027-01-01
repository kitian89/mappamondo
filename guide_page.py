"""Guide complete delle città: legge guides/<id>.json e compone le sezioni della pagina.

Le foto stanno in guides/img/<id>/<posto>.webp, con autore e licenza in guides/img/<id>/credits.json.
Una foto senza crediti non viene pubblicata.
"""
import html, json, math, os
from trip_texts import TRIP
from urllib.parse import urlencode

HERE = os.path.dirname(os.path.abspath(__file__))
e = lambda s: html.escape(str(s), quote=True)

L = {
    'it': dict(must='Da non perdere', next='Avanti', more='Leggi tutto', less='Mostra meno', full='Guida completa', facts='Durata consigliata|Periodo migliore|Spesa media a persona', days1='1 giorno', daysN='{n} giorni', dayN='Giorno {n}', places='Da vedere', when='Quando andare', weather='Meteo durante l’anno', itin='Itinerari pronti', zones='Dove dormire', food='Cosa mangiare', move='Arrivare e muoversi',
               costs='Quanto costa', tips='Consigli pratici', map='Apri in Google Maps', route='Percorso su Google Maps', site='Sito ufficiale', tip='Consiglio', toc='In questa guida',
               temp='Temperature medie (°C)', tempS='Minima della notte e massima del giorno', rain='Pioggia (mm al mese)', table='Tutti i dati, mese per mese', month='Mese', mn='Min °C', mx='Max °C',
               rd='Giorni di pioggia', sun='Ore di sole', sea='Mare °C', season='Stagione', src='Medie 1991–2020 della stazione dell’aeroporto. Temperatura del mare indicativa.', perday='a persona al giorno',
               checked='Prezzi, orari e biglietti controllati il {d}. Possono cambiare: verifica sul sito ufficiale prima di partire.', photo='Foto', cut='ritagliata', stars=['Possibile', 'Buono', 'Ideale'],
               m='gen feb mar apr mag giu lug ago set ott nov dic'),
    'en': dict(must='Must-see', next='Next', more='Read more', less='Show less', full='Full guide', facts='Suggested stay|Best time|Average cost per person', days1='1 day', daysN='{n} days', dayN='Day {n}', places='What to see', when='When to go', weather='Weather through the year', itin='Ready-made itineraries', zones='Where to stay', food='What to eat', move='Getting there and around',
               costs='What it costs', tips='Practical tips', map='Open in Google Maps', route='Route on Google Maps', site='Official site', tip='Tip', toc='In this guide',
               temp='Average temperatures (°C)', tempS='Night-time low and daytime high', rain='Rainfall (mm per month)', table='All the data, month by month', month='Month', mn='Low °C', mx='High °C',
               rd='Rainy days', sun='Hours of sun', sea='Sea °C', season='Season', src='1991–2020 averages from the airport weather station. Sea temperatures are approximate.', perday='per person per day',
               checked='Prices, hours and tickets checked on {d}. They can change: check the official site before you go.', photo='Photo', cut='cropped', stars=['Possible', 'Good', 'Ideal'],
               m='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'),
    'es': dict(must='Imprescindible', next='Siguiente', more='Leer más', less='Mostrar menos', full='Guía completa', facts='Estancia recomendada|Mejor época|Gasto medio por persona', days1='1 día', daysN='{n} días', dayN='Día {n}', places='Qué ver', when='Cuándo ir', weather='El tiempo durante el año', itin='Itinerarios listos', zones='Dónde dormir', food='Qué comer', move='Llegar y moverse',
               costs='Cuánto cuesta', tips='Consejos prácticos', map='Abrir en Google Maps', route='Ruta en Google Maps', site='Web oficial', tip='Consejo', toc='En esta guía',
               temp='Temperaturas medias (°C)', tempS='Mínima de la noche y máxima del día', rain='Lluvia (mm al mes)', table='Todos los datos, mes a mes', month='Mes', mn='Mín. °C', mx='Máx. °C',
               rd='Días de lluvia', sun='Horas de sol', sea='Mar °C', season='Estación', src='Medias 1991–2020 de la estación del aeropuerto. Temperatura del mar orientativa.', perday='por persona y día',
               checked='Precios, horarios y billetes comprobados el {d}. Pueden cambiar: consulta la web oficial antes de viajar.', photo='Foto', cut='recortada', stars=['Posible', 'Bueno', 'Ideal'],
               m='ene feb mar abr may jun jul ago sep oct nov dic'),
    'fr': dict(must='Incontournable', next='Suivant', more='Lire la suite', less='Réduire', full='Guide complet', facts='Durée conseillée|Meilleure période|Budget moyen par personne', days1='1 jour', daysN='{n} jours', dayN='Jour {n}', places='À voir', when='Quand partir', weather='La météo au fil de l’année', itin='Itinéraires tout prêts', zones='Où dormir', food='Que manger', move='Arriver et se déplacer',
               costs='Combien ça coûte', tips='Conseils pratiques', map='Ouvrir dans Google Maps', route='Trajet sur Google Maps', site='Site officiel', tip='Conseil', toc='Dans ce guide',
               temp='Températures moyennes (°C)', tempS='Minimale de la nuit et maximale du jour', rain='Pluie (mm par mois)', table='Toutes les données, mois par mois', month='Mois', mn='Min °C', mx='Max °C',
               rd='Jours de pluie', sun='Heures de soleil', sea='Mer °C', season='Saison', src='Moyennes 1991–2020 de la station de l’aéroport. Température de la mer indicative.', perday='par personne et par jour',
               checked='Prix, horaires et billets vérifiés le {d}. Ils peuvent changer : consultez le site officiel avant de partir.', photo='Photo', cut='recadrée', stars=['Possible', 'Bien', 'Idéal'],
               m='janv févr mars avr mai juin juil août sept oct nov déc'),
}
TABS = {   # etichette brevi: prime tre tab, poi la tab Consigli | e le parti che contiene
    'it': ('Da vedere|Itinerari|Quando', 'Consigli', 'Dormire|Mangiare|Muoversi|Costi|Pratici'),
    'en': ('See|Itineraries|When', 'Tips', 'Stay|Eat|Transport|Costs|Practical'),
    'es': ('Qué ver|Itinerarios|Cuándo', 'Consejos', 'Dormir|Comer|Moverse|Costes|Prácticos'),
    'fr': ('À voir|Itinéraires|Quand', 'Conseils', 'Dormir|Manger|Transports|Coûts|Pratiques'),
}
MAP_T = {   # pulsante, avviso, titolo, scheda, fuori citta', torna, errore, legenda
    'it': dict(btn='Mostra la mappa dei posti', note='Lo sfondo arriva da OpenStreetMap: premendo il pulsante, il tuo indirizzo IP viene visto dal suo servizio.', title='Mappa dei posti', card='Vedi la scheda', far='Fuori città:', back='Torna alla città', err='La mappa non si è caricata. Controlla la connessione e riprova.', leg='Altri posti'),
    'en': dict(btn='Show the map of places', note='The background comes from OpenStreetMap: when you press the button, its service sees your IP address.', title='Map of places', card='See details', far='Out of town:', back='Back to the city', err='The map did not load. Check your connection and try again.', leg='Other places'),
    'es': dict(btn='Mostrar el mapa de lugares', note='El fondo viene de OpenStreetMap: al pulsar el botón, su servicio ve tu dirección IP.', title='Mapa de lugares', card='Ver la ficha', far='Fuera de la ciudad:', back='Volver a la ciudad', err='El mapa no se ha cargado. Comprueba la conexión e inténtalo de nuevo.', leg='Otros lugares'),
    'fr': dict(btn='Afficher la carte des lieux', note='Le fond vient d’OpenStreetMap : en appuyant sur le bouton, votre adresse IP est vue par ce service.', title='Carte des lieux', card='Voir la fiche', far='Hors de la ville :', back='Retour à la ville', err='La carte ne s’est pas chargée. Vérifiez votre connexion et réessayez.', leg='Autres lieux'),
}
SEASONS = [(2, 3, 4), (5, 6, 7), (8, 9, 10), (11, 0, 1)]   # primavera, estate, autunno, inverno; a sud dell'equatore si parte da settembre


def load(cid):
    p = os.path.join(HERE, 'guides', cid + '.json')
    if not os.path.exists(p):
        return None
    g = json.load(open(p, encoding='utf-8'))
    c = os.path.join(HERE, 'guides', 'img', cid, 'credits.json')
    g['credits'] = json.load(open(c, encoding='utf-8')) if os.path.exists(c) else {}
    return g


def images(cid, g):
    """Foto da copiare, solo quelle con i crediti: (file, percorso di arrivo). In s/ le miniature quadrate per il telefono."""
    return [(os.path.join(HERE, 'guides', 'img', cid, d, k + '.webp'), os.path.join(d, k + '.webp')) for k in g['credits'] for d in ('', 's')]


def intro(g, l):
    """Riepilogo a colpo d'occhio e introduzione (sul telefono accorciata da site.js)."""
    t, tx = L[l], g[l]
    facts = ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in zip(t['facts'].split('|'), tx['facts'], strict=True))
    # avviso datato (facoltativo): per i paesi con regole o rischi particolari, sempre visibile sopra le tab
    nt = tx.get('notice')
    nt = (f'<aside class="gnt"><b>{e(nt["title"])}</b>' + ''.join(f'<p>{e(x)}</p>' for x in nt['text'])
          + f'<p><a href="{e(nt["url"])}" rel="noopener" target="_blank">{e(nt["link"])}</a></p></aside>') if nt else ''
    return (nt + f'<div id="gi">{"".join(f"<p>{e(x)}</p>" for x in tx["intro"])}</div><button type="button" id="gim" aria-controls="gi" aria-expanded="false" data-less="{e(t["less"])}" hidden>{e(t["more"])}</button>'
            f'<dl class="gf">{facts}</dl>')


def cover(cid, g, base, lazy=''):
    """Foto della scheda. Quelle verticali (torri, statue) si vedono intere: ai lati continua il bordo della foto, allungato e sfocato."""
    k = g.get('cover') or g['places'][0]['id']
    c = g['credits'].get(k)
    if not c:
        return ''
    img = f'<img src="{base}/assets/guides/{cid}/{k}.webp" alt=""{lazy} width="{c["w"]}" height="{c["h"]}">'
    return f'<div class="cfit">{img}{img}{img}</div>' if c['w'] < c['h'] else img


def mini(cid, g, l, href, name, sub, base, tags, teaser):
    """Scheda piccola con foto, nome e stato (home e Destinazioni)."""
    img = cover(cid, g, base, ' loading="lazy"')
    tz = f'<i>{e(g[l]["teaser"])}</i>' if teaser else ''
    return f'<a class="ctile mini" data-tags="{e(" ".join(tags))}" href="{href}">{img}<span><b>{e(name)}</b><span>{e(sub)}</span>{tz}</span></a>'


def card(cid, g, l, href, name, base):
    """Scheda della citta' nella pagina dello stato."""
    img = cover(cid, g, base)
    return f'<a class="ctile" href="{href}">{img}<span><b>{e(name)}</b><span>{e(g[l]["teaser"])}</span><em>{e(L[l]["full"])} →</em></span></a>'


def places(g, l):
    """Posti con il nome nella lingua l: `n` puo' essere un testo unico o un dizionario per lingua (per la mappa vale `q`)."""
    return [{**p, 'n': p['n'][l] if isinstance(p['n'], dict) else p['n']} for p in g['places']]


def maps(p, city):
    return 'https://www.google.com/maps/search/?' + urlencode({'api': 1, 'query': f'{p.get("q", p["n"])}, {p["a"]}' + ('' if p.get('out') else f', {city}')})


def route(ps, city, mode='transit'):
    # le tappe extra ("stops") hanno gia' il nome completo; una gita fuori citta' va con i mezzi fino alla meta
    q = [f'{p.get("q", p["n"])}, {city}' if 'id' in p and not p.get('out') else p['q'] for p in ps]
    far = [x for x, p in zip(q, ps) if p.get('out')]
    if far:
        return 'https://www.google.com/maps/dir/?' + urlencode({'api': 1, 'origin': q[0], 'destination': far[-1], 'travelmode': mode})
    a = {'api': 1, 'origin': q[0], 'destination': q[-1]}
    if len(q) > 2:
        a['waypoints'] = '|'.join(q[1:-1])
    return 'https://www.google.com/maps/dir/?' + urlencode(a)


def fmt_date(iso, l):
    y, m, d = iso.split('-')
    return f'{int(d)} {L[l]["m"].split()[int(m) - 1]} {y}'


def r0(x):
    return str(math.floor(x + .5)).replace('-', '−')


def num(x, l):
    s = f'{x:.1f}'
    return s if l == 'en' else s.replace('.', ',')


def weather(g, t, tx, l):
    c, ms = g['climate'], t['m'].split()
    lo, hi = min(c['min']), max(c['max'])
    lo = lo - (hi - lo) * .12 if lo < 0 else 0   # sotto zero serve spazio per i numeri sotto le barre
    top, sea = max(c['rain']), c.get('sea')  # 'sea' manca per le città lontane dal mare
    cols = rains = rows = ''
    for i, m in enumerate(ms):
        a, b, r = c['min'][i], c['max'][i], c['rain'][i]
        bot, h = (a - lo) / (hi - lo) * 100, (b - a) / (hi - lo) * 100
        cols += (f'<li title="{e(m)}: {num(a, l)}–{num(b, l)} °C"><span class="wp"><i class="wt" style="bottom:{bot:.1f}%;height:{h:.1f}%"><b>{r0(b)}</b><em>{r0(a)}</em></i></span><small>{e(m)}</small></li>')
        rains += (f'<li title="{e(m)}: {num(r, l)} mm"><span class="wp"><i class="wr" style="bottom:0;height:{r / top * 100:.1f}%"><b>{r0(r)}</b></i></span><small>{e(m)}</small></li>')
        td = f'<td>{c["sea"][i]}</td>' if sea else ''
        rows += (f'<tr><th scope="row">{e(m)}</th><td>{num(a, l)}</td><td>{num(b, l)}</td><td>{num(r, l)}</td><td>{num(c["days"][i], l)}</td><td>{c["sun"][i]}</td>{td}</tr>')
    ss, sep = '', '\u00a0:' if l == 'fr' else ':'
    south = c['max'][0] > c['max'][6]
    for (name, txt), idx in zip(tx['seasons'], SEASONS[2:] + SEASONS[:2] if south else SEASONS):
        av = lambda k: sum(c[k][i] for i in idx) / 3
        ms_ = f' · {t["sea"].split(" ")[0]}{sep} {r0(av("sea"))} °C' if sea else ''
        ss += (f'<div class="box"><h3>{e(name)}</h3><p class="wn">{r0(av("min"))}{"–" if av("min") >= 0 else " / "}{r0(av("max"))} °C</p><p>{e(txt)}</p>'
               f'<p class="note">{t["rain"].split(" (")[0]}{sep} {sum(c["rain"][i] for i in idx):.0f} mm{ms_}</p></div>')
    th = f'<th scope="col">{e(t["sea"])}</th>' if sea else ''
    return (f'<div class="g2">{ss}</div>'
            f'<div class="box"><h3>{e(t["temp"])}</h3><p class="note">{e(t["tempS"])}</p><ol class="wc">{cols}</ol></div>'
            f'<div class="box"><h3>{e(t["rain"])}</h3><ol class="wc wcr">{rains}</ol></div>'
            f'<details class="box"><summary>{e(t["table"])}</summary><div class="wtb"><table><thead><tr><th scope="col">{e(t["month"])}</th><th scope="col">{e(t["mn"])}</th><th scope="col">{e(t["mx"])}</th>'
            f'<th scope="col">mm</th><th scope="col">{e(t["rd"])}</th><th scope="col">{e(t["sun"])}</th>{th}</tr></thead><tbody>{rows}</tbody></table></div></details>'
            f'<p class="note">{e(tx.get("src", t["src"]))}</p>')


def gmap(cid, g, l, ps, base):
    """Mappa dei posti (src/map.js): finche' non si preme il pulsante non si contatta nessun servizio esterno."""
    t = MAP_T[l]
    pts = [{'id': p['id'], 'n': p['n'], 'll': p['ll'], 'href': '#p-' + p['id'], **({'out': 1} if p.get('out') else {}), **({'best': 1, 'must': 1, 'sub': L[l]['must']} if i < g.get('must', 0) else {}),
            **({'img': f'{base}/assets/guides/{cid}/s/{p["id"]}.webp'} if p['id'] in g['credits'] else {})} for i, p in enumerate(ps)]
    js = json.dumps({'c': cid, 'd': g['quiz']['days'][0], 'p': pts, 't': {k: t[k] for k in ('title', 'card', 'far', 'back', 'err')}}, ensure_ascii=False).replace('<', '\\u003c')
    return (f'<div id="gmap" hidden><button type="button">🗺️ {e(t["btn"])}</button><p class="note mleg"><span><i class="pin best"></i>{e(L[l]["must"])}</span><span><i class="pin"></i>{e(t["leg"])}</span></p>'
            f'<p class="note">{e(t["note"])}</p></div><script>window.GMAP={js}</script>')


def trip_data(cid, g, l, city, base):
    """Dati per "Il mio viaggio": posti (e tappe degli itinerari, `st`) con posizione e testo di ricerca per Google Maps."""
    img = lambda k: f'{base}/assets/guides/{cid}/s/{k}.webp' if k in g['credits'] else ''
    ps = [{'id': p['id'], 'n': p['n'], 'a': p['a'], 'll': p['ll'], 'img': img(p['id']), 'q': f'{p.get("q", p["n"])}, ' + (p['a'] if p.get('out') else city),
           **({'out': 1} if p.get('out') else {}), **({'must': 1} if i < g.get('must', 0) else {})} for i, p in enumerate(places(g, l))]
    ps += [{'id': k, 'n': s['n'], 'll': s['ll'], 'q': s['q'], 'st': 1} for k, s in g.get('stops', {}).items()]
    return {'ph': cover(cid, g, base, ' loading="lazy"'), 'img': f'{base}/assets/guides/{cid}/{g.get("cover") or g["places"][0]["id"]}.webp', 'days': g['quiz']['days'][0], 'p': ps, 'plans': [[g['itin'][i] for i in ds] for ds in g['plans']]}


def render(cid, g, l, city, base):
    """Restituisce (indice, sezioni) in HTML."""
    t, tx = L[l], g[l]
    ps = places(g, l)
    by = {p['id']: p for p in ps}
    sec = []

    out = ''
    for i, p in enumerate(ps):   # in ordine di importanza; i primi `must` hanno l'etichetta
        best = f'<em class="pill best">{e(t["must"])}</em>' if i < g.get('must', 0) else ''
        d, tip, short, more = tx['places'][p['id']]
        cr, fig, th = g['credits'].get(p['id']), '', ''
        if cr:
            lic = f'<a href="{e(cr["license_url"])}" rel="noopener" target="_blank">{e(cr["license"])}</a>' if cr.get('license_url') else e(cr['license'])
            crop = ' class="crop"' if cr['w'] < 1.3 * cr['h'] and not p.get('tall') else ''   # sul telefono si accorcia; non i soggetti alti (`tall`)
            fig = (f'<figure{crop}><img src="{base}/assets/guides/{cid}/{p["id"]}.webp" alt="{e(p["n"])}" width="{cr["w"]}" height="{cr["h"]}" loading="lazy" decoding="async">'
                   f'<figcaption>{e(t["photo"])} · <a href="{e(cr["source"])}" rel="noopener" target="_blank">{e(cr["author"])}</a>, {lic}{" (" + t["cut"] + ")" if cr.get("edited") else ""}</figcaption></figure>')
        if cr:
            th = f'<img src="{base}/assets/guides/{cid}/s/{p["id"]}.webp" alt="" width="192" height="192" loading="lazy" decoding="async">'
        site = f'<a href="{e(p["u"])}" rel="noopener" target="_blank">{e(t["site"])}</a>' if p['u'] else ''
        out += (f'<article class="gp" id="p-{p["id"]}"><button type="button" class="gph" aria-expanded="false">{th}<span>{best}<b>{e(p["n"])}</b><small>{e(short)}</small></span></button>{fig}<div class="gb2"><h3>{best}{e(p["n"])}</h3><p>{e(d)}</p><p>{e(more)}</p><p class="gt"><b>{e(t["tip"])}.</b> {e(tip)}</p>'
                f'<p class="ga">📍 {e(p["a"])}</p><p class="gl2"><a href="{e(maps(p, city))}" rel="noopener" target="_blank">{e(t["map"])}</a>{site}</p><p class="tadd"><button type="button" class="ic" data-trip="{p["id"]}" hidden></button> <a class="tsee" data-k="{p["id"]}" href="{base}/{l}/trip/" hidden>{e(TRIP[l]["see"])} →</a></p></div></article>')
    sec.append(('places', gmap(cid, g, l, ps, base) + f'<div class="gps">{out}</div>'))

    # un blocco solo: si sceglie la durata e si vede l'itinerario completo, giorno per giorno (niente JavaScript)
    allst = {**g.get('stops', {}), **by}

    def stop(x):
        p = allst[x]
        if x in by:
            return f'<li><a href="#p-{x}">{e(p["n"])}</a></li>'
        return f'<li><a href="{e("https://www.google.com/maps/search/?" + urlencode({"api": 1, "query": p["q"]}))}" rel="noopener" target="_blank">{e(p["n"])}</a></li>'

    def day(i, n):
        (a, b), ids = tx['itin'][i], g['itin'][i]
        head = f'<span class="dn">{e(t["dayN"].format(n=n))}</span> {e(a)}' if n else e(a)
        return (f'<li class="iday"><div><h3>{head}</h3><p>{e(b)}</p><p><a href="{e(route([allst[x] for x in ids], city, g.get("far", "transit")))}" rel="noopener" target="_blank">{e(t["route"])}</a></p></div>'
                '<ol class="stops">' + ''.join(map(stop, ids)) + '</ol></li>')
    radios = labels = plans = ''
    for k, ds in enumerate(g['plans'], 1):
        name = t['days1'] if len(ds) == 1 else t['daysN'].format(n=len(ds))
        radios += f'<input type="radio" name="plan" id="pl-{k}" aria-label="{e(name)}"{" checked" if k == 1 else ""}>'
        labels += f'<label for="pl-{k}">{e(name)}</label>'
        plans += (f'<div class="plan"><h3 class="ponly">{e(name)}</h3><ol>{"".join(day(i, n if len(ds) > 1 else 0) for n, i in enumerate(ds, 1))}</ol>'
                  f'<p class="puse"><a class="btn" href="{base}/{l}/trip/?c={cid}&amp;p={k - 1}">🧳 {e(TRIP[l]["use"])}</a></p></div>')
    sec.append(('itin', f'<div class="plans">{radios}<div class="seg">{labels}</div><div class="box">{plans}</div></div>'))
    sec.append(('when', '<div class="g2">' + ''.join(
        f'<div class="box"><span class="pill{" best" if s == 3 else ""}">{e(t["stars"][s - 1])}</span><h3>{e(a)}</h3><p>{e(b)}</p></div>' for (a, b), s in zip(tx['when'], g['when_stars'])) + '</div>'
                # il meteo e' un di piu': chiuso, si apre con un tocco o con il link #g-weather
                + f'<details class="wx" id="g-weather"><summary>{e(t["weather"])}</summary>{weather(g, t, tx, l)}</details>'))
    sec.append(('zones', '<div class="g2">' + ''.join(f'<div class="box"><h3>{e(a)}</h3><p>{e(b)}</p></div>' for a, b in zip(g['zones'], tx['zones'])) + '</div>'))
    sec.append(('food', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in zip(g['food'], tx['food'])) + f'</dl><p>{e(tx["foodtip"])}</p>'))
    sec.append(('move', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in tx['move']) + '</dl>'))
    sec.append(('costs', '<div class="g2 g3">' + ''.join(f'<div class="box"><h3>{e(a)}</h3><p class="wn">{e(b)}</p><p class="note">{e(t["perday"])}</p><p>{e(c)}</p></div>' for a, b, c in tx['costs']) + f'</div><p>{e(tx["costnote"])}</p>'))
    sec.append(('tips', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in tx['tips']) + '</dl>'))

    # senza JavaScript restano link alle sezioni, tutte visibili; site.js li trasforma in tab.
    # Le ultime cinque sezioni stanno dentro la tab Consigli (#g-info), con un secondo gruppo di tab.
    tabs, info, parts = TABS[l][0].split('|'), TABS[l][1], TABS[l][2].split('|')
    names = tabs + parts
    assert len(names) == len(sec)
    on = lambda i: ' class="on"' if i == 0 else ''
    links = lambda xs: ''.join(f'<a id="t-{k}" href="#g-{k}"{on(i)}>{e(n)}</a>' for i, (k, n) in enumerate(xs))

    def block(i, cls):
        k, h = sec[i]
        nx = f'<p class="gn"><a href="#g-{sec[i + 1][0]}">{e(t["next"])}{chr(160) if l == "fr" else ""}: {e(names[i + 1])} →</a></p>' if i + 1 < len(sec) else ''
        return f'<section class="{cls}" id="g-{k}"><h2>{e(t[k])}</h2>{h}{nx}</section>'
    n = len(tabs)
    toc = ("<script>document.documentElement.classList.add('js')</script>"
           f'<nav class="gtoc" aria-label="{e(t["toc"])}">{links([(sec[i][0], tabs[i]) for i in range(n)] + [("info", info)])}</nav>')
    body = (''.join(block(i, 'gs on' if i == 0 else 'gs') for i in range(n))
            + f'<section class="gs" id="g-info"><nav class="seg gsub" aria-label="{e(info)}">{links([(sec[n + i][0], p) for i, p in enumerate(parts)])}</nav>'
            + ''.join(block(n + i, 'gu on' if i == 0 else 'gu') for i in range(len(parts))) + '</section>')
    return toc, body + f'<p class="note">{e(t["checked"].format(d=fmt_date(g["checked"], l)))}</p>'
