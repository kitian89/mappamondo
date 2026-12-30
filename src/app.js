/* Mappamondo - parte dinamica del sito (Supabase).
   Si attiva da sola nelle pagine che hanno i contenitori giusti (#exp-city, #page-account, ...). */
(function () {
  'use strict';
  var MM = window.MMApp = window.MMApp || { mounts: [], onProfile: [] };      // altri moduli (diari) si agganciano qui
  var CFG = window.APP_CFG || {}, I = window.I18N || {}, CITIES = window.CITIES || {};
  var L = CFG.lang || 'it', BASE = CFG.base || '';
  var LOADERR = false;                                     // il profilo non si e' potuto leggere (rete): non e' come "non registrato"
  var BLK = null, SUSP = null;                             // BLK: persone che ho bloccato (null = funzione non ancora attiva sul database); SUSP: la mia sospensione in corso
  var sb = null, ME = null, PROFILE;                       // PROFILE: undefined = non caricato, null = non registrato
  var TIERS = { rev: [1, 5, 10], lik: [5, 25, 100], com: [3, 15, 50] };
  var CC = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');

  /* ------------------------------------------------------------ utilita' */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function t(k) { return I[k] != null ? I[k] : k; }
  function E(k) { return esc(t(k)); }
  function url() { return BASE + '/' + L + '/' + Array.prototype.slice.call(arguments).map(function (x) { return x + '/'; }).join(''); }
  function expUrl(id) { return url('experience') + '?id=' + encodeURIComponent(id); }
  function userUrl(name) { return url('user') + '?u=' + encodeURIComponent(name); }
  function stars(n) { n = Math.max(1, Math.min(5, +n || 5)); return '<span class="sr">' + '★★★★★'.slice(0, n) + '</span>'; }
  function flag(c) { return c && c.length === 2 ? String.fromCodePoint.apply(null, c.split('').map(function (x) { return 127397 + x.charCodeAt(0); })) : ''; }
  function cname(c) { try { return new Intl.DisplayNames([L], { type: 'region' }).of(c) || c; } catch (e) { return c; } }
  function fmt(d) { return new Date(d + 'T12:00:00').toLocaleDateString(L); }
  function range(x) { if (!x.trip_start) return ''; return x.trip_end && x.trip_end !== x.trip_start ? fmt(x.trip_start) + ' – ' + fmt(x.trip_end) : fmt(x.trip_start); }
  function city(id) { return CITIES[id] || null; }
  function uuid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36); }
  function isMod() { return !!(PROFILE && (PROFILE.role === 'moderator' || PROFILE.role === 'admin')); }
  function avatar(p, sz) {
    sz = sz || 28;
    var n = (p && p.username) || '?', st = ' style="width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * .45) + 'px"';
    return p && p.photo_url ? '<img class="avs" alt="" src="' + esc(p.photo_url) + '"' + st + '>' : '<span class="avs"' + st + '>' + esc(n.charAt(0).toUpperCase()) + '</span>';
  }
  function rb(p) { var r = p && p.role; return r === 'admin' ? '<span class="rbg adm">Admin</span>' : r === 'moderator' ? '<span class="rbg mod">Mod</span>' : ''; }
  function errMsg(e) {
    var m = (e && e.message) || '';
    if (/RATE_EXPERIENCES/.test(m)) return t('errRate');
    if (/RATE_COMMENTS/.test(m)) return t('errCRate');
    if (/RATE_DIARIES/.test(m)) return t('errRateD');
    if (/RATE_ENTRIES/.test(m)) return t('errRateE');
    if (/TOO_MANY_LINKS/.test(m)) return t('errLinks');
    if (/RATE_REPORTS/.test(m)) return t('errRpRate');
    if (/RATE_ACTIONS/.test(m)) return t('errActs');
    if (/BAD_IMAGE/.test(m)) return t('errImg');
    if (/BLOCKED/.test(m)) return t('errBlk');
    if (/SUSPENDED/.test(m)) return t('errSusp');
    if (SUSP && /row-level security/.test(m)) return t('errSusp');            // caricamento di una foto
    return t('errGeneric');
  }
  function modal(inner) {
    var d = document.createElement('div'), prev = document.activeElement, dirty = false; d.className = 'md';
    d.innerHTML = '<div class="mc" role="dialog" aria-modal="true" tabindex="-1"><button type="button" class="ic x" aria-label="Close">✕</button>' + inner + '</div>';
    document.body.appendChild(d);
    function key(e) { if (e.key === 'Escape' && !dirty) close(); }
    function close() { document.removeEventListener('keydown', key); d.remove(); if (prev && prev.isConnected && prev.focus) prev.focus(); }
    // se c'e' gia' del testo scritto, un clic fuori o Esc non chiudono (si perderebbe tutto): resta il pulsante ✕
    d.addEventListener('input', function () { dirty = true; });
    document.addEventListener('keydown', key);
    d.querySelector('.x').onclick = close; d.onclick = function (e) { if (e.target === d && !dirty) close(); };
    d.firstChild.focus();
    return { el: d, close: close, $: function (s) { return d.querySelector(s); } };
  }
  function say(msg) { modal('<p style="margin:0 40px 0 0">' + esc(msg) + '</p>'); }
  function isBlk(id) { return !!(BLK && BLK[id]); }
  function blkIds() { return BLK ? Object.keys(BLK) : []; }
  function untilTxt(s) { return s.until ? t('suUntil').replace('{d}', new Date(s.until).toLocaleDateString(L, { day: 'numeric', month: 'long', year: 'numeric' })) : t('suForever'); }
  function active(s) { return !s.lifted_at && (!s.until || Date.parse(s.until) > Date.now()); }
  // blocchi e sospensioni: se il file blocks.sql non e' ancora stato eseguito le funzioni restano semplicemente nascoste
  async function loadSafety() {
    BLK = null; SUSP = null;
    if (!ME || !PROFILE) return;
    var r = await Promise.all([sb.from('blocks').select('blocked_id').eq('blocker_id', ME.id),
      sb.from('suspensions').select('*').eq('user_id', ME.id).order('created_at', { ascending: false }).limit(5)]);
    if (!r[0].error) { BLK = {}; (r[0].data || []).forEach(function (x) { BLK[x.blocked_id] = 1; }); }
    if (!r[1].error) SUSP = (r[1].data || []).filter(active)[0] || null;
  }
  async function setBlock(id, on) {
    var r = on ? await sb.from('blocks').insert({ blocker_id: ME.id, blocked_id: id }) : await sb.from('blocks').delete().eq('blocker_id', ME.id).eq('blocked_id', id);
    if (r.error && r.error.code !== '23505') throw r.error;
    await loadSafety();
  }
  function blockedNote(name, id) {                          // al posto del contenuto di una persona bloccata
    return '<p class="note">🚫 ' + E('blNote') + ' <b>' + esc(name) + '</b>.</p><p><button type="button" class="ic" data-unblock="' + esc(id) + '">' + E('blUn') + '</button></p>';
  }
  document.addEventListener('click', async function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-unblock]'); if (!b) return;
    b.disabled = true;
    try { await setBlock(b.getAttribute('data-unblock'), false); mount(); } catch (e) { console.error(e); b.disabled = false; say(errMsg(e)); }
  });
  function utm(u) { return u + (u.indexOf('?') > -1 ? '&' : '?') + 'utm_source=share&utm_medium=social'; }
  function tagOf(n) { return '#' + String(n || '').replace(/[^\p{L}\p{N}]/gu, ''); }
  function excerpt(x, n) { x = String(x || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : x; }
  function videoExp(x) {
    if (!window.MMVideo) return;
    var c = city(x.city_id) || {}, p = x.profiles || {}, link = utm(location.origin + url('e', x.id)), sl = [];
    (x.photos || []).slice(0, 6).forEach(function (ph, i) { sl.push({ k: 'photo', u: ph.u, c: ph.c || '', s: i === 0 && c.n ? c.n : '' }); });
    sl.push({ k: 'text', b: excerpt(x.story, 380), h: p.username ? '— ' + p.username : '' });
    var pl = (x.places || []).concat(x.eat || []).map(function (e) { return typeof e === 'string' ? e : (e && (e.n || e.name)) || ''; }).filter(Boolean);
    if (pl.length) sl.push({ k: 'list', h: t('vidPl'), items: pl.slice(0, 6) });
    MMVideo.open({ kicker: t('shKickE') + ' · ' + '★★★★★'.slice(0, Math.max(1, Math.min(5, +x.rating || 5))), title: c.n ? c.n + ', ' + c.c : (p.username || ''),
      sub: range(x) || '', slides: sl, url: link, name: 'mappamondo-' + (c.n || 'viaggio').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      caption: (c.n || '') + ' — ' + excerpt(x.story, 120) + ' ' + link + ' #Mappamondo' + (c.n ? ' ' + tagOf(c.n) : '') }, { t: t, esc: esc });
  }
  function shareExp(x) {
    if (!window.MMShare) return;
    var c = city(x.city_id) || {}, p = x.profiles || {}, link = utm(location.origin + url('e', x.id));      // pagina di anteprima (letta da Facebook, WhatsApp...)
    var st = '★★★★★'.slice(0, Math.max(1, Math.min(5, +x.rating || 5)));
    MMShare.open({ kicker: t('shKickE') + ' · ' + st, title: c.n ? c.n + ', ' + c.c : (p.username || ''), quote: excerpt(x.story, 150),
      sub: (p.username || '') + (range(x) ? ' · ' + range(x) : ''), image: (x.photos && x.photos[0] && x.photos[0].u) || '', url: link,
      caption: st + ' ' + (c.n || '') + ' — ' + t('shExpCap') + ': “' + excerpt(x.story, 120) + '” ' + t('shMore') + ' ' + link + ' #Mappamondo ' + t('shTags') + (c.n ? ' ' + tagOf(c.n) : '') },
      { t: t, esc: esc });
  }
  function bindShare() {
    var b = $('#sharebtn'); if (!b || !window.MMShare) return;
    b.onclick = function () {
      var url = utm(location.origin + location.pathname), title = b.getAttribute('data-title') || document.title, q = b.getAttribute('data-quote') || '';
      MMShare.open({ kicker: t('shKickC'), title: title, quote: excerpt(q, 150), sub: 'Mappamondo', image: '', url: url,
        caption: '📍 ' + title + ' — ' + t('shKickC') + '. ' + excerpt(q, 110) + ' ' + t('shMore') + ' ' + url + ' #Mappamondo ' + t('shTags') + ' ' + tagOf(title.split(',')[0]) },
        { t: t, esc: esc });
    };
  }
  function backLink(path, label) { return '<a class="back" href="' + path + '">' + E('back') + (label ? ' ' + esc(label) : '') + '</a>'; }

  /* ------------------------------------------------------------ immagini (ridimensionamento nel browser) */
  async function shrink(file) {
    // si ricodifica SEMPRE: il file originale contiene i metadati (anche la posizione GPS) e non deve uscire dal dispositivo
    var bmp, LIM = 2 * 1024 * 1024 - 20000, q, blob;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw new Error('BAD_IMAGE'); }
      var sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(bmp, 0, 0, w, h);
      for (q = 0.85; q > 0.3; q -= 0.15) {
        blob = await new Promise(function (r) { cv.toBlob(r, 'image/webp', q); });
        if (!blob || blob.type !== 'image/webp') {                // Safari non scrive WebP
          cx.globalCompositeOperation = 'destination-over'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
          blob = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', q); });
        }
        if (blob && blob.size <= LIM) return blob;
      }
      throw new Error('BAD_IMAGE');
  }
  async function avatarBlob(file) {
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw new Error('BAD_IMAGE'); }
    var side = Math.min(bmp.width, bmp.height), N = 256, cv = document.createElement('canvas');
    cv.width = cv.height = N;
    var cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high';
    cx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, N, N);
    var b = await new Promise(function (r) { cv.toBlob(r, 'image/webp', 0.85); });
    if (!b || b.type !== 'image/webp') b = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.88); });
    return b;
  }
  function extOf(b) { return b.type === 'image/webp' ? 'webp' : b.type === 'image/png' ? 'png' : 'jpg'; }
  async function upload(bucket, blob) {
    var path = ME.id + '/' + uuid() + '.' + extOf(blob);
    var r = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type });
    if (r.error) throw r.error;
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  // cancella dallo spazio file le foto non piu' usate (solo le proprie); se non riesce non blocca nulla
  async function dropFiles(bucket, urls) {
    if (!ME) return;
    var paths = (urls || []).map(function (u) { var i = String(u || '').indexOf('/public/' + bucket + '/'); return i < 0 ? '' : String(u).slice(i + 9 + bucket.length).split('?')[0]; })
      .filter(function (p) { return p.indexOf(ME.id + '/') === 0; });
    if (!paths.length) return;
    try { var r = await sb.storage.from(bucket).remove(paths); if (r.error) console.warn(r.error); } catch (e) { console.warn(e); }
  }

  /* ------------------------------------------------------------ accesso */
  async function getProfile(id) { var r = await sb.from('profiles').select('*').eq('id', id).maybeSingle(); if (r.error) throw r.error; return r.data || null; }
  function header() {
    var a = $('#acc'); if (!a) return;
    if (PROFILE) a.innerHTML = avatar(PROFILE, 22) + ' ' + esc(PROFILE.username); else a.textContent = '👤 ' + t('loginS');
    a.title = t('login');
    if (PROFILE && !$('#bell')) {
      a.insertAdjacentHTML('beforebegin',
        '<a id="feedl" class="ic" href="' + url('feed') + '" title="' + E('feedT') + '" aria-label="' + E('feedT') + '" style="text-decoration:none">📰</a>' +
        '<a id="bell" class="ic" href="' + url('notifications') + '" title="' + E('notT') + '" aria-label="' + E('notT') + '" style="text-decoration:none;position:relative">🔔<span id="bn" class="bdg" hidden></span></a>');
      pollBell();
      if (!bellTimer) bellTimer = setInterval(pollBell, 90000);
    } else if (!PROFILE) { var o1 = $('#feedl'), o2 = $('#bell'); if (o1) o1.remove(); if (o2) o2.remove(); }
  }
  async function start() {
    if (sb) {
      try {
        var r = await sb.auth.getSession();
        ME = r.data && r.data.session ? r.data.session.user : null;
        PROFILE = ME ? await getProfile(ME.id) : null; LOADERR = false; await loadSafety();
      } catch (e) { console.error(e); PROFILE = null; LOADERR = true; }
    }
    header(); mount();
  }

  /* ------------------------------------------------------------ gestione del team (solo admin) */
  function isAdmin() { return !!(PROFILE && PROFILE.role === 'admin'); }
  function teamErr(e) {
    var m = (e && e.message) || '';
    return m.indexOf('USER_NOT_FOUND') > -1 ? t('tNf') : m.indexOf('SELF_CHANGE') > -1 ? t('tSelf') : m.indexOf('FORBIDDEN') > -1 ? t('tForb') : m.indexOf('TARGET_SUSPENDED') > -1 ? t('tSusp') : t('errGeneric');
  }
  async function teamPage(el) {
    if (!ME || !PROFILE) { el.innerHTML = loginNote(E('teamT')); return; }
    if (!isAdmin()) { el.innerHTML = '<h1>' + E('teamT') + '</h1><p class="note">' + E('teamNo') + '</p>'; return; }
    var r = await sb.from('profiles').select('id,username,photo_url,country,role').in('role', ['admin', 'moderator']).order('username', { ascending: true });
    if (r.error) throw r.error;
    var rows = r.data || [], ad = rows.filter(function (x) { return x.role === 'admin'; }), mo = rows.filter(function (x) { return x.role === 'moderator'; });
    var lg = await sb.from('role_changes').select('*, admin:profiles!role_changes_admin_id_fkey(username), target:profiles!role_changes_target_id_fkey(username)').order('created_at', { ascending: false }).limit(10);
    function row(x) {
      var me_ = x.id === ME.id, btns = '';
      if (!me_) {
        btns = (x.role === 'admin' ? '<button type="button" class="ic" data-u="' + esc(x.username) + '" data-to="moderator">' + E('teamToMod') + '</button>' : '<button type="button" class="ic" data-u="' + esc(x.username) + '" data-to="admin">' + E('teamToAdmin') + '</button>') +
          ' <button type="button" class="ic" data-u="' + esc(x.username) + '" data-to="user">' + E('teamRm') + '</button>';
      }
      return '<li><a href="' + userUrl(x.username) + '" style="color:inherit;text-decoration:none;display:flex;align-items:center;gap:8px">' + avatar(x, 26) + flag(x.country) + ' ' + esc(x.username) + rb(x) + '</a>' +
        (me_ ? '<span class="note">' + E('teamYou') + '</span>' : '<span class="tact">' + btns + '</span>') + '</li>';
    }
    var h = '<h1>' + E('teamT') + '</h1><p class="note">' + E('teamD') + '</p>' +
      '<h2>' + E('teamAdm') + ' (' + ad.length + ')</h2><ul class="rl tl2">' + ad.map(row).join('') + '</ul>' +
      '<h2>' + E('teamMod') + ' (' + mo.length + ')</h2>' + (mo.length ? '<ul class="rl tl2">' + mo.map(row).join('') + '</ul>' : '<p class="note">' + E('teamNoMod') + '</p>') +
      '<h2>' + E('teamAdd') + '</h2><form id="tf" class="box" style="display:grid;gap:10px;max-width:420px"><input name="u" required minlength="3" maxlength="20" autocomplete="off" placeholder="' + E('fUser') + '">' +
      '<select name="r"><option value="moderator">' + E('teamRMod') + '</option><option value="admin">' + E('teamRAdm') + '</option></select>' +
      '<button type="submit">' + E('teamBtn') + '</button><span class="note" id="tm"></span><p class="note" style="margin:0">' + E('teamReg') + '</p></form>' +
      '<h2>' + E('teamLog') + '</h2>';
    var L2 = (lg.data || []);
    h += L2.length ? '<ul class="rl">' + L2.map(function (x) {
      return '<li><span><b>' + esc((x.admin && x.admin.username) || '?') + '</b> → <b>' + esc((x.target && x.target.username) || '?') + '</b>: ' + esc(x.old_role) + ' → ' + esc(x.new_role) + '</span><span class="note">' + esc(new Date(x.created_at).toLocaleDateString(L)) + '</span></li>';
    }).join('') + '</ul>' : '<p class="note">' + E('teamNoLog') + '</p>';
    el.innerHTML = h;
    async function change(u, to, msg) {
      var q = await sb.rpc('set_user_role', { target: u, new_role: to });
      if (q.error) { console.error(q.error); if (msg) msg.textContent = teamErr(q.error); return false; }
      teamPage(el); return true;
    }
    el.querySelectorAll('button[data-to]').forEach(function (b) {
      b.onclick = function () {
        var u = b.getAttribute('data-u'), to = b.getAttribute('data-to');
        var m = modal('<p>' + E(to === 'user' ? 'teamConfRm' : 'teamConf').replace('{u}', '<b>' + esc(u) + '</b>') + '</p><p><button type="button" id="cy">OK</button> <button type="button" class="ic" id="cn">' + E('cancel') + '</button> <span class="note" id="cm2"></span></p>');
        m.$('#cn').onclick = m.close;
        m.$('#cy').onclick = async function () { this.disabled = true; var ok = await change(u, to, m.$('#cm2')); if (ok) m.close(); else this.disabled = false; };
      };
    });
    var tf = $('#tf');
    tf.onsubmit = async function (e) {
      e.preventDefault(); var msg = $('#tm'), b = tf.querySelector('button[type=submit]'); b.disabled = true; msg.textContent = '';
      var ok = await change(tf.u.value.trim(), tf.r.value, msg);
      if (!ok) b.disabled = false;
    };
  }

  /* ------------------------------------------------------------ feed "Seguiti" e notifiche */
  var NK = { like: 'nLike', comment: 'nComment', reply: 'nReply', follow: 'nFollow', diary_like: 'nDLike', diary_comment: 'nDComment', diary_reply: 'nDReply' };
  function loginNote(title) { return '<h1>' + title + '</h1><p class="note"><a href="' + url('account') + '">' + E('needLoginC') + '</a></p>'; }
  async function feedPage(el) {
    if (!ME || !PROFILE) { el.innerHTML = loginNote(E('feedT')); return; }
    var f = await sb.from('follows').select('followee_id').eq('follower_id', ME.id);
    if (f.error) throw f.error;
    var ids = (f.data || []).map(function (x) { return x.followee_id; });
    if (!ids.length) { el.innerHTML = '<h1>' + E('feedT') + '</h1><p class="note">' + E('feedNo') + '</p><p><a href="' + url('community') + '">' + E('mComm') + '</a></p>'; return; }
    el.innerHTML = '<h1>' + E('feedT') + '</h1><h2>' + E('feedExpT') + '</h2><div id="fx"></div><h2>' + E('feedDiaT') + '</h2><div id="fd"></div>';
    feed($('#fx'), { users: ids, showCity: true, limit: 30 }).catch(function (e) { console.error(e); });
    if (MM.diariesOf) MM.diariesOf($('#fd'), ids).catch(function (e) { console.error(e); });
  }
  function setBadge(n) {
    var b = $('#bn'); if (!b) return;
    b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n;
    var bl = $('#bell'); if (bl) bl.setAttribute('aria-label', E('notT') + (n ? ' (' + n + ')' : ''));
  }
  var bellTimer = null;
  async function pollBell() {
    if (!sb || !ME || !PROFILE || document.hidden) return;
    var r = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', ME.id).eq('read', false);
    if (!r.error) setBadge(r.count || 0);
  }
  async function notifPage(el) {
    if (!ME || !PROFILE) { el.innerHTML = loginNote(E('notT')); return; }
    var r = await sb.from('notifications').select('*, actor:profiles!notifications_actor_id_fkey(username,photo_url), experiences(city_id), diaries(title)')
      .eq('user_id', ME.id).order('created_at', { ascending: false }).limit(50);
    if (r.error) throw r.error;
    var rows = r.data || [], unread = rows.filter(function (n) { return !n.read; }).length;
    var h = '<h1>' + E('notT') + '</h1>';
    if (!rows.length) h += '<p class="note">' + E('notEmpty') + '</p>';
    else h += '<div class="nl">' + rows.map(function (n) {
      var ac = n.actor || {}, c = n.experiences ? city(n.experiences.city_id) : null;
      var link = n.kind === 'follow' ? userUrl(ac.username || '') : n.experience_id ? expUrl(n.experience_id) : url('diary') + '?id=' + encodeURIComponent(n.diary_id);
      var txt = String(t(NK[n.kind] || 'nLike')).replace('{u}', '<b>' + esc(ac.username || '?') + '</b>');
      var sub = (n.diaries && n.diaries.title ? '“' + esc(n.diaries.title) + '” · ' : '') + (c ? '📍 ' + esc(c.n) + ' · ' : '') + esc(new Date(n.created_at).toLocaleDateString(L));
      return '<a class="nt' + (n.read ? '' : ' nu') + '" href="' + link + '">' + avatar(ac, 32) + '<span>' + txt + '<br><small class="note">' + sub + '</small></span></a>';
    }).join('') + '</div>';
    el.innerHTML = h;
    if (unread) {
      var u = await sb.from('notifications').update({ read: true }).eq('user_id', ME.id).eq('read', false);
      if (!u.error) setBadge(0);
    }
  }

  /* ------------------------------------------------------------ elenchi di esperienze */
  function card(x, st, showCity) {
    var p = x.profiles || {}, c = city(x.city_id), th = (x.photos && x.photos[0] && x.photos[0].u) || '', chips = [];
    if (x.budget_amount != null) chips.push('💶 ' + esc(x.budget_amount) + ' ' + esc(x.budget_currency || ''));
    [['📍', (x.places || []).length], ['🍽️', (x.eat || []).length], ['🛏️', (x.stay || []).length], ['📷', (x.photos || []).length], ['♥', st && st.likes], ['💬', st && st.comments]]
      .forEach(function (a) { if (a[1]) chips.push(a[0] + ' ' + a[1]); });
    return '<a class="post pc" href="' + expUrl(x.id) + '"><div class="pm"><div class="meta">' + avatar(p, 22) + '<b>' + esc(p.username || '?') + '</b>' + rb(p) + ' · ' + stars(x.rating) +
      (range(x) ? ' · ' + esc(range(x)) : '') + (x.hidden ? ' <span class="lbl">' + E('hiddenL') + '</span>' : '') + '</div>' +
      (showCity && c ? '<div class="meta">📍 ' + esc(c.n) + ', ' + esc(c.c) + '</div>' : '') +
      '<div class="cut">' + esc(x.story) + '</div>' + (chips.length ? '<div class="chips">' + chips.join(' · ') + '</div>' : '') + '</div>' +
      (th ? '<img class="th" alt="" src="' + esc(th) + '">' : '') + '</a>';
  }
  async function feed(el, o) {
    var q = sb.from('experiences').select('*, profiles!user_id(username,photo_url,role)').order('created_at', { ascending: false }).limit(o.limit || 50);
    if (o.city) q = q.eq('city_id', o.city);
    if (o.user) q = q.eq('user_id', o.user);
    if (o.users) q = q.in('user_id', o.users);
    if (!o.user && blkIds().length) q = q.not('user_id', 'in', '(' + blkIds().join(',') + ')');
    var r = await q;
    if (r.error) throw r.error;
    var rows = r.data || [];
    if (!rows.length) { el.className = ''; el.innerHTML = '<p class="note">' + E('empty') + '</p>'; return rows; }
    var st = {};
    try {
      var s = await sb.from('experience_stats').select('*').in('id', rows.map(function (x) { return x.id; }));
      (s.data || []).forEach(function (x) { st[x.id] = x; });
    } catch (e) { /* i conteggi sono facoltativi */ }
    el.className = 'plist';
    el.innerHTML = rows.map(function (x) { return card(x, st[x.id], o.showCity); }).join('');
    return rows;
  }
  async function cityFeed(el) {
    var id = el.getAttribute('data-city');
    citySummary(id).catch(function (e) { console.error(e); });       // il riepilogo e' facoltativo: se fallisce l'elenco resta
    await feed(el, { city: id });
  }
  /* riepilogo della citta': voto, spesa, durata, periodo e posti piu' consigliati, calcolati dalle esperienze pubblicate */
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function most(o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0]; }
  // la grafia piu' usata; a parita' quella con maiuscole e minuscole ("Colosseo", non "COLOSSEO" o "colosseo")
  function bestName(o) {
    function nice(n) { return n !== n.toUpperCase() && n !== n.toLowerCase() ? 1 : 0; }
    return Object.keys(o).sort(function (a, b) { return o[b] - o[a] || nice(b) - nice(a); })[0];
  }
  function placeKey(n) {                                    // "Il Colosseo", "colosseo " e "COLOSSEO" sono lo stesso posto
    var k = String(n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return k.replace(/^(il|lo|la|i|gli|le|l|the|el|los|las|les) (?=.)/, '');
  }
  function topPlaces(rows, f) {
    var g = {};
    rows.forEach(function (x) {
      (Array.isArray(x[f]) ? x[f] : []).forEach(function (p) {
        var k = p && p.n ? placeKey(p.n) : ''; if (!k) return;
        var o = g[k] || (g[k] = { who: {}, names: {} }), r = Math.max(1, Math.min(5, +p.r || 5)), nm = String(p.n).trim();
        (o.who[x.user_id] = o.who[x.user_id] || []).push(r); o.names[nm] = (o.names[nm] || 0) + 1;
      });
    });
    return Object.keys(g).map(function (k) {
      // ogni persona conta una volta sola, anche se ha scritto piu' esperienze
      var rs = Object.keys(g[k].who).map(function (u) { var a = g[k].who[u]; return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }), sum = rs.reduce(function (s, v) { return s + v; }, 0);
      return { n: bestName(g[k].names), c: rs.length, r: sum / rs.length, s: (sum + 6) / (rs.length + 2) };     // un solo 5 non supera tanti 4,5
    }).filter(function (p) { return p.r >= 3; }).sort(function (a, b) { return b.s - a.s || b.c - a.c || a.n.localeCompare(b.n, L); }).slice(0, 5);
  }
  async function citySummary(id) {
    var el = $('#city-sum'); if (!el) return;
    var q = sb.from('experiences').select('user_id,rating,budget_amount,budget_currency,trip_start,trip_end,places,eat,stay').eq('city_id', id).eq('hidden', false).order('created_at', { ascending: false }).limit(500);
    if (blkIds().length) q = q.not('user_id', 'in', '(' + blkIds().join(',') + ')');
    var r = await q; if (r.error) throw r.error;
    var rows = r.data || []; if (!rows.length) { el.innerHTML = ''; return; }
    function num(v, d) { return v.toLocaleString(L, { maximumFractionDigits: d }); }
    function ppl(n) { return t(n === 1 ? 'csP1' : 'csPn').replace('{n}', n); }
    var avg = rows.reduce(function (s, x) { return s + x.rating; }, 0) / rows.length, cur = {}, mon = {}, days = [], nm = 0, st = [];
    st.push(['★ ' + num(avg, 1), 'csRate']);
    rows.forEach(function (x) {
      if (+x.budget_amount > 0 && x.budget_currency) cur[x.budget_currency] = (cur[x.budget_currency] || 0) + 1;
      if (!x.trip_start) return;
      var m = +x.trip_start.slice(5, 7) - 1; mon[m] = (mon[m] || 0) + 1; nm++;
      if (x.trip_end) days.push(Math.round((Date.parse(x.trip_end) - Date.parse(x.trip_start)) / 864e5) + 1);
    });
    var cc = most(cur);                                     // valute diverse non si sommano: si usa la piu' frequente
    if (cc) st.push([num(median(rows.filter(function (x) { return +x.budget_amount > 0 && x.budget_currency === cc; }).map(function (x) { return +x.budget_amount; })), 0) + ' ' + cc, 'csBud']);
    if (days.length) { var dd = Math.round(median(days)); st.push([dd + ' ' + t(dd === 1 ? 'csD1' : 'csDn'), 'csDur']); }
    if (nm >= 3) st.push([new Date(2024, +most(mon), 15).toLocaleDateString(L, { month: 'long' }), 'csWhen']);
    var h = '<h2>' + E('csT') + '</h2><div class="ds dss">' + st.map(function (x) { return '<div><b>' + esc(x[0]) + '</b><span>' + E(x[1]) + '</span></div>'; }).join('') + '</div>';
    var ls = [['places', '📍', 'lPl'], ['eat', '🍽️', 'lEat'], ['stay', '🛏️', 'lStay']].map(function (a) {
      var tp = topPlaces(rows, a[0]); if (!tp.length) return '';
      return '<div class="box"><b>' + a[1] + ' ' + E(a[2]) + '</b><ol>' + tp.map(function (p) { return '<li><span>' + esc(p.n) + '</span><small class="note">★ ' + num(p.r, 1) + ' · ' + esc(ppl(p.c)) + '</small></li>'; }).join('') + '</ol></div>';
    }).join('');
    el.innerHTML = h + (ls ? '<div class="cs">' + ls + '</div>' : '') + '<p class="note">' + E(rows.length === 1 ? 'csN1' : 'csNn').replace('{n}', rows.length) + '</p>';
  }
  async function latestFeed(el) { await feed(el, { limit: +el.getAttribute('data-n') || 4, showCity: true }); }
  async function communityFeed(el) { await feed(el, { limit: 30, showCity: true }); }

  /* ------------------------------------------------------------ modulo "condividi la tua esperienza" */
  function starOpts() { return [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + '★★★★★'.slice(0, n) + '</option>'; }).join(''); }
  function srow() { return '<div class="rw"><input class="rn" maxlength="80" placeholder="' + E('pName') + '"><select class="rs">' + starOpts() + '</select><button type="button" class="ic rm" aria-label="Remove">✕</button></div>'; }
  function prow() { return '<div class="rw pr"><input type="file" class="pf" accept="image/*"><input class="pc" maxlength="120" placeholder="' + E('pCap') + '"><button type="button" class="ic rm" aria-label="Remove">✕</button></div>'; }
  function lst(id, lbl, fn) { return '<fieldset class="fs"><legend>' + E(lbl) + '</legend><div id="' + id + '">' + fn() + '</div><button type="button" class="ic" data-add="' + id + '">' + E('add1') + '</button></fieldset>'; }

  async function shareBlock(el) {
    var cityId = el.getAttribute('data-city');
    if (!ME || !PROFILE) { el.innerHTML = '<p><a class="btn" href="' + url('account') + '">' + E('needLogin') + '</a></p>'; return; }
    el.innerHTML = '<p><button type="button" id="ob">＋ ' + E('add') + '</button></p>';
    $('#ob').onclick = function () { openForm(cityId); };
  }
  function openForm(cityId) {
    var m = modal('<b>' + E('add') + '</b><form id="f"><div class="who">' + avatar(PROFILE, 36) + '<b>' + esc(PROFILE.username) + '</b></div>' +
      '<div class="row"><label class="note">' + E('lDate') + '<input type="date" name="d"></label><label class="note">' + E('lDate2') + '<input type="date" name="d2"></label></div>' +
      '<label class="note">' + E('lTot') + '<select name="r">' + starOpts() + '</select></label>' +
      '<label class="note">' + E('lTrip') + '<textarea name="x" rows="4" required maxlength="2000" placeholder="' + E('text') + '"></textarea></label>' +
      lst('l-pl', 'lPl', srow) + lst('l-ea', 'lEat', srow) + lst('l-st', 'lStay', srow) + lst('l-ph', 'lPh', prow) + '<span class="note">' + E('pNote') + '</span>' +
      '<div class="row"><label class="note">' + E('lBud') + '<input type="number" name="b" min="0" step="any"></label><label class="note">&nbsp;<select name="c"><option>€</option><option>$</option><option>£</option></select></label></div>' +
      '<button type="submit">' + E('send') + '</button><span class="note" id="fm"></span></form>');
    var f = m.$('#f');
    f.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('rm')) { var rw = b.closest('.rw'); if (rw.parentNode.children.length > 1) rw.remove(); else Array.prototype.forEach.call(rw.querySelectorAll('input'), function (i) { i.value = ''; }); }
      else if (b.getAttribute('data-add')) { var id = b.getAttribute('data-add'); document.getElementById(id).insertAdjacentHTML('beforeend', id === 'l-ph' ? prow() : srow()); }
    };
    f.d.onchange = function () { f.d2.min = f.d.value; };
    f.onsubmit = async function (e) {
      e.preventDefault(); var up = [];
      var btn = f.querySelector('button[type=submit]'), fm = m.$('#fm'); btn.disabled = true; fm.textContent = '';
      var story = f.x.value.trim();
      if (story.length < 20) { fm.textContent = t('errShort'); btn.disabled = false; return; }
      if ((story.match(/https?:\/\/|www\./gi) || []).length > 2) { fm.textContent = t('errLinks'); btn.disabled = false; return; }
      function rows(id) {
        return Array.prototype.map.call(m.el.querySelectorAll('#' + id + ' .rw'), function (r) { return { n: r.querySelector('.rn').value.trim(), r: +r.querySelector('.rs').value }; })
          .filter(function (x) { return x.n; }).slice(0, 20);
      }
      try {
        var rec = { user_id: ME.id, city_id: cityId, rating: +f.r.value, trip_start: f.d.value || null, trip_end: f.d2.value || null, story: story,
          places: rows('l-pl'), eat: rows('l-ea'), stay: rows('l-st'), photos: [] };
        if (rec.trip_start && rec.trip_end && rec.trip_end < rec.trip_start) { var tmp = rec.trip_start; rec.trip_start = rec.trip_end; rec.trip_end = tmp; }
        if (f.b.value !== '') { rec.budget_amount = +f.b.value; rec.budget_currency = f.c.value; }
        var pr = m.el.querySelectorAll('#l-ph .rw');
        for (var i = 0; i < pr.length && rec.photos.length < 6; i++) {
          var fl = pr[i].querySelector('.pf').files[0]; if (!fl) continue;
          var pu = await upload('photos', await shrink(fl)); up.push(pu);
          rec.photos.push({ u: pu, c: pr[i].querySelector('.pc').value.trim() });
        }
        var ins = await sb.from('experiences').insert(rec);
        if (ins.error) throw ins.error;
        m.close(); mount();
      } catch (err) { console.error(err); dropFiles('photos', up); fm.textContent = errMsg(err); btn.disabled = false; }
    };
  }

  /* ------------------------------------------------------------ segnalazioni */
  function openReport(type, id) {
    if (!ME || !PROFILE) { location.href = url('account'); return; }
    var m = modal('<b>' + E('rpT') + '</b><form><select name="r">' + ['spam', 'offensive', 'photo', 'false', 'other'].map(function (k) { return '<option value="' + k + '">' + E('rp_' + k) + '</option>'; }).join('') +
      '</select><textarea name="n" rows="3" maxlength="400" placeholder="' + E('rpN') + '"></textarea><button type="submit">' + E('rpS') + '</button><span class="note" id="rpm"></span></form>' +
      '<p class="note"><a href="' + url('rules') + '">' + E('rulesT') + '</a></p>');
    m.$('form').onsubmit = async function (e) {
      e.preventDefault(); var f = e.target, b = f.querySelector('button[type=submit]'); b.disabled = true;
      var r = await sb.from('reports').insert({ reporter_id: ME.id, target_type: type, target_id: id, reason: f.r.value, note: f.n.value.trim() || null });
      if (r.error && r.error.code !== '23505') { console.error(r.error); m.$('#rpm').textContent = errMsg(r.error); b.disabled = false; return; }
      m.$('#rpm').textContent = t('rpOk'); setTimeout(m.close, 1400);
    };
  }

  /* ------------------------------------------------------------ pagina di una esperienza */
  function rlist(ic, lbl, a) {
    if (!a || !a.length) return '';
    return '<div class="pl"><span class="lbl" style="margin:0">' + E(lbl) + '</span><ul>' + a.map(function (x) { return '<li>' + ic + ' ' + esc(x.n) + ' <span class="tag">' + stars(x.r) + '</span></li>'; }).join('') + '</ul></div>';
  }
  async function setHidden(table, id, hidden) {
    var r = await sb.from(table).update({ hidden: hidden }).eq('id', id);
    if (r.error) throw r.error;
    // si chiudono le segnalazioni aperte: altrimenti, dopo un ripristino, basterebbe una nuova segnalazione per nasconderlo ancora
    await sb.from('reports').update({ status: hidden ? 'actioned' : 'dismissed' }).eq('target_id', id).eq('status', 'open');
  }
  async function expPage(el) {
    var id = new URLSearchParams(location.search).get('id'), x = null;
    if (id) { var r = await sb.from('experiences').select('*, profiles!user_id(username,photo_url,role,country)').eq('id', id).maybeSingle(); x = r.data; }
    if (!x) { el.innerHTML = backLink(url('community')) + '<p class="note">' + E('nf') + '</p>'; return; }
    var p = x.profiles || {}, c = city(x.city_id), mine = !!(ME && x.user_id === ME.id);
    if (isBlk(x.user_id) && !isMod()) { el.innerHTML = backLink(url('community')) + blockedNote(p.username, x.user_id); return; }
    var h = backLink(c ? c.u : url('community'), c ? c.n : '') + '<h1 class="ah">' + avatar(p, 44) + '<a href="' + userUrl(p.username) + '" style="color:inherit">' + esc(p.username) + '</a>' + rb(p) + '</h1>' +
      '<div class="meta">' + stars(x.rating) + (c ? ' · ' + esc(c.n) + ', ' + esc(c.c) : '') + (range(x) ? ' · ' + esc(range(x)) : '') + (x.hidden ? ' <span class="lbl">' + E('hiddenL') + '</span>' : '') + '</div>' +
      '<div class="box"><b>' + E('lTrip') + '</b><div style="white-space:pre-wrap;margin-top:6px">' + esc(x.story) + '</div>' + trb() + '</div>';
    if (x.budget_amount != null) h += '<p class="meta">' + E('lBud') + ': <b>' + esc(x.budget_amount) + ' ' + esc(x.budget_currency || '') + '</b></p>';
    h += rlist('📍', 'lPl', x.places) + rlist('🍽️', 'lEat', x.eat) + rlist('🛏️', 'lStay', x.stay);
    (x.photos || []).forEach(function (ph) { h += '<figure class="fg"><img alt="" src="' + esc(ph.u) + '">' + (ph.c ? '<figcaption>' + esc(ph.c) + '</figcaption>' : '') + '</figure>'; });
    el.innerHTML = h + '<div id="lk"></div><h2>' + E('cmt') + '</h2><div id="cm"></div><div id="cfw"></div>';
    await Promise.all([loadLikes(x, mine), loadComments(x), commentForm(x)]);
  }
  async function loadLikes(x, mine) {
    var box = $('#lk'), r = await sb.from('likes').select('user_id').eq('experience_id', x.id), rows = r.data || [];
    var liked = !!(ME && rows.some(function (l) { return l.user_id === ME.id; }));
    var h = '<button type="button" id="lb" class="ic"' + (mine ? ' disabled' : '') + '>' + (liked ? '♥' : '♡') + ' ' + E('like') + ' · ' + rows.length + '</button>';
    if (!mine) h += ' <button type="button" id="rpb" class="ic">🚩 ' + E('rpBtn') + '</button>';
    if (!x.hidden) h += ' <button type="button" id="shb" class="ic">↗ ' + E('shT') + '</button>';
    if (mine && (x.photos || []).length) h += ' <button type="button" id="vdb" class="ic">🎬 ' + E('vidB') + '</button>';
    if (mine) h += ' <button type="button" id="xd" class="ic">🗑 ' + E('diDel') + '</button>';
    if (isMod()) h += ' <button type="button" id="hb" class="ic">' + E(x.hidden ? 'modRestore' : 'modHide') + '</button>';
    box.innerHTML = h;
    var lb = $('#lb');
    lb.onclick = async function () {
      if (!ME || !PROFILE) { location.href = url('account'); return; }
      lb.disabled = true;
      var q = liked ? await sb.from('likes').delete().eq('experience_id', x.id).eq('user_id', ME.id) : await sb.from('likes').insert({ experience_id: x.id, user_id: ME.id });
      if (q.error) { console.error(q.error); say(errMsg(q.error)); }
      loadLikes(x, mine);
    };
    var rp = $('#rpb'); if (rp) rp.onclick = function () { openReport('experience', x.id); };
    var sh = $('#shb'); if (sh) sh.onclick = function () { shareExp(x); };
    var vb = $('#vdb'); if (vb) vb.onclick = function () { videoExp(x); };
    var xd = $('#xd'); if (xd) xd.onclick = function () {
      askDelete(async function () {
        var r = await sb.from('experiences').delete().eq('id', x.id); if (r.error) throw r.error;
        await dropFiles('photos', (x.photos || []).map(function (p) { return p.u; }));
        var c = city(x.city_id); location.href = c ? c.u : url('community');
      });
    };
    var hb = $('#hb'); if (hb) hb.onclick = async function () {
      hb.disabled = true;
      try { await setHidden('experiences', x.id, !x.hidden); location.reload(); } catch (e) { console.error(e); hb.disabled = false; }
    };
  }
  function askDelete(fn) {
    var m = modal('<b>' + E('diConf') + '</b><p style="display:flex;gap:8px;margin:0"><button type="button" id="cy">' + E('diYes') + '</button><button type="button" class="ic" id="cn">' + E('diNo') + '</button> <span class="note" id="ce"></span></p>');
    m.$('#cn').onclick = m.close;
    m.$('#cy').onclick = async function () { this.disabled = true; try { await fn(); m.close(); } catch (e) { console.error(e); m.$('#ce').textContent = errMsg(e); this.disabled = false; } };
  }
  var replyTo = null;
  async function loadComments(x) {
    var box = $('#cm'), r = await sb.from('comments').select('*, profiles!user_id(username,photo_url,role)').eq('experience_id', x.id).order('created_at', { ascending: true });
    var cm = (r.data || []).filter(function (c) { return isMod() || !isBlk(c.user_id); }), top = cm.filter(function (c) { return !c.parent_id; });
    function one(c, sub) {
      var p = c.profiles || {}, d = c.created_at ? new Date(c.created_at).toLocaleDateString(L) : '';
      return '<div class="cm' + (sub ? ' rp' : '') + '"><div class="meta">' + avatar(p, 22) + '<b>' + esc(p.username || '?') + '</b>' + rb(p) + (d ? ' · ' + esc(d) : '') + (c.hidden ? ' <span class="lbl">' + E('hiddenL') + '</span>' : '') + '</div>' +
        '<div style="white-space:pre-wrap">' + esc(c.body) + '</div>' + trb() +
        (sub || !ME || !PROFILE ? '' : '<button type="button" class="ic" data-r="' + esc(c.id) + '" data-n="' + esc(p.username || '') + '">' + E('reply') + '</button>') +
        (ME && PROFILE && c.user_id !== ME.id ? ' <button type="button" class="ic" data-rp="' + esc(c.id) + '" aria-label="' + E('rpBtn') + '">🚩</button>' : '') +
        (ME && c.user_id === ME.id ? ' <button type="button" class="ic" data-dc="' + esc(c.id) + '">' + E('diDel') + '</button>' : '') +
        (isMod() ? ' <button type="button" class="ic" data-hc="' + esc(c.id) + '" data-h="' + (c.hidden ? '0' : '1') + '">' + E(c.hidden ? 'modRestore' : 'modHide') + '</button>' : '') + '</div>';
    }
    box.innerHTML = top.length ? top.map(function (c) { return one(c, 0) + cm.filter(function (q) { return q.parent_id === c.id; }).map(function (q) { return one(q, 1); }).join(''); }).join('') : '<p class="note">' + E('noCm') + '</p>';
    box.onclick = async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.getAttribute('data-rp')) { openReport('comment', b.getAttribute('data-rp')); return; }
      if (b.getAttribute('data-dc')) { askDelete(async function () { var r = await sb.from('comments').delete().eq('id', b.getAttribute('data-dc')); if (r.error) throw r.error; loadComments(x); }); return; }
      if (b.getAttribute('data-hc')) { try { await setHidden('comments', b.getAttribute('data-hc'), b.getAttribute('data-h') === '1'); } catch (er) { console.error(er); } loadComments(x); return; }
      if (b.getAttribute('data-r')) {
        replyTo = { id: b.getAttribute('data-r'), n: b.getAttribute('data-n') };
        var rt = $('#rt'); if (rt) { rt.hidden = false; rt.innerHTML = '↪ ' + E('reply') + ' ' + esc(replyTo.n) + ' <button type="button" class="ic" id="rx">✕</button>'; $('#rx').onclick = function () { replyTo = null; rt.hidden = true; }; }
        var ta = $('#cfw textarea'); if (ta) ta.focus();
      }
    };
  }
  async function commentForm(x) {
    var w = $('#cfw');
    if (!ME || !PROFILE) { w.innerHTML = '<p class="note"><a href="' + url('account') + '">' + E('needLoginC') + '</a></p>'; return; }
    replyTo = null;
    w.innerHTML = '<form id="cf" style="display:grid;gap:8px"><div id="rt" class="note" hidden></div><div class="who">' + avatar(PROFILE, 30) + '<b>' + esc(PROFILE.username) + '</b></div>' +
      '<textarea name="x" rows="2" required maxlength="600" placeholder="' + E('cmtPh') + '"></textarea><button type="submit">' + E('send') + '</button><span class="note" id="cfm"></span></form>';
    var cf = $('#cf');
    cf.onsubmit = async function (e) {
      e.preventDefault(); var b = cf.querySelector('button[type=submit]'), ct = cf.x.value.trim(), msg = $('#cfm'); b.disabled = true; msg.textContent = '';
      if ((ct.match(/https?:\/\/|www\./gi) || []).length > 2) { msg.textContent = t('errLinks'); b.disabled = false; return; }
      var r = await sb.from('comments').insert({ experience_id: x.id, user_id: ME.id, parent_id: replyTo ? replyTo.id : null, body: ct });
      if (r.error) { console.error(r.error); msg.textContent = errMsg(r.error); b.disabled = false; return; }
      cf.x.value = ''; replyTo = null; $('#rt').hidden = true; b.disabled = false; loadComments(x);
    };
  }

  /* ------------------------------------------------------------ dati personali (GDPR): esporta ed elimina */
  async function exportData() {
    var out = { exported_at: new Date().toISOString(), user_id: ME.id }, q = [
      ['profile', 'profiles', 'id', ME.id], ['experiences', 'experiences', 'user_id', ME.id], ['comments', 'comments', 'user_id', ME.id],
      ['likes', 'likes', 'user_id', ME.id], ['following', 'follows', 'follower_id', ME.id], ['followers', 'follows', 'followee_id', ME.id],
      ['reports_made', 'reports', 'reporter_id', ME.id], ['diaries', 'diaries', 'user_id', ME.id], ['diary_entries', 'diary_entries', 'user_id', ME.id],
      ['diary_likes', 'diary_likes', 'user_id', ME.id], ['diary_comments', 'diary_comments', 'user_id', ME.id],
      ['notifications', 'notifications', 'user_id', ME.id], ['blocked_people', 'blocks', 'blocker_id', ME.id], ['suspensions', 'suspensions', 'user_id', ME.id]];
    for (var i = 0; i < q.length; i++) {
      var r = await sb.from(q[i][1]).select('*').eq(q[i][2], q[i][3]);
      out[q[i][0]] = r.error ? { error: r.error.message } : r.data;
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    a.download = 'mappamondo-' + (PROFILE ? PROFILE.username : 'dati') + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  async function removeMyFiles() {
    var buckets = ['avatars', 'photos'];
    for (var i = 0; i < buckets.length; i++) {
      for (var n = 0; n < 20; n++) {                                  // al massimo 20 giri da 1000 file
        var l = await sb.storage.from(buckets[i]).list(ME.id, { limit: 1000 });
        if (l.error) throw l.error;
        if (!l.data || !l.data.length) break;
        var rm = await sb.storage.from(buckets[i]).remove(l.data.map(function (f) { return ME.id + '/' + f.name; }));
        if (rm.error) throw rm.error;
      }
    }
  }
  function deleteAccountModal() {
    var name = (PROFILE && PROFILE.username) || '';
    var m = modal('<h2>' + E('delT') + '</h2><p>' + E('delD') + '</p><p class="note">' + E('delType') + ' <b>' + esc(name) + '</b></p>' +
      '<input id="dn" autocomplete="off"><p style="margin-top:12px"><button type="button" id="dok" disabled style="background:#b3261e">' + E('delBtn') + '</button> <span class="note" id="dm"></span></p>');
    var inp = m.$('#dn'), ok = m.$('#dok');
    inp.oninput = function () { ok.disabled = inp.value.trim() !== name; };
    ok.onclick = async function () {
      ok.disabled = true; m.$('#dm').textContent = '…';
      try {
        await removeMyFiles();
        var r = await sb.rpc('delete_my_account'); if (r.error) throw r.error;
        try { await sb.auth.signOut(); } catch (e) { }
        location.href = BASE + '/' + L + '/';
      } catch (e) { console.error(e); m.$('#dm').textContent = t('delErr'); ok.disabled = false; }
    };
  }

  /* ------------------------------------------------------------ traduzione dei testi degli utenti */
  function trb() { return '<button type="button" class="ic trb" data-tr>🌐 ' + E('trB') + '</button>'; }
  var trBusy = false;
  async function translateText(txt) {
    // 1) traduttore integrato nel browser (Chrome): il testo non esce dal dispositivo
    if (self.Translator && self.LanguageDetector) {
      try {
        var det = await (await self.LanguageDetector.create()).detect(txt);
        var src = det && det[0] && det[0].detectedLanguage;
        if (src && src !== 'und') {
          if (src.slice(0, 2) === L) return { same: true };
          var av = await self.Translator.availability({ sourceLanguage: src, targetLanguage: L });
          if (av !== 'unavailable') {
            var tr = await self.Translator.create({ sourceLanguage: src, targetLanguage: L });
            return { text: await tr.translate(txt) };
          }
        }
      } catch (e) { console.warn('translator', e); }
    }
    return null;
  }
  document.addEventListener('click', async function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-tr]'); if (!b || trBusy) return;
    var el = b.previousElementSibling; if (!el) return;
    if (el.hasAttribute('data-orig')) {                       // già tradotto: torna all'originale
      el.textContent = el.getAttribute('data-orig'); el.removeAttribute('data-orig'); b.textContent = '🌐 ' + t('trB'); return;
    }
    var txt = el.textContent.trim(); if (!txt) return;
    trBusy = true; var old = b.textContent; b.textContent = '…';
    var r = null;
    try { r = await translateText(txt); } finally { trBusy = false; }
    if (r && r.same) { b.textContent = t('trSame'); setTimeout(function () { b.textContent = old; }, 2500); return; }
    if (r && r.text) { el.setAttribute('data-orig', el.textContent); el.textContent = r.text; b.textContent = '↺ ' + t('trOrig'); return; }
    // 2) altrimenti apre Google Traduttore in una nuova scheda (si invia il testo a Google solo se premi il pulsante)
    b.textContent = old;
    window.open('https://translate.google.com/?sl=auto&tl=' + encodeURIComponent(L) + '&op=translate&text=' + encodeURIComponent(txt.slice(0, 4500)), '_blank', 'noopener');
  });

  /* paese suggerito in base al dispositivo (fuso orario, poi lingua del browser): nessuna chiamata a servizi esterni */
  var TZC = { 'Europe/Rome': 'IT', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/London': 'GB', 'Europe/Lisbon': 'PT', 'Europe/Vienna': 'AT',
    'Europe/Zurich': 'CH', 'Europe/Brussels': 'BE', 'Europe/Amsterdam': 'NL', 'Europe/Athens': 'GR', 'Europe/Dublin': 'IE', 'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Stockholm': 'SE',
    'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI', 'Europe/Budapest': 'HU', 'Europe/Bucharest': 'RO', 'Europe/Istanbul': 'TR', 'Europe/Zagreb': 'HR', 'Europe/Malta': 'MT',
    'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Mexico_City': 'MX',
    'America/Sao_Paulo': 'BR', 'America/Argentina/Buenos_Aires': 'AR', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Kolkata': 'IN', 'Asia/Bangkok': 'TH', 'Asia/Dubai': 'AE',
    'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Pacific/Auckland': 'NZ', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA', 'Africa/Johannesburg': 'ZA' };
  function guessCountry(valid) {
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
    var c = TZC[tz]; if (c && valid.indexOf(c) > -1) return c;
    var ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < ls.length; i++) { var m = /[-_]([A-Za-z]{2})\b/.exec(ls[i] || ''); if (m && valid.indexOf(m[1].toUpperCase()) > -1) return m[1].toUpperCase(); }
    return '';
  }

  /* ------------------------------------------------------------ account e profili */
  async function accountPage(el) {
    if (!ME) {
      el.innerHTML = '<h1>' + E('regT') + '</h1><p class="sub">' + E('regSignedOut') + '</p><button type="button" id="gl">' + E('loginG') + '</button>';
      $('#gl').onclick = function () { sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + url('account') } }); };
      return;
    }
    if (LOADERR) throw new Error('PROFILE_LOAD');          // altrimenti chi e' gia' iscritto vedrebbe il modulo di registrazione
    if (PROFILE) { await profileView(el, PROFILE); return; }
    var gc = guessCountry(CC);
    var opts = CC.map(function (c) { return { c: c, n: cname(c) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, L); })
      .map(function (x) { return '<option value="' + x.c + '"' + (x.c === gc ? ' selected' : '') + '>' + flag(x.c) + ' ' + esc(x.n) + '</option>'; }).join('');
    el.innerHTML = '<h1>' + E('regT') + '</h1><p class="sub">' + E('regD') + '</p><div class="box"><form id="rf" style="display:grid;gap:12px">' +
      '<input name="u" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_.\\-]{3,20}" placeholder="' + E('fUser') + '" autocomplete="off">' +
      '<label class="note">' + E('cName') + '<select name="c" required><option value="">' + E('cSel') + '</option>' + opts + '</select></label>' + (gc ? '<p class="note" style="margin:-6px 0 0">' + E('cAuto') + '</p>' : '') +
      '<label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="o" required style="width:auto"> ' + E('over14') + '</label>' +
      '<button type="submit">' + E('regBtn') + '</button><span class="note" id="rm"></span></form></div>' +
      '<p><button type="button" class="ic" id="lo">' + E('logout') + '</button></p>';
    $('#lo').onclick = function () { sb.auth.signOut(); };
    var rf = $('#rf');
    rf.onsubmit = async function (e) {
      e.preventDefault(); var m = $('#rm'), b = rf.querySelector('button[type=submit]'); m.textContent = ''; b.disabled = true;
      var r = await sb.from('profiles').insert({ id: ME.id, username: rf.u.value.trim(), country: rf.c.value, over14: true });
      if (r.error) { m.textContent = r.error.code === '23505' || /RESERVED_NAME/.test(r.error.message) ? t('errUser') : /SUSPENDED/.test(r.error.message) ? t('errSuspReg') : t('errGeneric'); b.disabled = false; return; }
      PROFILE = await getProfile(ME.id); await loadSafety(); header(); mount();
    };
  }
  async function userPage(el) {
    var u = new URLSearchParams(location.search).get('u'), p = null;
    if (u) { var r = await sb.from('profiles').select('*').eq('username', u).maybeSingle(); p = r.data; }
    if (!p) { el.innerHTML = backLink(url('community')) + '<p class="note">' + E('userNf') + '</p>'; return; }
    await profileView(el, p);
  }
  async function profileView(el, p) {
    var own = !!(ME && ME.id === p.id), uid = p.id, sus = null, canSus = false, blkd = isBlk(uid);
    var r1 = await sb.from('experiences').select('id,city_id').eq('user_id', uid);
    var mine = r1.data || [], ids = mine.map(function (x) { return x.id; });
    var likes = 0;
    if (ids.length) { var r2 = await sb.from('likes').select('experience_id', { count: 'exact', head: true }).in('experience_id', ids); likes = r2.count || 0; }
    var r3 = await sb.from('comments').select('id', { count: 'exact', head: true }).eq('user_id', uid);
    var fr = await sb.from('follows').select('*').or('follower_id.eq.' + uid + ',followee_id.eq.' + uid);
    var fo = fr.data || [], following = fo.filter(function (f) { return f.follower_id === uid; }).map(function (f) { return f.followee_id; });
    var followers = fo.filter(function (f) { return f.followee_id === uid; }).map(function (f) { return f.follower_id; });
    var others = {}; following.concat(followers).forEach(function (i) { others[i] = 1; });
    var pm = {}, oid = Object.keys(others);
    if (oid.length) { var r4 = await sb.from('profiles').select('id,username,photo_url,country,role').in('id', oid); (r4.data || []).forEach(function (q) { pm[q.id] = q; }); }
    if (own) sus = SUSP;
    else if (isMod() && BLK) {                              // BLK diverso da null = blocks.sql eseguito
      canSus = p.role !== 'admin' && (p.role !== 'moderator' || isAdmin());
      var rs = await sb.from('suspensions').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(20);
      sus = (rs.data || []).filter(active)[0] || null;
    }
    var bl = [];
    if (own && blkIds().length) { var r5 = await sb.from('profiles').select('id,username,photo_url,country,role').in('id', blkIds()); bl = r5.data || []; }
    var isF = !!(ME && followers.indexOf(ME.id) > -1);
    var st = { rev: mine.length, lik: likes, com: r3.count || 0 };
    function ulist(a) {
      if (!a.length) return '<p class="note">' + E('noneY') + '</p>';
      return '<ul class="rl">' + a.map(function (i) { var q = pm[i]; return q ? '<li><a href="' + userUrl(q.username) + '" style="color:inherit;text-decoration:none;display:flex;align-items:center;gap:8px">' + avatar(q, 22) + flag(q.country) + ' ' + esc(q.username) + rb(q) + '</a></li>' : ''; }).join('') + '</ul>';
    }
    var visited = [], seen = {};
    mine.forEach(function (x) { var c = city(x.city_id); if (c && !seen[x.city_id]) { seen[x.city_id] = 1; visited.push('<a href="' + esc(c.u) + '">' + esc(c.n) + ', ' + esc(c.c) + '</a>'); } });
    var h = '<div class="ph">' + (p.photo_url ? '<img class="av" alt="" src="' + esc(p.photo_url) + '">' : '<div class="av">' + esc((p.username || '?').charAt(0).toUpperCase()) + '</div>') +
      '<div><h1 style="margin:0">' + esc(p.username) + rb(p) + '</h1><div class="meta">' + flag(p.country) + ' ' + esc(cname(p.country)) + '</div></div></div>';
    if (own) h += '<p><label class="ic" style="cursor:pointer;display:inline-block">📷 ' + E('chPhoto') + '<input type="file" id="pfile" accept="image/*" hidden></label> <button type="button" class="ic" id="lo">' + E('logout') + '</button>' +
      (isAdmin() ? ' <a class="ic" href="' + url('team') + '">👥 ' + E('teamLink') + '</a>' : '') + (isMod() ? ' <a class="ic" href="' + url('moderation') + '">🛡️ ' + E('modT') + '</a>' : '') + '</p>';
    else if (ME && PROFILE) h += '<p>' + (blkd ? '' : '<button type="button" id="fb">' + E(isF ? 'unfollow' : 'follow') + '</button>') +
      (BLK && !blkd ? ' <button type="button" class="ic" id="blk">🚫 ' + E('blB') + '</button>' : '') +
      (canSus ? ' <button type="button" class="ic" id="sus">⛔ ' + E(sus ? 'suEdit' : 'suB') + '</button>' + (sus ? ' <button type="button" class="ic" id="uns">' + E('suLift') + '</button>' : '') : '') + '</p>';
    if (sus) h += '<div class="box susp"><b>⛔ ' + E(own ? 'suMine' : 'suIs') + '</b> · ' + esc(untilTxt(sus)) + '<br>' + E('suWhy') + ': ' + esc(sus.reason) + (own ? '<p class="note" style="margin:8px 0 0">' + E('suCan') + '</p>' : '') + '</div>';
    if (blkd) h += blockedNote(p.username, uid);
    if (blkd && !isMod()) { el.innerHTML = h; return; }
    h += '<div class="box"><b>' + E('bT') + '</b>' + ['rev', 'lik', 'com'].map(function (k) {
      var v = st[k], lbl = { rev: 'bRev', lik: 'bLik', com: 'bCom' }[k];
      return '<div class="st"><span>' + E(lbl) + ': <b>' + v + '</b></span><span>' + TIERS[k].map(function (n, i) { return '<span class="bd' + (v >= n ? ' on' : '') + '" title="' + n + '">' + ['🥉', '🥈', '🥇'][i] + '</span>'; }).join(' ') + '</span></div>';
    }).join('') + '</div>';
    h += '<h2>' + E('revs') + ' (' + mine.length + ')</h2><div id="pfeed"></div><div id="pdia"></div>';
    h += '<h2>' + E('fwg') + ' (' + following.length + ')</h2>' + ulist(following) + '<h2>' + E(own ? 'fwr' : 'fwr2') + ' (' + followers.length + ')</h2>' + ulist(followers);
    h += '<h2>' + E('visitedL') + '</h2>' + (visited.length ? '<p class="meta">📍 ' + visited.join(' · ') + '</p>' : '<p class="note">' + E('noneY') + '</p>');
    if (own && bl.length) h += '<h2>' + E('blList') + ' (' + bl.length + ')</h2><ul class="rl">' + bl.map(function (q) { return '<li><span>' + avatar(q, 22) + ' ' + esc(q.username) + '</span><button type="button" class="ic" data-unblock="' + esc(q.id) + '">' + E('blUn') + '</button></li>'; }).join('') + '</ul>';
    if (own) h += '<h2>' + E('privT') + '</h2><p class="note">' + E('privD') + '</p><p><button type="button" class="ic" id="dx">⬇ ' + E('exportB') + '</button> ' + '<button type="button" class="ic" id="dd" style="color:#b3261e">' + E('delB') + '</button></p>';
    el.innerHTML = h;
    if (own) { $('#dx').onclick = function () { exportData().catch(function (e) { console.error(e); alert(t('errGeneric')); }); }; $('#dd').onclick = deleteAccountModal; }
    feed($('#pfeed'), { user: uid, showCity: true }).catch(function (e) { console.error(e); });
    MM.onProfile.forEach(function (f) { try { f(el, p, own); } catch (e) { console.error(e); } });
    var lo = $('#lo'); if (lo) lo.onclick = function () { sb.auth.signOut(); };
    var pf = $('#pfile');
    if (pf) pf.onchange = async function () {
      var fl = pf.files[0]; if (!fl) return;
      try {
        var u = await upload('avatars', await avatarBlob(fl));
        var r = await sb.from('profiles').update({ photo_url: u }).eq('id', ME.id);
        if (r.error) throw r.error;
        dropFiles('avatars', [p.photo_url]);
        PROFILE = await getProfile(ME.id); header(); profileView(el, PROFILE);
      } catch (e) { console.error(e); alert(errMsg(e)); }
    };
    var bk = $('#blk'); if (bk) bk.onclick = function () {
      var m = modal('<b>' + E('blAsk').replace('{u}', esc(p.username)) + '</b><p class="note" style="margin:0">' + E('blD') + '</p><p style="display:flex;gap:8px;margin:0;align-items:center"><button type="button" id="cy">' + E('blB') + '</button><button type="button" class="ic" id="cn">' + E('cancel') + '</button><span class="note" id="ce"></span></p>');
      m.$('#cn').onclick = m.close;
      m.$('#cy').onclick = async function () { this.disabled = true; try { await setBlock(uid, true); m.close(); profileView(el, p); } catch (e) { console.error(e); m.$('#ce').textContent = errMsg(e); this.disabled = false; } };
    };
    var su = $('#sus'); if (su) su.onclick = function () { suspendForm(p.username, function () { mount(); }); };
    var un = $('#uns'); if (un) un.onclick = function () { lift(p.username, un, function () { mount(); }); };
    var fb = $('#fb');
    if (fb) fb.onclick = async function () {
      fb.disabled = true;
      var q = isF ? await sb.from('follows').delete().eq('follower_id', ME.id).eq('followee_id', uid) : await sb.from('follows').insert({ follower_id: ME.id, followee_id: uid });
      if (q.error) { console.error(q.error); say(errMsg(q.error)); }
      profileView(el, p);
    };
  }

  /* ------------------------------------------------------------ sospensioni (moderatori e admin) */
  function suErr(e) { return /BAD_REASON/.test((e && e.message) || '') ? t('suNeed') : teamErr(e); }
  function suspendForm(name, done) {
    var m = modal('<b>' + E('suT').replace('{u}', esc(name)) + '</b><form><label class="note">' + E('suFor') + '<select name="d">' +
      [['1', 'su1'], ['7', 'su7'], ['30', 'su30'], ['', 'suForever']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === '7' ? ' selected' : '') + '>' + E(x[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="note">' + E('suWhyF') + '<textarea name="r" rows="3" required minlength="3" maxlength="300"></textarea></label>' +
      '<label class="note" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" name="h" style="width:auto;margin-top:3px"> <span>' + E('suHide') + '</span></label>' +
      '<button type="submit">' + E('suB') + '</button><span class="note" id="sum"></span></form>');
    m.$('form').onsubmit = async function (e) {
      e.preventDefault(); var f = e.target, b = f.querySelector('button[type=submit]'); b.disabled = true; m.$('#sum').textContent = '';
      var r = await sb.rpc('suspend_user', { target: name, days: f.d.value ? +f.d.value : null, reason: f.r.value.trim(), hide_content: f.h.checked });
      if (r.error) { console.error(r.error); m.$('#sum').textContent = suErr(r.error); b.disabled = false; return; }
      m.close(); done();
    };
  }
  async function lift(name, btn, done) {
    btn.disabled = true;
    var r = await sb.rpc('unsuspend_user', { target: name });
    if (r.error) { console.error(r.error); btn.disabled = false; say(suErr(r.error)); return; }
    done();
  }
  async function suspList(el) {
    var r = await sb.from('suspensions').select('*, who:profiles!suspensions_user_id_fkey(username), by:profiles!suspensions_by_id_fkey(username)').order('created_at', { ascending: false }).limit(50);
    if (r.error) return;                                    // blocks.sql non ancora eseguito
    var a = r.data || [], on = a.filter(active), off = a.filter(function (x) { return !active(x); }).slice(0, 15);
    function row(x) {
      var n = x.who && x.who.username;
      return '<li><span>' + (n ? '<a href="' + userUrl(n) + '"><b>' + esc(n) + '</b></a>' : '<i>' + E('suGone') + '</i>') + ' · ' + esc(active(x) ? untilTxt(x) : t('suEnded')) + ' — ' + esc(x.reason) +
        '<br><small class="note">' + esc(new Date(x.created_at).toLocaleDateString(L)) + ' · ' + esc((x.by && x.by.username) || '?') + '</small></span>' +
        (active(x) && n ? '<button type="button" class="ic" data-lift="' + esc(n) + '">' + E('suLift') + '</button>' : '') + '</li>';
    }
    var d = document.createElement('div'); d.id = 'slist';
    d.innerHTML = '<h2>' + E('suList') + ' (' + on.length + ')</h2>' + (on.length ? '<ul class="rl">' + on.map(row).join('') + '</ul>' : '<p class="note">' + E('suNone') + '</p>') +
      (off.length ? '<h2>' + E('suPast') + '</h2><ul class="rl">' + off.map(row).join('') + '</ul>' : '');
    var old = $('#slist', el); if (old) old.remove();
    el.appendChild(d);
    d.onclick = function (e) { var b = e.target.closest('[data-lift]'); if (b) lift(b.getAttribute('data-lift'), b, function () { suspList(el); }); };
  }

  /* ------------------------------------------------------------ moderazione */
  async function modPage(el) { await modReports(el); if (isMod()) await suspList(el); }
  async function modReports(el) {
    if (!isMod()) { el.innerHTML = '<h1>' + E('modT') + '</h1><p class="note">' + E('modNo') + '</p>'; return; }
    var r = await sb.from('reports').select('*').eq('status', 'open').order('created_at', { ascending: true });
    var reps = r.data || [], groups = {}, order = [];
    reps.forEach(function (q) { var k = q.target_type + ':' + q.target_id; if (!groups[k]) { groups[k] = { type: q.target_type, id: q.target_id, list: [] }; order.push(k); } groups[k].list.push(q); });
    if (!order.length) { el.innerHTML = '<h1>' + E('modT') + '</h1><p class="note">' + E('modEmpty') + '</p>'; return; }
    var expIds = [], comIds = [], diaIds = [], dcIds = [], who = {};
    order.forEach(function (k) { (groups[k].type === 'experience' ? expIds : groups[k].type === 'diary' ? diaIds : groups[k].type === 'diary_comment' ? dcIds : comIds).push(groups[k].id); });
    reps.forEach(function (q) { who[q.reporter_id] = 1; });
    var tg = {};
    if (expIds.length) { var a = await sb.from('experiences').select('id,story,hidden,user_id,city_id,profiles!user_id(username)').in('id', expIds); (a.data || []).forEach(function (x) { tg['experience:' + x.id] = x; }); }
    if (comIds.length) { var b = await sb.from('comments').select('id,body,hidden,user_id,experience_id,profiles!user_id(username)').in('id', comIds); (b.data || []).forEach(function (x) { tg['comment:' + x.id] = x; }); }
    if (dcIds.length) { var d2 = await sb.from('diary_comments').select('id,body,hidden,user_id,diary_id,profiles!user_id(username)').in('id', dcIds); (d2.data || []).forEach(function (x) { tg['diary_comment:' + x.id] = x; }); }
    if (diaIds.length) { var dd = await sb.from('diaries').select('id,title,summary,hidden,user_id,profiles!user_id(username)').in('id', diaIds); (dd.data || []).forEach(function (x) { tg['diary:' + x.id] = x; }); }
    var rp = {}, ridList = Object.keys(who);
    if (ridList.length) { var c = await sb.from('profiles').select('id,username').in('id', ridList); (c.data || []).forEach(function (x) { rp[x.id] = x.username; }); }
    var h = '<h1>' + E('modT') + '</h1><p class="sub">' + E('modOpen') + ': ' + order.length + '</p>';
    order.forEach(function (k) {
      var g = groups[k], x = tg[k], text = x ? (x.story || x.body || (x.title + (x.summary ? ' — ' + x.summary : ''))) : '—', author = x && x.profiles ? x.profiles.username : '?';
      var link = x ? (g.type === 'experience' ? expUrl(x.id) : g.type === 'diary' ? url('diary') + '?id=' + encodeURIComponent(x.id) : g.type === 'diary_comment' ? url('diary') + '?id=' + encodeURIComponent(x.diary_id) : expUrl(x.experience_id)) : '#';
      h += '<div class="box" data-k="' + esc(k) + '"><div class="meta"><b>' + E(g.type === 'experience' ? 'modExp' : g.type === 'diary' ? 'shKickD' : 'modCom') + '</b> · ' + (author === '?' ? '?' : '<a href="' + userUrl(author) + '">' + esc(author) + '</a>') + (x && x.hidden ? ' · <span class="lbl">' + E('hiddenL') + '</span>' : '') + ' · <a href="' + link + '">' + E('modOpenPost') + '</a></div>' +
        '<p style="white-space:pre-wrap;margin:8px 0">' + esc(String(text).slice(0, 400)) + '</p><ul class="rl">' +
        g.list.map(function (q) { return '<li><span>' + E('rp_' + q.reason) + (q.note ? ' — ' + esc(q.note) : '') + '</span><span class="tag">' + esc(rp[q.reporter_id] || '?') + '</span></li>'; }).join('') + '</ul>' +
        '<p style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0"><button type="button" data-a="' + (x && x.hidden ? 'show' : 'hide') + '">' + E(x && x.hidden ? 'modRestore' : 'modHide') + '</button><button type="button" class="ic" data-a="dismiss">' + E('modDismiss') + '</button></p></div>';
    });
    el.innerHTML = h;
    el.onclick = async function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      var box = b.closest('[data-k]'), g = groups[box.getAttribute('data-k')], act = b.getAttribute('data-a'); b.disabled = true;
      try {
        var table = g.type === 'experience' ? 'experiences' : g.type === 'diary' ? 'diaries' : g.type === 'diary_comment' ? 'diary_comments' : 'comments';
        if (act === 'hide') await setHidden(table, g.id, true);
        else if (act === 'show') await setHidden(table, g.id, false);
        else await sb.from('reports').update({ status: 'dismissed' }).eq('target_id', g.id).eq('status', 'open');
        modPage(el);
      } catch (err) { console.error(err); b.disabled = false; }
    };
  }

  /* ------------------------------------------------------------ montaggio */
  function banner() {
    var o = $('#suspb'); if (o) o.remove();
    var mn = $('#main'); if (!SUSP || !mn) return;
    mn.insertAdjacentHTML('beforebegin', '<div id="suspb" role="status">⛔ ' + E('suMine') + ' · ' + esc(untilTxt(SUSP)) + ' <a href="' + url('account') + '">' + E('suMore') + '</a></div>');
  }
  function mount() {
    banner();
    [['#page-account', accountPage], ['#page-user', userPage], ['#page-exp', expPage], ['#page-mod', modPage], ['#page-feed', feedPage], ['#page-team', teamPage], ['#page-notif', notifPage],
     ['#exp-share', shareBlock], ['#exp-city', cityFeed], ['#exp-latest', latestFeed], ['#exp-community', communityFeed]].concat(MM.mounts).forEach(function (m) {
      var el = $(m[0]); if (!el) return;
      if (!sb) { el.innerHTML = '<p class="note">' + E('noBackend') + '</p>'; return; }
      m[1](el).catch(function (e) { console.error(e); el.innerHTML = '<p class="note">' + E('errGeneric') + '</p>'; });
    });
  }
  Object.assign(MM, {
    lang: L, t: t, E: E, esc: esc, url: url, avatar: avatar, city: city, modal: modal, upload: upload, shrink: shrink, dropFiles: dropFiles, setHidden: setHidden, askDelete: askDelete, say: say, isBlk: isBlk, blkIds: blkIds, blockedNote: blockedNote, errMsg: errMsg, trb: trb, rb: rb,
    openReport: openReport, stars: stars, fmt: fmt, flag: flag, isMod: isMod, uuid: uuid, utm: utm, tagOf: tagOf, excerpt: excerpt, prow: prow,
    backLink: backLink, cities: CITIES, mount: function () { mount(); },
    sb: function () { return sb; }, ME: function () { return ME; }, PROFILE: function () { return PROFILE; }
  });
  function init() {
    bindShare();
    var ok = window.supabase && CFG.url && CFG.key && !/YOUR[_-]/i.test(CFG.url + CFG.key);
    if (ok) {
      sb = window.supabase.createClient(CFG.url, CFG.key);
      sb.auth.onAuthStateChange(function (ev, s) {
        var id = s && s.user ? s.user.id : null;
        if (id !== (ME ? ME.id : null) && PROFILE !== undefined) setTimeout(start, 0);   // dentro il callback non si chiamano altri metodi di Supabase
      });
    }
    start();
  }
  if (document.readyState === 'complete') init(); else document.addEventListener('DOMContentLoaded', init);   // dopo gli altri script (diari)
})();
