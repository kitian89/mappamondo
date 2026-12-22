/* Mappamondo - "Crea video": monta nel browser dell'utente un video verticale 9:16 con le foto e i testi
   che ha già caricato (esperienza o diario). Nessun server: Canvas + MediaRecorder.
   Uso: MMVideo.open({ title, sub, slides:[{k:'photo',u,c,s}|{k:'text',h,b}|{k:'list',h,items}], url, name }, { t, esc }) */
(function () {
  'use strict';
  var W = 720, H = 1280, FPS = 30, FADE = 0.45;
  var HEAD = '"Bricolage Grotesque","Figtree",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  var DUR = { title: 2.8, photo: 3.2, text: 4.2, list: 3.8, end: 2.8 };

  function pickMime() {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    var c = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) { /* ok */ } }
    return null;
  }

  function loadImg(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); };
      // la copia in cache puo' essere stata scaricata senza permesso CORS: si riprova una volta con un indirizzo diverso
      im.onerror = function () { if (im._r || /^(data|blob):/.test(src)) return res(null); im._r = 1; im.src = src + (src.indexOf('?') > -1 ? '&' : '?') + 'cors=1'; };
      im.src = src;
    });
  }

  // sfondo sfocato: si riduce l'immagine e la si ingrandisce (funziona ovunque, senza ctx.filter)
  function blurred(im) {
    var s = document.createElement('canvas'); s.width = 18; s.height = 32;
    var c = s.getContext('2d'), k = Math.max(18 / im.width, 32 / im.height), w = im.width * k, h = im.height * k;
    c.drawImage(im, (18 - w) / 2, (32 - h) / 2, w, h);
    return s;
  }

  function wrap(c, text, maxW, maxLines) {
    var words = String(text || '').replace(/\s+/g, ' ').trim().split(' '), lines = [], cur = '', cut = false;
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && cur) {
        lines.push(cur); cur = words[i];
        if (lines.length === maxLines) { cut = true; cur = ''; break; }
      } else cur = test;
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (cut && lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/[\s.,;:!?]+$/, '') + '\u2026';
    return lines;
  }

  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x); }

  function background(c, tt) {
    var g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1e33'); g.addColorStop(1, '#0e5f68');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.07; c.fillStyle = '#fff';
    c.beginPath(); c.arc(W - 60 + Math.sin(tt / 4) * 20, 120, 190, 0, 7); c.fill();
    c.beginPath(); c.arc(40, H - 220 + Math.cos(tt / 5) * 20, 150, 0, 7); c.fill();
    c.globalAlpha = 1;
  }

  function mark(c, x, y) {
    c.strokeStyle = '#7fd8dd'; c.lineWidth = 3; c.beginPath(); c.arc(x + 18, y + 18, 17, 0, 7); c.stroke();
    c.fillStyle = '#7fd8dd'; c.beginPath(); c.moveTo(x + 18, y + 5); c.lineTo(x + 24, y + 18); c.lineTo(x + 18, y + 31); c.lineTo(x + 12, y + 18); c.closePath(); c.fill();
    c.font = '700 26px ' + HEAD; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('Mappamondo', x + 48, y + 19);
  }

  function para(c, lines, x, y, lh) { lines.forEach(function (l, i) { c.fillText(l, x, y + i * lh); }); }

  var F = 1;                             // dissolvenza della scena corrente
  var draw = {
    title: function (c, s, p, o) {
      mark(c, 56, 70);
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      var a = ease(p * 3);
      c.globalAlpha = a * F; c.fillStyle = '#7fd8dd'; c.font = '600 28px ' + HEAD;
      if (o.kicker) c.fillText(String(o.kicker).toUpperCase(), 56, 520 + (1 - a) * 24);
      c.fillStyle = '#fff'; c.font = '800 76px ' + HEAD;
      var tl = wrap(c, o.title, W - 112, 4); para(c, tl, 56, 610 + (1 - a) * 24, 88);
      c.fillStyle = 'rgba(255,255,255,.82)'; c.font = '500 32px ' + HEAD;
      para(c, wrap(c, o.sub, W - 112, 3), 56, 610 + tl.length * 88 + 20, 44);
      c.globalAlpha = F;
    },
    photo: function (c, s, p, o) {
      var im = s._im;
      if (!im) return;
      var bx = 36, by = 120, bw = W - 72, bh = 860;
      if (s._bg) { c.drawImage(s._bg, 0, 0, W, H); c.fillStyle = 'rgba(8,20,32,.55)'; c.fillRect(0, 0, W, H); }
      mark(c, 56, 40);
      var z = 1 + 0.07 * p, k = Math.max(bw / im.width, bh / im.height) * z, w = im.width * k, h = im.height * k;
      c.save(); rrect(c, bx, by, bw, bh, 28); c.clip();
      c.drawImage(im, bx + (bw - w) / 2 - (p - 0.5) * 24, by + (bh - h) / 2, w, h);
      c.restore();
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      var a = ease((p - 0.1) * 4), y = by + bh + 56;
      c.globalAlpha = a * F;
      if (s.s) { c.fillStyle = '#7fd8dd'; c.font = '600 26px ' + HEAD; c.fillText(String(s.s).toUpperCase(), 56, y); y += 12; }
      if (s.c) { c.fillStyle = '#fff'; c.font = '600 38px ' + HEAD; para(c, wrap(c, s.c, W - 112, 2), 56, y + 44, 48); }
      c.globalAlpha = F;
    },
    text: function (c, s, p) {
      mark(c, 56, 70);
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      var a = ease(p * 3);
      c.globalAlpha = a * F;
      c.fillStyle = '#7fd8dd'; c.font = '700 120px ' + HEAD; c.fillText('\u201C', 50, 330);
      c.fillStyle = '#fff'; c.font = '600 46px ' + HEAD;
      var ls = wrap(c, s.b, W - 112, 14); para(c, ls, 56, 420 + (1 - a) * 20, 62);
      if (s.h) { c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '500 30px ' + HEAD; c.fillText(s.h, 56, 420 + ls.length * 62 + 30); }
      c.globalAlpha = F;
    },
    list: function (c, s, p) {
      mark(c, 56, 70);
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillStyle = '#7fd8dd'; c.font = '700 44px ' + HEAD; c.fillText(s.h, 56, 330);
      c.font = '600 40px ' + HEAD;
      var y = 410;
      (s.items || []).slice(0, 8).forEach(function (it, i) {
        var a = ease(p * 5 - i * 0.35);
        c.globalAlpha = a * F; c.fillStyle = '#7fd8dd'; c.fillText('\u2022', 56, y + (1 - a) * 18);
        c.fillStyle = '#fff'; c.fillText(wrap(c, it, W - 150, 1)[0] || '', 100, y + (1 - a) * 18);
        y += 74;
      });
      c.globalAlpha = F;
    },
    end: function (c, s, p, o) {
      var a = ease(p * 3);
      c.globalAlpha = a * F; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.strokeStyle = '#7fd8dd'; c.lineWidth = 5; c.beginPath(); c.arc(W / 2, 470, 52, 0, 7); c.stroke();
      c.fillStyle = '#7fd8dd'; c.beginPath(); c.moveTo(W / 2, 436); c.lineTo(W / 2 + 17, 470); c.lineTo(W / 2, 504); c.lineTo(W / 2 - 17, 470); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.font = '800 64px ' + HEAD; c.fillText('Mappamondo', W / 2, 640);
      c.fillStyle = 'rgba(255,255,255,.85)'; var es = 32; do { c.font = '500 ' + es + 'px ' + HEAD; es -= 1; } while (es > 14 && c.measureText(o.endText || '').width > W - 112);
      c.fillText(o.endText || '', W / 2, 706);
      c.fillStyle = '#7fd8dd'; var fs = 34; do { c.font = '600 ' + fs + 'px ' + HEAD; fs -= 2; } while (fs > 14 && c.measureText(o.shortUrl || '').width > W - 80);
      c.fillText(o.shortUrl || '', W / 2, 772);
      c.textAlign = 'left'; c.globalAlpha = F;
    }
  };

  function shortUrl(u) {
    // solo l'indirizzo del sito: quello della singola pagina ha un codice di 36 caratteri che nessuno puo' copiare da un video
    try { var x = new URL(u, location.href); return x.host + x.pathname.replace(/\/(it|en|es|fr)(\/.*)?$/, '').replace(/\/$/, ''); } catch (e) { return ''; }
  }

  async function prepare(o) {
    var slides = [{ k: 'title' }].concat(o.slides || [], [{ k: 'end' }]);
    await Promise.all(slides.map(async function (s) {
      if (s.k === 'photo') { s._im = await loadImg(s.u); if (s._im) s._bg = blurred(s._im); }
    }));
    slides = slides.filter(function (s) { return s.k !== 'photo' || s._im; });
    var t0 = 0;
    slides.forEach(function (s) { s._a = t0; s._d = DUR[s.k] || 3; t0 += s._d; });
    return { slides: slides, total: t0 };
  }

  function frame(c, plan, o, t) {
    var s = null;
    for (var i = 0; i < plan.slides.length; i++) { if (t < plan.slides[i]._a + plan.slides[i]._d) { s = plan.slides[i]; break; } }
    if (!s) s = plan.slides[plan.slides.length - 1];
    var lt = t - s._a, p = Math.max(0, Math.min(1, lt / s._d));
    c.globalAlpha = 1; c.fillStyle = '#0b1e33'; c.fillRect(0, 0, W, H);
    background(c, t);
    var f = Math.min(ease(lt / FADE), ease((s._d - lt) / FADE));
    F = Math.max(0, f); c.save(); c.globalAlpha = F; draw[s.k](c, s, p, o); c.restore();
    // barra di avanzamento sottile
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, H - 8, W, 8);
    c.fillStyle = '#7fd8dd'; c.fillRect(0, H - 8, W * Math.min(1, t / plan.total), 8);
  }

  function open(o, Hh) {
    var t = Hh.t, esc = Hh.esc, token = 0, url = null, file = null, mime = pickMime();
    var d = document.createElement('div'); d.className = 'md';
    d.innerHTML = '<div class="mc" role="dialog" aria-modal="true"><button type="button" class="ic x" aria-label="Close">\u2715</button><b>' + esc(t('vidT')) + '</b>' +
      '<p class="note vd-st"></p><div class="vd-box" style="text-align:center"></div>' +
      '<p class="dact vd-ac" hidden style="margin:10px 0 0"><button type="button" class="vd-dl">' + esc(t('vidDl')) + '</button>' +
      '<button type="button" class="ic vd-sh" hidden>' + esc(t('vidShare')) + '</button><button type="button" class="ic vd-again">' + esc(t('vidAgain')) + '</button></p>' +
      '<p class="note vd-hint" hidden>' + esc(t('vidHint')) + '</p></div>';
    document.body.appendChild(d);
    var q = function (s) { return d.querySelector(s); }, st = q('.vd-st'), box = q('.vd-box');
    function key(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    function close() { document.removeEventListener('keydown', key); token++; if (url) URL.revokeObjectURL(url); d.remove(); }
    q('.x').onclick = close; d.onclick = function (e) { if (e.target === d) close(); };
    if (!mime) { st.textContent = t('vidNoSup'); return; }

    async function run() {
      var my = ++token;
      q('.vd-ac').hidden = true; q('.vd-hint').hidden = true; box.innerHTML = '';
      if (url) { URL.revokeObjectURL(url); url = null; }
      st.textContent = t('vidMaking').replace('{p}', '0');
      var plan = await prepare(o);
      if (my !== token) return;
      if (!plan.slides.some(function (s) { return s.k === 'photo'; })) { st.textContent = t('vidNoPh'); return; }
      o.shortUrl = shortUrl(o.url); o.endText = o.endText || t('vidEnd');
      try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* ok */ }
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.style.cssText = 'max-width:100%;max-height:60vh;border-radius:12px'; box.appendChild(cv);
      var c = cv.getContext('2d'), chunks = [], rec;
      try { rec = new MediaRecorder(cv.captureStream(FPS), { mimeType: mime, videoBitsPerSecond: 4000000 }); }
      catch (e) { try { rec = new MediaRecorder(cv.captureStream(FPS)); } catch (e2) { st.textContent = t('vidNoSup'); return; } }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      var done = new Promise(function (res) { rec.onstop = res; });
      // se la pagina va in secondo piano il browser rallenta tutto: si mette in pausa e si riprende da li'
      var tt = 0, last = performance.now(); frame(c, plan, o, 0); rec.start(250);
      await new Promise(function (res) {
        (function tick() {
          if (my !== token) { res(); return; }
          var now = performance.now();
          if (document.hidden) { if (rec.state === 'recording') rec.pause(); last = now; setTimeout(tick, 300); return; }
          if (rec.state === 'paused') { rec.resume(); last = now; }
          tt += (now - last) / 1000; last = now;
          if (tt >= plan.total) { frame(c, plan, o, plan.total - 0.001); res(); return; }
          frame(c, plan, o, tt);
          st.textContent = t('vidMaking').replace('{p}', Math.round(100 * tt / plan.total));
          setTimeout(tick, 1000 / FPS);
        })();
      });
      await new Promise(function (r) { setTimeout(r, 200); });
      try { rec.stop(); } catch (e) { /* ok */ }
      await done;
      if (my !== token) return;
      var type = (rec.mimeType || mime).split(';')[0], ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
      var blob = new Blob(chunks, { type: type });
      if (!blob.size) { st.textContent = t('vidErr'); return; }
      url = URL.createObjectURL(blob);
      box.innerHTML = '<video controls playsinline loop autoplay muted style="max-width:100%;max-height:60vh;border-radius:12px"></video>';
      var v = box.firstChild; v.src = url;
      st.textContent = '';
      var name = (o.name || 'mappamondo') + '.' + ext;
      try { file = new File([blob], name, { type: type }); } catch (e) { file = null; }
      q('.vd-ac').hidden = false; q('.vd-hint').hidden = false;
      q('.vd-sh').hidden = !(file && navigator.canShare && navigator.canShare({ files: [file] }));
      q('.vd-dl').onclick = function () { var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
      q('.vd-sh').onclick = function () { navigator.share({ files: [file], title: o.title, text: o.caption || '' }).catch(function () { /* annullato */ }); };
    }
    q('.vd-again').onclick = function () { run().catch(fail); };
    function fail(e) { console.error(e); st.textContent = t('vidErr'); }
    run().catch(fail);
  }

  window.MMVideo = { open: open, _plan: prepare };
})();
