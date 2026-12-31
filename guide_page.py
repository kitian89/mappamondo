"""Guide complete delle città: legge guides/<id>.json e compone le sezioni della pagina.

Le foto stanno in guides/img/<id>/<posto>.webp, con autore e licenza in guides/img/<id>/credits.json.
Una foto senza crediti non viene pubblicata.
"""
import html, json, os
from urllib.parse import urlencode

HERE = os.path.dirname(os.path.abspath(__file__))
e = lambda s: html.escape(str(s), quote=True)

L = {
    'it': dict(days1='1 giorno', daysN='{n} giorni', dayN='Giorno {n}', places='Da vedere', when='Quando andare', weather='Meteo durante l’anno', itin='Itinerari pronti', zones='Dove dormire', food='Cosa mangiare', move='Arrivare e muoversi',
               costs='Quanto costa', tips='Consigli pratici', map='Apri in Google Maps', route='Percorso su Google Maps', site='Sito ufficiale', tip='Consiglio', toc='In questa guida',
               temp='Temperature medie (°C)', tempS='Minima della notte e massima del giorno', rain='Pioggia (mm al mese)', table='Tutti i dati, mese per mese', month='Mese', mn='Min °C', mx='Max °C',
               rd='Giorni di pioggia', sun='Ore di sole', sea='Mare °C', season='Stagione', src='Medie 1991–2020 della stazione dell’aeroporto. Temperatura del mare indicativa.', perday='a persona al giorno',
               checked='Prezzi, orari e biglietti controllati il {d}. Possono cambiare: verifica sul sito ufficiale prima di partire.', photo='Foto', cut='ritagliata', stars=['Possibile', 'Buono', 'Ideale'],
               m='gen feb mar apr mag giu lug ago set ott nov dic'),
    'en': dict(days1='1 day', daysN='{n} days', dayN='Day {n}', places='What to see', when='When to go', weather='Weather through the year', itin='Ready-made itineraries', zones='Where to stay', food='What to eat', move='Getting there and around',
               costs='What it costs', tips='Practical tips', map='Open in Google Maps', route='Route on Google Maps', site='Official site', tip='Tip', toc='In this guide',
               temp='Average temperatures (°C)', tempS='Night-time low and daytime high', rain='Rainfall (mm per month)', table='All the data, month by month', month='Month', mn='Low °C', mx='High °C',
               rd='Rainy days', sun='Hours of sun', sea='Sea °C', season='Season', src='1991–2020 averages from the airport weather station. Sea temperatures are approximate.', perday='per person per day',
               checked='Prices, hours and tickets checked on {d}. They can change: check the official site before you go.', photo='Photo', cut='cropped', stars=['Possible', 'Good', 'Ideal'],
               m='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'),
    'es': dict(days1='1 día', daysN='{n} días', dayN='Día {n}', places='Qué ver', when='Cuándo ir', weather='El tiempo durante el año', itin='Itinerarios listos', zones='Dónde dormir', food='Qué comer', move='Llegar y moverse',
               costs='Cuánto cuesta', tips='Consejos prácticos', map='Abrir en Google Maps', route='Ruta en Google Maps', site='Web oficial', tip='Consejo', toc='En esta guía',
               temp='Temperaturas medias (°C)', tempS='Mínima de la noche y máxima del día', rain='Lluvia (mm al mes)', table='Todos los datos, mes a mes', month='Mes', mn='Mín. °C', mx='Máx. °C',
               rd='Días de lluvia', sun='Horas de sol', sea='Mar °C', season='Estación', src='Medias 1991–2020 de la estación del aeropuerto. Temperatura del mar orientativa.', perday='por persona y día',
               checked='Precios, horarios y billetes comprobados el {d}. Pueden cambiar: consulta la web oficial antes de viajar.', photo='Foto', cut='recortada', stars=['Posible', 'Bueno', 'Ideal'],
               m='ene feb mar abr may jun jul ago sep oct nov dic'),
    'fr': dict(days1='1 jour', daysN='{n} jours', dayN='Jour {n}', places='À voir', when='Quand partir', weather='La météo au fil de l’année', itin='Itinéraires tout prêts', zones='Où dormir', food='Que manger', move='Arriver et se déplacer',
               costs='Combien ça coûte', tips='Conseils pratiques', map='Ouvrir dans Google Maps', route='Trajet sur Google Maps', site='Site officiel', tip='Conseil', toc='Dans ce guide',
               temp='Températures moyennes (°C)', tempS='Minimale de la nuit et maximale du jour', rain='Pluie (mm par mois)', table='Toutes les données, mois par mois', month='Mois', mn='Min °C', mx='Max °C',
               rd='Jours de pluie', sun='Heures de soleil', sea='Mer °C', season='Saison', src='Moyennes 1991–2020 de la station de l’aéroport. Température de la mer indicative.', perday='par personne et par jour',
               checked='Prix, horaires et billets vérifiés le {d}. Ils peuvent changer : consultez le site officiel avant de partir.', photo='Photo', cut='recadrée', stars=['Possible', 'Bien', 'Idéal'],
               m='janv févr mars avr mai juin juil août sept oct nov déc'),
}
TABS = {   # etichette brevi delle tab, nell'ordine delle sezioni
    'it': 'Da vedere|Quando|Meteo|Itinerari|Dormire|Mangiare|Muoversi|Costi|Consigli',
    'en': 'See|When|Weather|Itineraries|Stay|Eat|Transport|Costs|Tips',
    'es': 'Qué ver|Cuándo|Tiempo|Itinerarios|Dormir|Comer|Moverse|Costes|Consejos',
    'fr': 'À voir|Quand|Météo|Itinéraires|Dormir|Manger|Transports|Coûts|Conseils',
}
SEASONS = [(2, 3, 4), (5, 6, 7), (8, 9, 10), (11, 0, 1)]


def load(cid):
    p = os.path.join(HERE, 'guides', cid + '.json')
    if not os.path.exists(p):
        return None
    g = json.load(open(p, encoding='utf-8'))
    c = os.path.join(HERE, 'guides', 'img', cid, 'credits.json')
    g['credits'] = json.load(open(c, encoding='utf-8')) if os.path.exists(c) else {}
    return g


def images(cid, g):
    """File delle foto da copiare: solo quelle con i crediti."""
    return [os.path.join(HERE, 'guides', 'img', cid, k + '.webp') for k in g['credits']]


def maps(p, city):
    return 'https://www.google.com/maps/search/?' + urlencode({'api': 1, 'query': f'{p.get("q", p["n"])}, {p["a"]}' + ('' if p.get('out') else f', {city}')})


def route(ps, city):
    # le tappe extra ("stops") hanno gia' il nome completo; una gita fuori citta' va con i mezzi fino alla meta
    q = [f'{p.get("q", p["n"])}, {city}' if 'id' in p and not p.get('out') else p['q'] for p in ps]
    far = [x for x, p in zip(q, ps) if p.get('out')]
    if far:
        return 'https://www.google.com/maps/dir/?' + urlencode({'api': 1, 'origin': q[0], 'destination': far[0], 'travelmode': 'transit'})
    a = {'api': 1, 'origin': q[0], 'destination': q[-1]}
    if len(q) > 2:
        a['waypoints'] = '|'.join(q[1:-1])
    return 'https://www.google.com/maps/dir/?' + urlencode(a)


def fmt_date(iso, l):
    y, m, d = iso.split('-')
    return f'{int(d)} {L[l]["m"].split()[int(m) - 1]} {y}'


def r0(x):
    return int(x + .5)


def num(x, l):
    s = f'{x:.1f}'
    return s if l == 'en' else s.replace('.', ',')


def weather(g, t, tx, l):
    c, ms = g['climate'], t['m'].split()
    lo, hi = min(0, min(c['min'])), max(c['max'])
    top = max(c['rain'])
    cols = rains = rows = ''
    for i, m in enumerate(ms):
        a, b, r = c['min'][i], c['max'][i], c['rain'][i]
        bot, h = (a - lo) / (hi - lo) * 100, (b - a) / (hi - lo) * 100
        cols += (f'<li title="{e(m)}: {num(a, l)}–{num(b, l)} °C"><span class="wp"><i class="wt" style="bottom:{bot:.1f}%;height:{h:.1f}%"><b>{r0(b)}</b><em>{r0(a)}</em></i></span><small>{e(m)}</small></li>')
        rains += (f'<li title="{e(m)}: {num(r, l)} mm"><span class="wp"><i class="wr" style="bottom:0;height:{r / top * 100:.1f}%"><b>{r0(r)}</b></i></span><small>{e(m)}</small></li>')
        rows += (f'<tr><th scope="row">{e(m)}</th><td>{num(a, l)}</td><td>{num(b, l)}</td><td>{num(r, l)}</td><td>{num(c["days"][i], l)}</td><td>{c["sun"][i]}</td><td>{c["sea"][i]}</td></tr>')
    ss, sep = '', '\u00a0:' if l == 'fr' else ':'
    for (name, txt), idx in zip(tx['seasons'], SEASONS):
        av = lambda k: sum(c[k][i] for i in idx) / 3
        ss += (f'<div class="box"><h3>{e(name)}</h3><p class="wn">{r0(av("min"))}–{r0(av("max"))} °C</p><p>{e(txt)}</p>'
               f'<p class="note">{t["rain"].split(" (")[0]}{sep} {sum(c["rain"][i] for i in idx):.0f} mm · {t["sea"].split(" ")[0]}{sep} {r0(av("sea"))} °C</p></div>')
    return (f'<div class="g2">{ss}</div>'
            f'<div class="box"><h3>{e(t["temp"])}</h3><p class="note">{e(t["tempS"])}</p><ol class="wc">{cols}</ol></div>'
            f'<div class="box"><h3>{e(t["rain"])}</h3><ol class="wc wcr">{rains}</ol></div>'
            f'<details class="box"><summary>{e(t["table"])}</summary><div class="wtb"><table><thead><tr><th scope="col">{e(t["month"])}</th><th scope="col">{e(t["mn"])}</th><th scope="col">{e(t["mx"])}</th>'
            f'<th scope="col">mm</th><th scope="col">{e(t["rd"])}</th><th scope="col">{e(t["sun"])}</th><th scope="col">{e(t["sea"])}</th></tr></thead><tbody>{rows}</tbody></table></div></details>'
            f'<p class="note">{e(t["src"])}</p>')


def render(cid, g, l, city, base):
    """Restituisce (indice, sezioni) in HTML."""
    t, tx = L[l], g[l]
    by = {p['id']: p for p in g['places']}
    sec = []

    out = ''
    for p in g['places']:
        d, tip = tx['places'][p['id']]
        cr, fig = g['credits'].get(p['id']), ''
        if cr:
            lic = f'<a href="{e(cr["license_url"])}" rel="noopener" target="_blank">{e(cr["license"])}</a>' if cr.get('license_url') else e(cr['license'])
            fig = (f'<figure><img src="{base}/assets/guides/{cid}/{p["id"]}.webp" alt="{e(p["n"])}" width="{cr["w"]}" height="{cr["h"]}" loading="lazy" decoding="async">'
                   f'<figcaption>{e(t["photo"])} · <a href="{e(cr["source"])}" rel="noopener" target="_blank">{e(cr["author"])}</a>, {lic}{" (" + t["cut"] + ")" if cr.get("edited") else ""}</figcaption></figure>')
        site = f'<a href="{e(p["u"])}" rel="noopener" target="_blank">{e(t["site"])}</a>' if p['u'] else ''
        out += (f'<article class="gp" id="p-{p["id"]}">{fig}<div class="gb2"><h3>{e(p["n"])}</h3><p>{e(d)}</p><p class="gt"><b>{e(t["tip"])}.</b> {e(tip)}</p>'
                f'<p class="ga">📍 {e(p["a"])}</p><p class="gl2"><a href="{e(maps(p, city))}" rel="noopener" target="_blank">{e(t["map"])}</a>{site}</p></div></article>')
    sec.append(('places', f'<div class="gps">{out}</div>'))

    sec.append(('when', '<div class="g2">' + ''.join(
        f'<div class="box"><span class="pill{" best" if s == 3 else ""}">{e(t["stars"][s - 1])}</span><h3>{e(a)}</h3><p>{e(b)}</p></div>' for (a, b), s in zip(tx['when'], g['when_stars'])) + '</div>'))
    sec.append(('weather', weather(g, t, tx, l)))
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
        return (f'<li class="iday"><div><h3>{head}</h3><p>{e(b)}</p><p><a href="{e(route([allst[x] for x in ids], city))}" rel="noopener" target="_blank">{e(t["route"])}</a></p></div>'
                '<ol class="stops">' + ''.join(map(stop, ids)) + '</ol></li>')
    radios = labels = plans = ''
    for k, ds in enumerate(g['plans'], 1):
        name = t['days1'] if len(ds) == 1 else t['daysN'].format(n=len(ds))
        radios += f'<input type="radio" name="plan" id="pl-{k}" aria-label="{e(name)}"{" checked" if k == 1 else ""}>'
        labels += f'<label for="pl-{k}">{e(name)}</label>'
        plans += f'<ol class="plan">{"".join(day(i, n if len(ds) > 1 else 0) for n, i in enumerate(ds, 1))}</ol>'
    sec.append(('itin', f'<div class="plans">{radios}<div class="seg">{labels}</div><div class="box">{plans}</div></div>'))
    sec.append(('zones', '<div class="g2">' + ''.join(f'<div class="box"><h3>{e(a)}</h3><p>{e(b)}</p></div>' for a, b in zip(g['zones'], tx['zones'])) + '</div>'))
    sec.append(('food', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in zip(g['food'], tx['food'])) + f'</dl><p>{e(tx["foodtip"])}</p>'))
    sec.append(('move', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in tx['move']) + '</dl>'))
    sec.append(('costs', '<div class="g2 g3">' + ''.join(f'<div class="box"><h3>{e(a)}</h3><p class="wn">{e(b)}</p><p class="note">{e(t["perday"])}</p><p>{e(c)}</p></div>' for a, b, c in tx['costs']) + f'</div><p>{e(tx["costnote"])}</p>'))
    sec.append(('tips', '<dl class="box gd">' + ''.join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in tx['tips']) + '</dl>'))

    # senza JavaScript restano link alle sezioni, tutte visibili; site.js li trasforma in tab
    toc = ("<script>document.documentElement.classList.add('js')</script>"
           f'<nav class="gtoc" aria-label="{e(t["toc"])}">' + ''.join(
               f'<a id="t-{k}" href="#g-{k}"{" class=\"on\"" if i == 0 else ""}>{e(n)}</a>' for i, ((k, _), n) in enumerate(zip(sec, TABS[l].split('|'), strict=True))) + '</nav>')
    body = ''.join(f'<section class="gs{" on" if i == 0 else ""}" id="g-{k}"><h2>{e(t[k])}</h2>{h}</section>' for i, (k, h) in enumerate(sec))
    return toc, body + f'<p class="note">{e(t["checked"].format(d=fmt_date(g["checked"], l)))}</p>'
