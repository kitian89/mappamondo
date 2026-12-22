/* Mappamondo - condivisione sui social.
   Uso: MMShare.open({kicker,title,quote,sub,image,url,caption}, {t:function(k){...}, esc:function(s){...}})
   - Facebook e WhatsApp: link di condivisione (l'anteprima la decide la pagina condivisa).
   - Instagram non permette di condividere un link dal browser: si crea un'immagine (post 4:5 o storia 9:16)
     con titolo, foto, nome del sito e indirizzo, che si pubblica dal telefono (foglio di condivisione) o si scarica. */
(function () {
  'use strict';

  function enc(s) { return encodeURIComponent(s); }

  function wrap(ctx, text, maxW, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], cur = '', cut = false;
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur); cur = words[i];
        if (lines.length === maxLines) { cut = true; cur = ''; break; }
      } else cur = test;
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (cut && lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/[\s.,;:!?]+$/, '') + '…';
    return lines;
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

  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function shortUrl(u) {
    try { var x = new URL(u); var s = x.host + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, '') : ''); return s.length > 38 ? s.slice(0, 37) + '…' : s; }
    catch (e) { return u; }
  }

  /* Disegna la scheda. Restituisce una Promise<Blob PNG>. */
  async function card(o, fmt, withPhoto, T) {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* ok */ }
    var W = 1080, H = fmt === 'story' ? 1920 : 1350, pad = 72;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var c = cv.getContext('2d');
    var HEAD = '"Bricolage Grotesque","Figtree",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    var g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1e33'); g.addColorStop(1, '#0e5f68');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.07; c.fillStyle = '#fff';
    c.beginPath(); c.arc(W - 90, 170, 280, 0, 7); c.fill(); c.beginPath(); c.arc(60, H - 260, 210, 0, 7); c.fill();
    c.globalAlpha = 1;

    // marchio
    var y = pad + (fmt === 'story' ? 40 : 0);
    c.strokeStyle = '#7fd8dd'; c.lineWidth = 4; c.beginPath(); c.arc(pad + 28, y + 28, 26, 0, 7); c.stroke();
    c.fillStyle = '#7fd8dd'; c.beginPath(); c.moveTo(pad + 28, y + 8); c.lineTo(pad + 37, y + 28); c.lineTo(pad + 28, y + 48); c.lineTo(pad + 19, y + 28); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.font = '700 44px ' + HEAD; c.textBaseline = 'middle'; c.fillText('Mappamondo', pad + 74, y + 30);
    c.textBaseline = 'alphabetic';
    y += 96;

    // misura i testi per dare alla foto lo spazio che resta
    var fh = 128, footTop = H - pad - fh;
    c.font = '700 68px ' + HEAD; var tl = wrap(c, o.title, W - pad * 2, fmt === 'story' ? 4 : 3);
    c.font = 'italic 400 38px ' + HEAD; var ql = o.quote ? wrap(c, '“' + o.quote + '”', W - pad * 2, fmt === 'story' ? 4 : 2) : [];
    var textH = 30 + tl.length * 78 + 14 + (ql.length ? ql.length * 50 + 12 : 0) + (o.sub ? 52 : 0);

    // foto
    var ph = Math.max(300, Math.min(fmt === 'story' ? 900 : 640, footTop - y - 78 - textH - 28)), pw = W - pad * 2;
    var img = withPhoto ? await loadImg(o.image) : null;
    c.save(); rrect(c, pad, y, pw, ph, 34); c.clip();
    if (img) {
      var s = Math.max(pw / img.width, ph / img.height), dw = img.width * s, dh = img.height * s;
      c.drawImage(img, pad + (pw - dw) / 2, y + (ph - dh) / 2, dw, dh);
    } else {
      var g2 = c.createLinearGradient(pad, y, pad + pw, y + ph); g2.addColorStop(0, '#11335d'); g2.addColorStop(1, '#0E7C86');
      c.fillStyle = g2; c.fillRect(pad, y, pw, ph);
      c.globalAlpha = 0.9; c.strokeStyle = '#fff'; c.lineWidth = 8; c.beginPath(); c.arc(pad + pw / 2, y + ph / 2, 120, 0, 7); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(pad + pw / 2, y + ph / 2 - 90); c.lineTo(pad + pw / 2 + 32, y + ph / 2); c.lineTo(pad + pw / 2, y + ph / 2 + 90); c.lineTo(pad + pw / 2 - 32, y + ph / 2); c.closePath(); c.fill();
      c.globalAlpha = 1;
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 6; rrect(c, pad, y, pw, ph, 34); c.stroke();
    y += ph + 78;

    // testi
    c.fillStyle = '#F5B24A'; c.font = '700 34px ' + HEAD; c.fillText(String(o.kicker || '').toUpperCase(), pad, y);
    y += 30;
    c.fillStyle = '#fff'; c.font = '700 68px ' + HEAD;
    tl.forEach(function (l, i) { c.fillText(l, pad, y + 78 * (i + 1) - 14); });
    y += tl.length * 78 + 14;
    if (o.quote) {
      c.fillStyle = '#e4eef4'; c.font = 'italic 400 38px ' + HEAD;
      ql.forEach(function (l, i) { c.fillText(l, pad, y + 50 * (i + 1) - 10); });
      y += ql.length * 50 + 12;
    }
    if (o.sub) { c.fillStyle = '#9fc3d3'; c.font = '400 34px ' + HEAD; c.fillText(wrap(c, o.sub, W - pad * 2, 1)[0] || '', pad, y + 40); }

    // piede con l'indirizzo del sito
    var fy = footTop;
    c.fillStyle = 'rgba(255,255,255,.12)'; rrect(c, pad, fy, W - pad * 2, fh, 28); c.fill();
    c.fillStyle = '#9fc3d3'; c.font = '400 28px ' + HEAD; c.fillText(T('shRead'), pad + 36, fy + 48);
    c.fillStyle = '#fff'; c.font = '700 38px ' + HEAD; c.fillText(shortUrl(o.url), pad + 36, fy + 94);

    return new Promise(function (res, rej) {
      try { cv.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/png'); }
      catch (e) { rej(e); }
    });
  }

  async function makeCard(o, fmt, T) {
    try { return await card(o, fmt, true, T); }
    catch (e) { return card(o, fmt, false, T); }     // foto non utilizzabile (tainted canvas): scheda senza foto
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).catch(function () { return legacyCopy(txt); });
    }
    return Promise.resolve(legacyCopy(txt));
  }
  function legacyCopy(txt) {
    var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ok */ }
    ta.remove(); return ok;
  }

  function open(o, H) {
    var t = H.t, esc = H.esc, fmt = 'post', blob = null, token = 0;
    var d = document.createElement('div'); d.className = 'md';
    d.innerHTML = '<div class="mc" role="dialog" aria-modal="true"><button type="button" class="ic x" aria-label="Close">✕</button><b>' + esc(t('shT')) + '</b>' +
      '<div class="shg">' +
      '<a class="ic sh-fb" style="background:#1877F2;color:#fff;border-color:#1877F2" target="_blank" rel="noopener noreferrer" href="https://www.facebook.com/sharer/sharer.php?u=' + enc(o.url) + '">f&nbsp; ' + esc(t('shFb')) + '</a>' +
      '<button type="button" class="ic sh-ig" style="background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);color:#fff;border-color:transparent">◎&nbsp; ' + esc(t('shIg')) + '</button>' +
      '<a class="ic sh-wa" style="background:#25D366;color:#073b1a;border-color:#25D366" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' + enc(o.caption) + '">✆&nbsp; ' + esc(t('shWa')) + '</a>' +
      '<button type="button" class="ic sh-cp">🔗&nbsp; ' + esc(t('shCopy')) + '</button>' +
      (navigator.share ? '<button type="button" class="ic sh-nt">↗&nbsp; ' + esc(t('shNative')) + '</button>' : '') + '</div>' +
      '<div class="shi" hidden><p class="tabs"><button type="button" class="ic on" data-f="post">' + esc(t('shFmtP')) + '</button><button type="button" class="ic" data-f="story">' + esc(t('shFmtS')) + '</button></p>' +
      '<p class="note sh-mk">' + esc(t('shMaking')) + '</p><img class="shimg" alt="" hidden>' +
      '<div class="shg"><button type="button" class="sh-dl">' + esc(t('shDl')) + '</button><button type="button" class="ic sh-si" hidden>' + esc(t('shShareImg')) + '</button></div>' +
      '<p class="note">' + esc(t('shHint')) + '</p></div>' +
      '<label class="note">' + esc(t('shCap')) + '<textarea class="shcap" rows="4"></textarea></label>' +
      '<p class="dact" style="margin:8px 0 0"><button type="button" class="ic sh-cc">' + esc(t('shCopyCap')) + '</button><span class="note sh-m"></span></p></div>';
    document.body.appendChild(d);
    var q = function (s) { return d.querySelector(s); }, cap = q('.shcap'), msg = q('.sh-m');
    cap.value = o.caption;
    function close() { document.removeEventListener('keydown', key); d.remove(); }
    function key(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    q('.x').onclick = close; d.onclick = function (e) { if (e.target === d) close(); };
    function say(k) { msg.textContent = t(k); setTimeout(function () { if (msg.textContent === t(k)) msg.textContent = ''; }, 2500); }
    q('.sh-cp').onclick = function () { copyText(o.url).then(function () { say('shCopied'); }); };
    q('.sh-cc').onclick = function () { copyText(cap.value).then(function () { say('shCopied'); }); };
    var nt = q('.sh-nt');
    if (nt) nt.onclick = function () { navigator.share({ title: o.title, text: cap.value, url: o.url }).catch(function () { /* annullato */ }); };
    // aggiorna il testo di WhatsApp con quello modificato
    cap.oninput = function () { q('.sh-wa').href = 'https://wa.me/?text=' + enc(cap.value); };

    function gen() {
      var my = ++token, img = q('.shimg'), mk = q('.sh-mk'); img.hidden = true; mk.hidden = false;
      makeCard(o, fmt, t).then(function (b) {
        if (my !== token) return;
        blob = b; if (img.src && img.src.indexOf('blob:') === 0) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(b); img.hidden = false; mk.hidden = true;
        var f = null; try { f = new File([b], 'mappamondo.png', { type: 'image/png' }); } catch (e) { /* ok */ }
        q('.sh-si').hidden = !(f && navigator.canShare && navigator.canShare({ files: [f] }));
      }).catch(function () { mk.textContent = t('shErr'); });
    }
    q('.sh-ig').onclick = function () { q('.shi').hidden = false; if (!blob) gen(); q('.shi').scrollIntoView({ block: 'nearest' }); };
    q('.shi .tabs').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      fmt = b.getAttribute('data-f'); Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); blob = null; gen();
    };
    q('.sh-dl').onclick = function () {
      if (!blob) return;
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mappamondo-' + fmt + '.png';
      document.body.appendChild(a); a.click(); a.remove();
    };
    q('.sh-si').onclick = function () {
      if (!blob) return;
      var f = new File([blob], 'mappamondo-' + fmt + '.png', { type: 'image/png' });
      navigator.share({ files: [f], text: cap.value }).catch(function () { /* annullato */ });
    };
    return { close: close, el: d };
  }

  window.MMShare = { open: open, makeCard: makeCard };
})();
