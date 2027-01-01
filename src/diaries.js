/* Mappamondo - diari di viaggio (Supabase). Si aggancia ad app.js tramite window.MMApp. */
(function () {
  'use strict';
  var A = window.MMApp; if (!A) return;
  var t = A.t, E = A.E, esc = A.esc, L = A.lang, url = A.url;
  var MOODS = ['😍', '😊', '😐', '😴', '🤒', '🌧️'];

  /* ------------------------------------------------------------ utilita' */
  function sb() { return A.sb(); }
  function me() { return A.ME(); }
  function prof() { return A.PROFILE(); }
  function $(s, r) { return (r || document).querySelector(s); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fd(x) { return new Date(x + 'T12:00:00').toLocaleDateString(L, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function dayN(a, b) { return Math.floor((Date.parse(a + 'T12:00:00') - Date.parse(b + 'T12:00:00')) / 864e5) + 1; }
  function drange(d) { return d.end && d.end !== d.start ? fd(d.start) + ' – ' + fd(d.end) : fd(d.start); }
  function dstatus(d) { var n = today(); if (d.done || (d.end && d.end < n)) return 'done'; if (d.start > n) return 'soon'; return 'live'; }
  function pill(d) { var s = dstatus(d); return '<span class="pill ' + s + '">' + (s === 'live' ? '<i></i>' : '') + E(s === 'live' ? 'diNow' : s === 'done' ? 'diDone' : 'diSoon') + '</span>'; }
  function cityName(id) { var c = A.city(id); return c ? c.n : ''; }
  function dUrl(id) { return url('diary') + '?id=' + encodeURIComponent(id); }
  function nd(r) {
    var p = r.profiles || {};
    return { id: r.id, uid: r.user_id, author: p.username || '?', photo: p.photo_url || null, role: p.role || '', title: r.title, start: r.start_date, end: r.end_date, done: !!r.done,
      cities: r.cities || [], summary: r.summary || '', vis: r.vis, cover: r.cover_url || '', hidden: !!r.hidden, ts: Date.parse(r.created_at) || 0 };
  }
  function ne(r) {
    return { id: r.id, did: r.diary_id, uid: r.user_id, date: r.entry_date, city: r.city_id || '', title: r.title || '', text: r.body, mood: r.mood || '',
      places: r.places || [], photos: r.photos || [], spent: r.spent_amount != null ? { a: r.spent_amount, c: r.spent_currency } : null, ts: Date.parse(r.created_at) || 0 };
  }
  function confirmBox(msg, yes) {
    var m = A.modal('<b>' + esc(msg) + '</b><p style="display:flex;gap:8px;margin:0"><button type="button" id="cy">' + E('diYes') + '</button><button type="button" class="ic" id="cn">' + E('diNo') + '</button></p>');
    m.$('#cn').onclick = m.close; m.$('#cy').onclick = function () { m.close(); yes(); };
  }
  function canWrite() { return !!(me() && prof()); }

  /* ------------------------------------------------------------ carte e elenco */
  function dcover(d) { return d.cover ? '<img class="cv" alt="" src="' + esc(d.cover) + '">' : '<div class="cv"></div>'; }
  function dcard(d, st) {
    st = st || {};
    var n = st.entries || 0, ph = st.photos || 0, last = st.last_entry || '';
    return '<a class="dc" href="' + dUrl(d.id) + '">' + dcover(d) + '<div class="db"><div class="meta">' + pill(d) + (d.vis === 'private' ? ' <span class="lbl">' + E('diPriv2') + '</span>' : '') + '</div><b>' + esc(d.title) + '</b>' +
      '<div class="meta">' + A.avatar({ username: d.author, photo_url: d.photo }, 20) + ' ' + esc(d.author) + '</div><div class="meta">' + esc(drange(d)) + '</div>' +
      '<div class="chips">' + n + ' ' + E('diDays') + (ph ? ' · 📷 ' + ph : '') + (last ? ' · ' + E('diLast') + ' ' + esc(fd(last)) : '') + '</div></div></a>';
  }
  function dmini(d) { return '<a class="dc" href="' + dUrl(d.id) + '">' + dcover(d) + '<div class="db"><div class="meta">' + pill(d) + '</div><b>' + esc(d.title) + '</b><div class="meta">' + esc(drange(d)) + '</div></div></a>'; }
  async function fetchDiaries(limit, userId) {
    var q = sb().from('diaries').select('*, profiles!user_id(username,photo_url,role)').order('created_at', { ascending: false }).limit(limit);
    if (Array.isArray(userId)) q = q.in('user_id', userId); else if (userId) q = q.eq('user_id', userId);
    if ((!userId || Array.isArray(userId)) && A.blkIds().length) q = q.not('user_id', 'in', '(' + A.blkIds().join(',') + ')');
    var r = await q; if (r.error) throw r.error;
    var rows = (r.data || []).map(nd), st = {};
    if (rows.length) {
      var s = await sb().from('diary_stats').select('*').in('id', rows.map(function (x) { return x.id; }));
      (s.data || []).forEach(function (x) { st[x.id] = x; });
    }
    return { rows: rows, st: st };
  }
  function lastOf(d, st) { return (st[d.id] && st[d.id].last_entry) || d.start; }

  async function diariesPage(el) {
    var res = await fetchDiaries(80), rows = res.rows, st = res.st, f = 'all', rank = { live: 0, soon: 1, done: 2 };
    el.innerHTML = '<h1>' + E('diT') + '</h1><p class="sub">' + E('diIntro') + '</p><div id="dnew" class="dact" style="margin-bottom:12px"></div><div class="tabs" id="dtabs">' +
      [['all', 'diAll'], ['live', 'diNow'], ['done', 'diDone']].map(function (x) { return '<button type="button" class="ic' + (x[0] === f ? ' on' : '') + '" data-f="' + x[0] + '">' + E(x[1]) + '</button>'; }).join('') + '</div><div class="dg" id="dlist"></div>';
    $('#dtabs').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; f = b.getAttribute('data-f');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); draw();
    };
    function draw() {
      var box = $('#dnew'), list = $('#dlist');
      var mine = me() ? rows.filter(function (d) { return d.uid === me().id && dstatus(d) === 'live'; })[0] : null;
      if (canWrite()) {
        box.innerHTML = '<button type="button" id="dn">＋ ' + E('diNew') + '</button>' + (mine ? '<button type="button" class="ic" id="dw">✍️ ' + E('diWrite') + ' · ' + esc(mine.title) + '</button>' : '');
        $('#dn').onclick = function () { openDiaryForm(null); };
        var dw = $('#dw'); if (dw) dw.onclick = function () { openEntry(mine, null); };
      } else box.innerHTML = '<a class="btn" href="' + url('account') + '">' + E('diNeed') + '</a>';
      var show = rows.filter(function (d) { return f === 'all' || dstatus(d) === f || (f === 'live' && dstatus(d) === 'soon'); }).sort(function (a, b) {
        var ra = rank[dstatus(a)], rb = rank[dstatus(b)];
        return ra !== rb ? ra - rb : (lastOf(b, st) > lastOf(a, st) ? 1 : -1);
      });
      list.innerHTML = show.length ? show.map(function (d) { return dcard(d, st[d.id]); }).join('') : '<p class="note" style="grid-column:1/-1">' + E('diNone') + '</p>';
    }
    draw();
    // arrivo da "Il mio viaggio": modulo gia' compilato, una volta sola
    var tp = new URLSearchParams(location.search).get('trip'), tr = tp && canWrite() && trips().filter(function (x) { return x.id === tp; })[0];
    if (tr) { history.replaceState(null, '', location.pathname); openDiaryForm(null, tr); }
  }
  async function liveBlock(el) {
    var res = await fetchDiaries(14), live = res.rows.filter(function (d) { return dstatus(d) === 'live'; }).slice(0, 3);
    el.innerHTML = live.length ? '<div class="dg">' + live.map(function (d) { return dcard(d, res.st[d.id]); }).join('') + '</div>' : '<p class="note">' + E('diNone') + '</p>';
  }

  /* ------------------------------------------------------------ moduli */
  function dprow(v) { return '<div class="rw"><input class="rn" maxlength="80" placeholder="' + E('pName') + '" value="' + esc(v || '') + '"><button type="button" class="ic rm" aria-label="Remove">✕</button></div>'; }
  function rowsWire(m) {
    m.$('form').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('rm')) { var rw = b.closest('.rw'); if (rw.parentNode.children.length > 1) rw.remove(); else Array.prototype.forEach.call(rw.querySelectorAll('input'), function (i) { i.value = ''; }); }
      else if (b.getAttribute('data-add')) { var id = b.getAttribute('data-add'); m.$('#' + id).insertAdjacentHTML('beforeend', id === 'd-ph' ? A.prow() : dprow('')); }
    };
  }
  // viaggio preparato in "Il mio viaggio" (trip.js lo tiene nel browser): serve solo a riempire i moduli
  function trips() { try { var a = JSON.parse(localStorage.getItem('trips') || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && Array.isArray(x.d); }) : []; } catch (e) { return []; } }
  function plus(s, n) { var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function openDiaryForm(d, trip) {
    if (!canWrite()) { location.href = url('account'); return; }
    var edit = !!d, cs = Object.keys(A.cities).map(function (id) { return { id: id, n: A.cities[id].n + ', ' + A.cities[id].c }; });
    var m = A.modal('<b>' + E(edit ? 'diEdit' : 'diNew') + '</b><form id="dfm">' +
      '<label class="note">' + E('diTitle') + '<input name="t" required minlength="3" maxlength="80" value="' + esc(edit ? d.title : trip ? cityName(trip.c) : '') + '"></label>' +
      '<div class="row"><label class="note">' + E('diStart') + '<input type="date" name="s" required value="' + esc(edit ? d.start : trip && trip.s || today()) + '"></label><label class="note">' + E('diEnd') + '<input type="date" name="e" value="' + esc(edit && d.end ? d.end : trip && trip.s ? plus(trip.s, trip.d.length - 1) : '') + '"></label></div>' +
      '<fieldset class="fs"><legend>' + E('diDest') + '</legend><div class="chk">' + cs.map(function (c) { return '<label><input type="checkbox" name="c" value="' + esc(c.id) + '"' + ((edit ? d.cities.indexOf(c.id) > -1 : trip && trip.c === c.id) ? ' checked' : '') + '> ' + esc(c.n) + '</label>'; }).join('') + '</div></fieldset>' +
      '<label class="note">' + E('diSum') + '<textarea name="u" rows="3" maxlength="500">' + esc(edit ? d.summary : '') + '</textarea></label>' +
      '<label class="note">' + E('diVis') + '<select name="v"><option value="public">' + E('diPub') + '</option><option value="private"' + ((edit ? d.vis === 'private' : trip) ? ' selected' : '') + '>' + E('diPriv') + '</option></select></label>' +
      '<label class="note">' + E('diCover') + '<input type="file" name="f" accept="image/*"></label>' +
      '<button type="submit">' + E('diSave') + '</button><span class="note" id="dfe"></span></form>');
    m.$('#dfm').onsubmit = async function (e) {
      e.preventDefault(); var f = e.target, b = f.querySelector('button[type=submit]'), er = m.$('#dfe'), up = ''; b.disabled = true; er.textContent = '';
      var st = f.s.value, en = f.e.value || null; if (en && en < st) { var x = st; st = en; en = x; }
      try {
        var row = { title: f.t.value.trim(), start_date: st, end_date: en, summary: f.u.value.trim() || null, vis: f.v.value,
          cities: Array.prototype.filter.call(f.querySelectorAll('[name=c]'), function (i) { return i.checked; }).map(function (i) { return i.value; }) };
        var fl = f.f.files[0]; if (fl) row.cover_url = up = await A.upload('photos', await A.shrink(fl));
        var r, id;
        if (edit) { id = d.id; r = await sb().from('diaries').update(row).eq('id', id); }
        else { id = A.uuid(); row.id = id; row.user_id = me().id; r = await sb().from('diaries').insert(row); }
        if (r.error) throw r.error;
        if (edit && up && d.cover) A.dropFiles('photos', [d.cover]);
        if (trip) { var ts = trips(); ts.forEach(function (x) { if (x.id === trip.id) x.dia = id; }); try { localStorage.setItem('trips', JSON.stringify(ts)); } catch (x) { } }
        m.close();
        if (edit) A.mount(); else location.href = dUrl(id);
      } catch (err) { console.error(err); if (up) A.dropFiles('photos', [up]); er.textContent = A.errMsg(err); b.disabled = false; }
    };
  }
  function openEntry(d, e) {
    if (!canWrite()) { location.href = url('account'); return; }
    var edit = !!e, cs = d.cities.concat(edit && e.city && d.cities.indexOf(e.city) < 0 ? [e.city] : []).map(function (id) { return { id: id, n: cityName(id) || id }; });
    var n0 = today(), dflt = edit ? e.date : (n0 < d.start ? d.start : (d.end && n0 > d.end ? d.end : n0));
    var m = A.modal('<b>' + E(edit ? 'diEdit' : 'diAdd') + '</b><form id="efm">' +
      '<div class="row"><label class="note">' + E('diDate') + '<input type="date" name="d" required value="' + esc(dflt) + '"></label><label class="note">' + E('diCity') + '<select name="c"><option value="">' + E('diOther') + '</option>' + cs.map(function (c) { return '<option value="' + esc(c.id) + '"' + (edit && e.city === c.id ? ' selected' : '') + '>' + esc(c.n) + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="note">' + E('diMood') + '<select name="m">' + MOODS.map(function (x) { return '<option' + (edit && e.mood === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<input name="t" maxlength="80" placeholder="' + E('diEntryT') + '" value="' + esc(edit ? e.title : '') + '">' +
      '<textarea name="x" rows="6" required maxlength="4000" placeholder="' + E('diText') + '">' + esc(edit ? e.text : '') + '</textarea>' +
      '<fieldset class="fs"><legend>' + E('diPlaces') + '</legend><div id="d-pl">' + (edit && e.places.length ? e.places.map(dprow).join('') : dprow('')) + '</div><button type="button" class="ic" data-add="d-pl">' + E('add1') + '</button></fieldset>' +
      '<fieldset class="fs"><legend>' + E('lPh') + '</legend><div id="d-ph">' + A.prow() + '</div><button type="button" class="ic" data-add="d-ph">' + E('add1') + '</button></fieldset>' + (edit && e.photos.length ? '<div class="phk">' + e.photos.map(function (p, i) { return '<label><img alt="' + esc(p.c || '') + '" src="' + esc(p.u) + '"><span><input type="checkbox" data-kp="' + i + '"> ' + E('diRmPh') + '</span></label>'; }).join('') + '</div><p class="note">' + E('diKeepPh') + '</p>' : '') +
      '<div class="row"><label class="note">' + E('diSpent') + '<input type="number" name="b" min="0" step="any" value="' + esc(edit && e.spent ? e.spent.a : '') + '"></label><label class="note">&nbsp;<select name="u">' + ['€', '$', '£'].map(function (c) { return '<option' + (edit && e.spent && e.spent.c === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label></div>' +
      '<button type="submit">' + E('diSave') + '</button><span class="note" id="efe"></span></form>');
    rowsWire(m);
    // se il diario nasce da un viaggio, i posti previsti per quel giorno sono gia' scritti (e cambiano con la data, finche' non li tocchi)
    var tr = !edit && trips().filter(function (x) { return x.dia === d.id; })[0];
    if (tr) fetch((window.APP_CFG || {}).base + '/assets/trip-' + L + '.json').then(function (r) { return r.json(); }).then(function (j) {
      var ps = (j[tr.c] || {}).p || [], box = m.$('#d-pl'), dt = m.$('[name=d]'), hand = false;
      if (box.querySelector('.rn').value) return;
      function fill() {
        if (hand) return;
        var ns = (tr.d[dayN(dt.value, tr.s || d.start) - 1] || []).map(function (k) { return ps.filter(function (p) { return p.id === k; })[0]; }).filter(Boolean).slice(0, 15);
        box.innerHTML = ns.length ? ns.map(function (p) { return dprow(p.n); }).join('') : dprow('');
      }
      box.addEventListener('input', function () { hand = true; }); box.addEventListener('click', function (x) { if (x.target.closest('.rm')) hand = true; });
      dt.addEventListener('change', fill); fill();
    }).catch(function () { });
    m.$('#efm').onsubmit = async function (ev) {
      ev.preventDefault(); var f = ev.target, b = f.querySelector('button[type=submit]'), er = m.$('#efe'), up = []; b.disabled = true; er.textContent = '';
      var tx = f.x.value.trim();
      if (tx.length < 10) { er.textContent = t('diShort'); b.disabled = false; return; }
      if ((tx.match(/https?:\/\/|www\./gi) || []).length > 2) { er.textContent = t('errLinks'); b.disabled = false; return; }
      try {
        var gone = edit ? e.photos.filter(function (p, i) { return m.$('[data-kp="' + i + '"]').checked; }) : [];
        var photos = edit ? e.photos.filter(function (p) { return gone.indexOf(p) < 0; }) : [], pr = m.el.querySelectorAll('#d-ph .rw');
        for (var i = 0; i < pr.length && photos.length < 4; i++) {
          var fl = pr[i].querySelector('.pf').files[0]; if (!fl) continue;
          var pu = await A.upload('photos', await A.shrink(fl)); up.push(pu);
          photos.push({ u: pu, c: pr[i].querySelector('.pc').value.trim() });
        }
        var row = { entry_date: f.d.value, city_id: f.c.value || null, title: f.t.value.trim() || null, body: tx, mood: f.m.value,
          places: Array.prototype.map.call(m.el.querySelectorAll('#d-pl .rn'), function (x) { return x.value.trim(); }).filter(Boolean).slice(0, 15), photos: photos,
          spent_amount: f.b.value !== '' ? +f.b.value : null, spent_currency: f.b.value !== '' ? f.u.value : null };
        var r;
        if (edit) r = await sb().from('diary_entries').update(row).eq('id', e.id);
        else { row.id = A.uuid(); row.diary_id = d.id; row.user_id = me().id; r = await sb().from('diary_entries').insert(row); }
        if (r.error) throw r.error;
        A.dropFiles('photos', gone.map(function (p) { return p.u; }));
        m.close(); A.mount();
      } catch (err) { console.error(err); A.dropFiles('photos', up); er.textContent = A.errMsg(err); b.disabled = false; }
    };
  }

  /* ------------------------------------------------------------ condivisione */
  function shareDiary(d, es) {
    if (!window.MMShare) return;
    var u = A.utm(location.origin + url('d', d.id)), cs = d.cities.map(cityName).filter(Boolean);
    var sorted = es.slice().sort(function (a, b) { return a.date > b.date ? 1 : -1; }), first = sorted[0];
    var withPh = sorted.filter(function (x) { return x.photos.length; })[0], img = d.cover || (withPh ? withPh.photos[0].u : '');
    MMShare.open({ kicker: t('shKickD') + ' · ' + t(dstatus(d) === 'done' ? 'diDone' : 'diNow'), title: d.title, quote: A.excerpt(d.summary || (first ? first.text : ''), 150),
      sub: d.author + ' · ' + drange(d) + (es.length ? ' · ' + es.length + ' ' + t('diDays') : ''), image: img, url: u,
      caption: '📖 ' + d.title + ' — ' + t('shDiaCap') + (cs.length ? ' (' + cs.join(', ') + ')' : '') + '. ' + t('shMore') + ' ' + u + ' #Mappamondo ' + t('shTagsD') + cs.map(function (c) { return ' ' + A.tagOf(c); }).join('') },
      { t: t, esc: esc });
  }

  function videoDiary(d, es) {
    if (!window.MMVideo) return;
    var u = A.utm(location.origin + url('d', d.id)), cs = d.cities.map(cityName).filter(Boolean), sl = [], n = 0;
    var sorted = es.slice().sort(function (a, b) { return a.date > b.date ? 1 : -1; });
    if (d.cover) { sl.push({ k: 'photo', u: d.cover, c: '', s: '' }); n++; }
    sorted.forEach(function (x) { x.photos.forEach(function (ph, i) { if (n < 8 && i < 2) { sl.push({ k: 'photo', u: ph.u, c: ph.c || x.title || '', s: fd(x.date) + (x.city ? ' · ' + cityName(x.city) : '') }); n++; } }); });
    if (d.summary) sl.push({ k: 'text', b: A.excerpt(d.summary, 380), h: '— ' + d.author });
    var pl = []; sorted.forEach(function (x) { (x.places || []).forEach(function (p) { if (p && pl.indexOf(p) < 0) pl.push(p); }); });
    if (pl.length) sl.push({ k: 'list', h: t('vidPl'), items: pl.slice(0, 6) });
    MMVideo.open({ kicker: t('shKickD'), title: d.title, sub: drange(d) + (cs.length ? ' · ' + cs.join(', ') : ''), slides: sl, url: d.vis === 'public' && !d.hidden ? u : location.origin + url(),
      name: 'mappamondo-' + d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30), caption: '📖 ' + d.title + (d.vis === 'public' && !d.hidden ? ' ' + u : '') + ' #Mappamondo' }, { t: t, esc: esc });
  }

  /* ------------------------------------------------------------ pagina di un diario */
  var S = null, listeners = false;       // stato della pagina corrente
  var COVERS = ['#7a2e2e', '#1f4e5f', '#3b5b3a', '#2f3e6b', '#8a5a2b', '#5a2e6b'];
  function coverColor() { var h = 0, q = S.D.id || ''; for (var i = 0; i < q.length; i++) h = (h * 31 + q.charCodeAt(i)) >>> 0; return COVERS[h % COVERS.length]; }
  function sumStats() {
    var places = {}, spent = {}, ph = 0;
    S.ES.forEach(function (x) { (x.places || []).forEach(function (n) { places[n.toLowerCase()] = 1; }); ph += (x.photos || []).length; if (x.spent && x.spent.a) spent[x.spent.c] = (spent[x.spent.c] || 0) + (+x.spent.a); });
    return { np: Object.keys(places).length, ph: ph, tot: Object.keys(spent).map(function (c) { return Math.round(spent[c] * 100) / 100 + ' ' + c; }).join(' + ') };
  }
  function sortedES() { return S.ES.slice().sort(function (a, b) { return a.date === b.date ? (a.ts || 0) - (b.ts || 0) : (a.date > b.date ? 1 : -1); }); }
  function bpages() { return [{ k: 'intro' }].concat(sortedES().map(function (e) { return { k: 'day', e: e }; })).concat([{ k: 'end' }]); }
  function bstats() { var s = sumStats(); return '<div class="bst"><span>📅 ' + S.ES.length + ' ' + E('diDays') + '</span><span>📷 ' + s.ph + '</span><span>📍 ' + s.np + '</span>' + (s.tot ? '<span>💶 ' + esc(s.tot) + '</span>' : '') + '</div>'; }
  function bpage(pg, idx, cls, mine) {
    var D = S.D, c = '';
    if (pg.k === 'intro') {
      var rt = D.cities.map(cityName).filter(Boolean).join(' → ');
      c = '<div class="bl2">' + E('diOwn') + '</div><div class="bname">' + A.avatar({ username: D.author, photo_url: D.photo }, 40) + ' ' + esc(D.author) + '</div><div class="btt">' + esc(D.title) + '</div><div class="bl2">' + esc(drange(D)) + '</div>' +
        (rt ? '<div class="bl2">📍 ' + esc(rt) + '</div>' : '') + (D.summary ? '<div class="bsum">' + esc(D.summary) + '</div>' : '') + bstats();
    } else if (pg.k === 'end') {
      c = '<div class="bend"><div class="bfin">' + E('diEndP') + '</div><div class="bplane">✈️</div><div class="bl2">' + esc(D.title) + '</div>' + bstats() + '</div>';
    } else {
      var e = pg.e, n = dayN(e.date, D.start), rot = [-3, 2, -2, 3];
      c = '<div class="bdh"><div><div class="bdn">' + (n >= 1 ? E('diDay') + ' ' + n : esc(fd(e.date))) + '</div><div class="bdd">' + (n >= 1 ? esc(fd(e.date)) : '') + '</div></div><div class="bst2">' +
        (e.city ? '<span class="stamp">' + esc(cityName(e.city) || e.city) + '</span>' : '') + (e.mood ? '<span class="sticker">' + esc(e.mood) + '</span>' : '') + '</div></div>' +
        (mine ? '<button type="button" class="ic bedit" data-ee="' + esc(e.id) + '" aria-label="' + E('diEdit') + '">✎</button>' : '') +
        (e.title ? '<div class="bdt"><span>' + esc(e.title) + '</span></div>' : '') + '<div class="btext">' + esc(e.text) + '</div>' +
        (e.places.length ? '<ul class="bpls">' + e.places.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (e.photos.length ? '<div class="polas">' + e.photos.map(function (ph, i) { return '<figure class="pol" style="--r:' + rot[i % 4] + 'deg"><span class="tape"></span><img alt="" src="' + esc(ph.u) + '"><figcaption>' + esc(ph.c || '') + '</figcaption></figure>'; }).join('') + '</div>' : '') +
        (e.spent && e.spent.a ? '<div class="tick">💶 ' + esc(e.spent.a) + ' ' + esc(e.spent.c || '') + '</div>' : '');
    }
    return '<div class="bp ' + cls + '">' + c + '<div class="bpn">— ' + (idx + 1) + ' —</div></div>';
  }
  function go(dir) {
    var bk = S.bk; if (bk.wide) bk.s = Math.max(0, bk.s + dir); else bk.i = Math.max(0, bk.i + dir);
    bk.anim = dir > 0 ? 'next' : 'prev'; renderBook();
    var w = $('#bw'); if (w && w.getBoundingClientRect().top < 0) w.scrollIntoView({ block: 'start' });
  }
  function renderBook() {
    var w = $('#bw'); if (!w || !S) return;
    var D = S.D, bk = S.bk, mine = !!(me() && D.uid === me().id), pgs = bpages();
    bk.wide = w.clientWidth >= 840 || (!w.clientWidth && window.innerWidth >= 900);
    var nsp = Math.ceil(pgs.length / 2);
    if (bk.wide) { if (bk.i > 0 && bk.s === 0) bk.s = Math.floor(bk.i / 2); bk.s = Math.min(bk.s, nsp - 1); bk.i = bk.s * 2; } else { if (bk.s > 0 && bk.i === 0) bk.i = bk.s * 2; bk.i = Math.min(bk.i, pgs.length - 1); bk.s = Math.floor(bk.i / 2); }
    var color = coverColor();
    if (!bk.open) {
      w.innerHTML = '<div class="bwrap"><div class="bcover" style="--c:' + color + '"><div class="belast"></div><div class="rib"></div><div class="cvt">' + esc(D.title) + '</div><div class="cvs">' + esc(drange(D)) + '</div>' +
        (D.cover ? '<div class="cvp"><img alt="" src="' + esc(D.cover) + '"></div>' : '<div class="cvp emo">✈️</div>') + '<div class="cva">' + E('diBy') + ' ' + esc(D.author) + '</div><button type="button" class="cvo" id="bopen">' + E('diOpen') + '</button></div></div>';
      $('#bopen').onclick = function () { var cv = w.querySelector('.bcover'); if (cv) cv.classList.add('opened'); setTimeout(function () { bk.open = true; bk.anim = 'next'; renderBook(); }, 750); };
      return;
    }
    var base = bk.wide ? bk.s * 2 : bk.i, Lp = bk.wide ? [pgs[base], pgs[base + 1]] : [pgs[base]];
    w.innerHTML = '<div class="bwrap"><div class="book" style="--c:' + color + '"><div class="bsp ' + (bk.wide ? 'two' : 'one') + (bk.anim ? ' t-' + bk.anim : '') + '">' +
      Lp.map(function (pg, j) { return pg ? bpage(pg, base + j, bk.wide ? (j ? 'bpr' : 'bpl') : 'bpo', mine) : '<div class="bp blank ' + (j ? 'bpr' : 'bpl') + '"></div>'; }).join('') + '</div></div>' +
      '<div class="bnav"><button type="button" class="ic" id="bprev"' + (base <= 0 ? ' disabled' : '') + ' aria-label="←">◀</button><span class="bi">' + (base + 1) + (bk.wide && pgs[base + 1] ? '–' + (base + 2) : '') + ' / ' + pgs.length + '</span><button type="button" class="ic" id="bnext"' + ((base + (bk.wide ? 2 : 1)) >= pgs.length ? ' disabled' : '') + ' aria-label="→">▶</button><button type="button" class="ic" id="btoc">☰ ' + E('diToc') + '</button></div></div>';
    bk.anim = '';
    $('#bprev').onclick = function () { go(-1); }; $('#bnext').onclick = function () { go(1); };
    $('#btoc').onclick = function () {
      var m = A.modal('<b>' + E('diToc') + '</b><div class="toc">' + pgs.map(function (pg, i) {
        var lb = pg.k === 'intro' ? t('diIntroP') : pg.k === 'end' ? t('diEndP') : (dayN(pg.e.date, D.start) >= 1 ? t('diDay') + ' ' + dayN(pg.e.date, D.start) + ' · ' : '') + fd(pg.e.date) + (pg.e.title ? ' · ' + pg.e.title : (pg.e.city ? ' · ' + cityName(pg.e.city) : ''));
        return '<button type="button" class="ic" data-pi="' + i + '">' + esc(lb) + '</button>';
      }).join('') + '</div>');
      m.el.onclick = function (e) {
        var b = e.target.closest('[data-pi]');
        if (b) { var i = +b.getAttribute('data-pi'); if (bk.wide) bk.s = Math.floor(i / 2); else bk.i = i; bk.anim = ''; m.close(); renderBook(); }
        else if (e.target === m.el || e.target.closest('.x')) m.close();
      };
    };
    Array.prototype.forEach.call(w.querySelectorAll('[data-ee]'), function (b) { b.onclick = function () { openEntry(D, S.ES.filter(function (x) { return x.id === b.getAttribute('data-ee'); })[0]); }; });
    w.ontouchstart = function (e) { bk.tx = e.touches[0].clientX; };
    w.ontouchend = function (e) { var dx = e.changedTouches[0].clientX - bk.tx; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); };
  }

  async function diaryPage(el) {
    var id = new URLSearchParams(location.search).get('id');
    async function load() {
      var D = null, ES = [], LK = [];
      if (id) {
        var r = await sb().from('diaries').select('*, profiles!user_id(username,photo_url,role)').eq('id', id).maybeSingle();
        if (r.data) {
          D = nd(r.data);
          var e = await sb().from('diary_entries').select('*').eq('diary_id', id).order('entry_date', { ascending: true }); ES = (e.data || []).map(ne);
          var l = await sb().from('diary_likes').select('user_id').eq('diary_id', id); LK = l.data || [];
        }
      }
      var keep = S && S.D && S.D.id === id ? S : null;
      S = { D: D, ES: ES, LK: LK, order: keep ? keep.order : 'asc', view: keep ? keep.view : 'book', bk: keep ? keep.bk : { open: false, s: 0, i: 0, anim: '', wide: false } };
    }
    await load(); draw();
    if (!listeners) {
      listeners = true;
      document.addEventListener('keydown', function (e) { if (!S || !S.bk.open || !$('#bw')) return; if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); });
      window.addEventListener('resize', function () { var w = $('#bw'); if (w && S && S.bk.open && (w.clientWidth >= 840) !== S.bk.wide) renderBook(); });
    }
    async function refresh() { await load(); draw(); }

    function draw() {
      var D = S.D, ES = S.ES;
      var mine = !!(D && me() && D.uid === me().id);
      if (!D) { el.innerHTML = A.backLink(url('diaries')) + '<p class="note">' + E('diNf') + '</p>'; return; }
      if (A.isBlk(D.uid) && !A.isMod()) { el.innerHTML = A.backLink(url('diaries')) + A.blockedNote(D.author, D.uid); return; }
      var st = dstatus(D), book = (st === 'done' && S.view === 'book' && ES.length > 0), es = sortedES();
      if (S.order === 'desc') es.reverse();
      var s = sumStats(), prog = '';
      if (st === 'live' && D.end) prog = ' · ' + E('diDay') + ' ' + dayN(today(), D.start) + ' ' + E('diOf') + ' ' + dayN(D.end, D.start);
      var h = A.backLink(url('diaries')) + (!book && D.cover ? '<img class="dcov" alt="" src="' + esc(D.cover) + '">' : '') + '<h1>' + esc(D.title) + '</h1>' +
        '<div class="meta">' + pill(D) + A.avatar({ username: D.author, photo_url: D.photo }, 22) + '<a href="' + url('user') + '?u=' + encodeURIComponent(D.author) + '" style="color:inherit;text-decoration:none"><b>' + esc(D.author) + '</b></a>' + A.rb({ role: D.role }) + ' · ' + esc(drange(D)) + prog +
        (D.vis === 'private' ? ' <span class="lbl">' + E('diPriv2') + '</span>' : '') + (D.hidden ? ' <span class="lbl">' + E('hiddenL') + '</span>' : '') + '</div>';
      var cc = D.cities.map(function (c) { var ci = A.city(c); return ci ? '<a class="lbl" style="margin:0;text-decoration:none" href="' + esc(ci.u) + '">📍 ' + esc(ci.n) + '</a>' : ''; }).join(' ');
      if (cc && !book) h += '<p style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">' + cc + '</p>';
      if (D.summary && !book) h += '<p style="white-space:pre-wrap">' + esc(D.summary) + '</p>';
      if (!book) h += '<div class="ds"><div><b>' + ES.length + '</b><span>' + E('diDays') + '</span></div><div><b>' + s.ph + '</b><span>' + E('lPh') + '</span></div><div><b>' + s.np + '</b><span>' + E('diPlaces') + '</span></div>' + (s.tot ? '<div><b>' + esc(s.tot) + '</b><span>' + E('diTot') + '</span></div>' : '') + '</div>';
      var hasPh = !!(D.cover || ES.some(function (x) { return x.photos.length; }));
      var shareBtn = D.vis === 'public' && !D.hidden ? '<button type="button" class="ic" id="dsh">↗ ' + E('shT') + '</button>' : '';
      if (mine) {
        h += '<p class="dact"><button type="button" id="da">＋ ' + E('diAdd') + '</button><button type="button" class="ic" id="de">' + E('diEdit') + '</button>' + (st !== 'done' ? '<button type="button" class="ic" id="df">' + E('diFin') + '</button>' : '') + '<button type="button" class="ic" id="dd">' + E('diDel') + '</button>' + shareBtn + (hasPh ? '<button type="button" class="ic" id="dvb">🎬 ' + E('vidB') + '</button>' : '') + '</p>';
        if (st !== 'done' && D.vis !== 'private') h += '<p class="note">' + E('diSafe') + '</p>';
      } else {
        var liked = !!(me() && S.LK.some(function (l) { return l.user_id === me().id; }));
        h += '<p class="dact"><button type="button" class="ic" id="dl">' + (liked ? '♥' : '♡') + ' ' + E('like') + ' · ' + S.LK.length + '</button><button type="button" class="ic" id="dr">🚩 ' + E('rpBtn') + '</button>' + shareBtn +
          (A.isMod() && D.vis === 'public' ? '<button type="button" class="ic" id="dh">' + E(D.hidden ? 'modRestore' : 'modHide') + '</button>' : '') + '</p>';
      }
      if (st === 'done' && ES.length) h += '<p class="tabs"><button type="button" class="ic' + (S.view === 'book' ? ' on' : '') + '" data-v="book">📖 ' + E('diBook') + '</button><button type="button" class="ic' + (S.view === 'list' ? ' on' : '') + '" data-v="list">☰ ' + E('diList') + '</button></p>';
      if (!ES.length) h += '<p class="note">' + E('diNoE') + '</p>';
      else if (book) h += '<div id="bw"></div>';
      else {
        if (ES.length > 1) h += '<p class="tabs"><button type="button" class="ic' + (S.order === 'asc' ? ' on' : '') + '" data-o="asc">' + E('diNew2') + '</button><button type="button" class="ic' + (S.order === 'desc' ? ' on' : '') + '" data-o="desc">' + E('diOld') + '</button></p>';
        h += '<div class="tl">' + es.map(function (x) {
          var n = dayN(x.date, D.start);
          return '<div class="te"><div class="meta"><b>' + (n >= 1 ? E('diDay') + ' ' + n + ' · ' : '') + esc(fd(x.date)) + '</b>' + (x.city ? ' · 📍 ' + esc(cityName(x.city) || x.city) : '') + (x.mood ? ' <span class="mood">' + esc(x.mood) + '</span>' : '') + '</div>' +
            (x.title ? '<h3>' + esc(x.title) + '</h3>' : '') + '<div style="white-space:pre-wrap">' + esc(x.text) + '</div>' + A.trb() +
            (x.places.length ? '<p class="chips">📍 ' + x.places.map(esc).join(' · ') + '</p>' : '') +
            (x.photos.length ? '<div class="pg2">' + x.photos.map(function (p) { return '<figure><img alt="" src="' + esc(p.u) + '">' + (p.c ? '<figcaption class="note">' + esc(p.c) + '</figcaption>' : '') + '</figure>'; }).join('') + '</div>' : '') +
            (x.spent && x.spent.a ? '<p class="meta">💶 ' + esc(x.spent.a) + ' ' + esc(x.spent.c || '') + '</p>' : '') +
            (mine ? '<p class="dact"><button type="button" class="ic" data-ee="' + esc(x.id) + '">' + E('diEdit') + '</button><button type="button" class="ic" data-ed="' + esc(x.id) + '">' + E('diDel') + '</button></p>' : '') + '</div>';
        }).join('') + '</div>';
      }
      if (D.vis === 'public' && !D.hidden) h += '<h2>' + E('cmt') + '</h2><div id="dcm"></div><div id="dcw"></div>';
      el.innerHTML = h;
      if (D.vis === 'public' && !D.hidden) { dComments(D).catch(function (e) { console.error(e); }); dCommentForm(D); }
      var q = function (sel) { return el.querySelector(sel); };
      Array.prototype.forEach.call(el.querySelectorAll('[data-v]'), function (b) { b.onclick = function () { S.view = b.getAttribute('data-v'); draw(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('[data-o]'), function (b) { b.onclick = function () { S.order = b.getAttribute('data-o'); draw(); }; });
      if (book) renderBook();
      var vb = q('#dvb'); if (vb) vb.onclick = function () { videoDiary(D, ES); };
      var sh = q('#dsh'); if (sh) sh.onclick = function () { shareDiary(D, ES); };
      if (mine) {
        q('#da').onclick = function () { openEntry(D, null); };
        q('#de').onclick = function () { openDiaryForm(D); };
        var df = q('#df');
        if (df) df.onclick = async function () { var t0 = today(); var r = await sb().from('diaries').update({ done: true, end_date: t0 > D.start ? t0 : D.start }).eq('id', D.id); if (r.error) { console.error(r.error); A.say(A.errMsg(r.error)); } refresh(); };
        q('#dd').onclick = function () { confirmBox(t('diConf'), async function () { var r = await sb().from('diaries').delete().eq('id', D.id); if (r.error) { console.error(r.error); return; } var ts = trips(); ts.forEach(function (x) { if (x.dia === D.id) delete x.dia; }); try { localStorage.setItem('trips', JSON.stringify(ts)); } catch (x) { }
          await A.dropFiles('photos', [D.cover].concat.apply([D.cover], ES.map(function (x) { return x.photos.map(function (p) { return p.u; }); }))); location.href = url('diaries'); }); };
        Array.prototype.forEach.call(el.querySelectorAll('[data-ed]'), function (b) { b.onclick = function () { confirmBox(t('diConf'), async function () { var id = b.getAttribute('data-ed'), r = await sb().from('diary_entries').delete().eq('id', id); if (r.error) console.error(r.error); else ES.forEach(function (x) { if (x.id === id) A.dropFiles('photos', x.photos.map(function (p) { return p.u; })); }); refresh(); }); }; });
        Array.prototype.forEach.call(el.querySelectorAll('[data-ee]'), function (b) { if (!b.closest('#bw')) b.onclick = function () { openEntry(D, ES.filter(function (x) { return x.id === b.getAttribute('data-ee'); })[0]); }; });
      } else {
        var dl = q('#dl');
        if (dl) dl.onclick = async function () {
          if (!canWrite()) { location.href = url('account'); return; }
          dl.disabled = true;
          var r = liked ? await sb().from('diary_likes').delete().eq('diary_id', D.id).eq('user_id', me().id) : await sb().from('diary_likes').insert({ diary_id: D.id, user_id: me().id });
          if (r.error) { console.error(r.error); A.say(A.errMsg(r.error)); } refresh();
        };
        var dr = q('#dr'); if (dr) dr.onclick = function () { A.openReport('diary', D.id); };
        var dh = q('#dh'); if (dh) dh.onclick = async function () { try { await A.setHidden('diaries', D.id, !D.hidden); } catch (er) { console.error(er); } refresh(); };
      }
    }
  }

  /* ------------------------------------------------------------ commenti sui diari */
  var dReply = null;
  async function dComments(D) {
    var box = $('#dcm'); if (!box) return;
    var r = await sb().from('diary_comments').select('*, profiles!user_id(username,photo_url,role)').eq('diary_id', D.id).order('created_at', { ascending: true });
    var cm = (r.data || []).filter(function (c) { return A.isMod() || !A.isBlk(c.user_id); }), top = cm.filter(function (c) { return !c.parent_id; });
    function one(c, sub) {
      var p = c.profiles || {}, dt = c.created_at ? new Date(c.created_at).toLocaleDateString(L) : '';
      return '<div class="cm' + (sub ? ' rp' : '') + '"><div class="meta">' + A.avatar(p, 22) + '<b>' + esc(p.username || '?') + '</b>' + A.rb(p) + (dt ? ' · ' + esc(dt) : '') + (c.hidden ? ' <span class="lbl">' + E('hiddenL') + '</span>' : '') + '</div>' +
        '<div style="white-space:pre-wrap">' + esc(c.body) + '</div>' + A.trb() +
        (sub || !canWrite() ? '' : '<button type="button" class="ic" data-r="' + esc(c.id) + '" data-n="' + esc(p.username || '') + '">' + E('reply') + '</button>') +
        (canWrite() && c.user_id !== me().id ? ' <button type="button" class="ic" data-rp="' + esc(c.id) + '" aria-label="' + E('rpBtn') + '">🚩</button>' : '') +
        (canWrite() && c.user_id === me().id ? ' <button type="button" class="ic" data-dc="' + esc(c.id) + '">' + E('diDel') + '</button>' : '') +
        (A.isMod() ? ' <button type="button" class="ic" data-hc="' + esc(c.id) + '" data-h="' + (c.hidden ? '0' : '1') + '">' + E(c.hidden ? 'modRestore' : 'modHide') + '</button>' : '') + '</div>';
    }
    box.innerHTML = top.length ? top.map(function (c) { return one(c, 0) + cm.filter(function (q) { return q.parent_id === c.id; }).map(function (q) { return one(q, 1); }).join(''); }).join('') : '<p class="note">' + E('noCm') + '</p>';
    box.onclick = async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.getAttribute('data-rp')) { A.openReport('diary_comment', b.getAttribute('data-rp')); return; }
      if (b.getAttribute('data-hc')) { try { await A.setHidden('diary_comments', b.getAttribute('data-hc'), b.getAttribute('data-h') === '1'); } catch (er) { console.error(er); } dComments(D); return; }
      if (b.getAttribute('data-dc')) { A.askDelete(async function () { var rd = await sb().from('diary_comments').delete().eq('id', b.getAttribute('data-dc')); if (rd.error) throw rd.error; dComments(D); }); return; }
      if (b.getAttribute('data-r')) {
        dReply = { id: b.getAttribute('data-r'), n: b.getAttribute('data-n') };
        var rt = $('#drt'); if (rt) { rt.hidden = false; rt.innerHTML = '↪ ' + E('reply') + ' ' + esc(dReply.n) + ' <button type="button" class="ic" id="drx">✕</button>'; $('#drx').onclick = function () { dReply = null; rt.hidden = true; }; }
        var ta = $('#dcw textarea'); if (ta) ta.focus();
      }
    };
  }
  function dCommentForm(D) {
    var w = $('#dcw'); if (!w) return;
    if (!canWrite()) { w.innerHTML = '<p class="note"><a href="' + url('account') + '">' + E('needLoginC') + '</a></p>'; return; }
    dReply = null;
    w.innerHTML = '<form id="dcf" style="display:grid;gap:8px"><div id="drt" class="note" hidden></div><div class="who">' + A.avatar(prof(), 30) + '<b>' + esc(prof().username) + '</b></div>' +
      '<textarea name="x" rows="2" required maxlength="600" placeholder="' + E('cmtPh') + '"></textarea><button type="submit">' + E('send') + '</button><span class="note" id="dcm2"></span></form>';
    var f = $('#dcf');
    f.onsubmit = async function (ev) {
      ev.preventDefault(); var b = f.querySelector('button[type=submit]'), ct = f.x.value.trim(), msg = $('#dcm2'); b.disabled = true; msg.textContent = '';
      if ((ct.match(/https?:\/\/|www\./gi) || []).length > 2) { msg.textContent = t('errLinks'); b.disabled = false; return; }
      var r = await sb().from('diary_comments').insert({ diary_id: D.id, user_id: me().id, parent_id: dReply ? dReply.id : null, body: ct });
      if (r.error) { console.error(r.error); msg.textContent = A.errMsg(r.error); b.disabled = false; return; }
      f.x.value = ''; dReply = null; $('#drt').hidden = true; b.disabled = false; dComments(D);
    };
  }
  A.diariesOf = async function (el, ids) {
    var res = await fetchDiaries(30, ids);
    res.rows = res.rows.filter(function (x) { return x.vis === 'public' && !x.hidden; });   // in piu' delle regole del database
    el.innerHTML = res.rows.length ? '<div class="dg">' + res.rows.map(function (x) { return dcard(x, res.st[x.id]); }).join('') + '</div>' : '<p class="note">' + E('diNone') + '</p>';
  };

  /* ------------------------------------------------------------ aggancio ad app.js */
  A.mounts.push(['#page-diaries', diariesPage], ['#page-diary', diaryPage], ['#dia-live', liveBlock]);
  A.onProfile.push(async function (el, p) {
    var box = $('#pdia', el); if (!box) return;
    var res = await fetchDiaries(40, p.id);
    if (!res.rows.length) return;
    box.innerHTML = '<h2>' + E('diT') + ' (' + res.rows.length + ')</h2><div class="dg">' + res.rows.map(function (d) { return dcard(d, res.st[d.id]); }).join('') + '</div>';
  });
})();
