/* Guide da portare con sé: copia nel browser (Cache Storage, letta da sw.js quando manca la rete) e stampa/PDF. */
(function(){
  'use strict';
  var O=window.OFF;if(!O)return;
  var t=O.t,C=window.SITE_CFG||{},can='caches' in window&&'serviceWorker' in navigator;
  function $(i){return document.getElementById(i)}
  function reg(){try{return JSON.parse(localStorage.getItem('offline')||'{}')||{}}catch(e){return{}}}
  function setReg(r){try{localStorage.setItem('offline',JSON.stringify(r))}catch(e){}}
  function get(u){return fetch(u,{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(u+' '+r.status);return r})}
  // file del sito nominati in una pagina: script, stili, icone e foto (anche quelle della mappa e dei viaggi)
  function files(html){
    var d=new DOMParser().parseFromString(html,'text/html'),s=[];
    d.querySelectorAll('script[src],img[src],link[rel=stylesheet],link[rel=manifest]').forEach(function(x){s.push(x.getAttribute('src')||x.getAttribute('href'))});
    return s;
  }
  // la versione nuova va in una copia a parte e sostituisce la vecchia solo quando è completa
  function save(key,u,step){
    var base=location.origin,seen={},n=0,name='off-'+key+'-'+C.v,pages=[u].concat(O.also);
    return caches.delete(name).then(function(){return caches.open(name)}).then(function(k){
      var put=function(a){return get(a).then(function(r){var c=r.clone();return k.put(a,r).then(function(){return c})})};
      return Promise.all(pages.map(function(p){return put(p).then(function(r){return r.text()})})).then(function(hs){
        var q=[];hs.concat(O.files.map(function(f){return'<img src="'+f.replace(/&/g,'&amp;')+'">'})).forEach(function(h){files(h).forEach(function(f){var a=new URL(f,base+u);if(a.origin===base&&!seen[a.href]){seen[a.href]=1;q.push(a.href)}})});
        var i=0,next=function(){if(i>=q.length)return;return put(q[i++]).then(function(){n++;if(step)step(Math.round(n/q.length*100));return next()})};
        return Promise.all([next(),next(),next(),next()]);
      });
    }).then(function(){return caches.keys()}).then(function(ks){
      return Promise.all(ks.filter(function(x){return x.indexOf('off-'+key+'-')===0&&x!==name}).map(function(x){return caches.delete(x)}));
    }).catch(function(e){return caches.delete(name).then(function(){throw e})});
  }
  function drop(key){var r=reg();delete r[key];setReg(r);return caches.keys().then(function(ks){return Promise.all(ks.filter(function(x){return x.indexOf('off-'+key+'-')===0}).map(function(x){return caches.delete(x)}))})}

  // le guide salvate si aggiornano da sole quando il sito cambia
  if(can&&navigator.onLine)addEventListener('load',function(){setTimeout(function(){
    var r=reg(),ks=Object.keys(r).filter(function(k){return r[k].v!==C.v&&k.slice(-2)===C.lang});
    ks.reduce(function(p,k){return p.then(function(){return save(k,r[k].u).then(function(){var z=reg();if(z[k]){z[k].v=C.v;setReg(z)}})}).catch(function(){})},Promise.resolve());
  },3000)});

  /* elenco nella pagina dei salvati */
  var ol=$('off-list');
  if(ol){
    var draw=function(){var r=reg(),ks=Object.keys(r);ol.innerHTML='';$('off-h').hidden=!ks.length;
      ks.forEach(function(k){var b=document.createElement('div'),a=document.createElement('a'),x=document.createElement('button');b.className='tile';a.href=r[k].u;a.textContent=r[k].n;a.style.cssText='color:inherit;font-weight:600;flex:1';
        x.type='button';x.className='ic';x.textContent='✕';x.setAttribute('aria-label',t.rm+': '+r[k].n);x.onclick=function(){drop(k).then(draw)};b.appendChild(a);b.appendChild(x);ol.appendChild(b)})};
    draw();
    // sw.js mostra questa pagina al posto di quelle non salvate, quando manca la rete
    if(location.pathname.indexOf('/saved/')<0){document.querySelector('main h1').textContent=t.miss;[].forEach.call(document.querySelectorAll('#saved-empty'),function(x){x.hidden=true})}
  }

  /* finestra nella guida */
  var b=$('take'),d=$('taked');if(!b||!d||!d.showModal)return;
  var key=O.c+'-'+C.lang,s=$('tk-save'),m=$('tk-msg'),rm=$('tk-rm'),pr=$('tk-pdf');b.hidden=false;
  var paint=function(){var on=!!reg()[key];s.hidden=on||!can;rm.hidden=!on;s.disabled=false;m.textContent=!can?t.no:on?t.ok+' '+t.ios:''};
  b.onclick=function(){paint();d.showModal()};
  d.onclick=function(e){if(e.target===d||e.target.closest('.tkx'))d.close()};
  s.onclick=function(){
    s.disabled=true;m.textContent=t.ing.replace('{p}',0);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
    save(key,location.pathname,function(p){m.textContent=t.ing.replace('{p}',p)}).then(function(){var r=reg();r[key]={v:C.v,u:location.pathname,n:O.n};setReg(r);paint()}).catch(function(e){console.error(e);s.disabled=false;m.textContent=t.err});
  };
  rm.onclick=function(){drop(key).then(paint)};
  // prima di stampare le foto devono essere tutte caricate
  pr.onclick=function(){
    pr.disabled=true;m.textContent=t.wait;var im=[].slice.call(document.querySelectorAll('.gp figure img'));im.forEach(function(i){i.loading='eager'});
    var mp=$('tk-map'),G=window.GMAP,T=window.TRIP;if(window.MMMap)window.MMMap.clear();
    var map=mp.checked&&G&&T&&window.MMMap?function(){
      m.textContent=T.t.pwait;var c=function(p){return p.best?'#C2410C':'#0E7C86'},ps=G.p.map(function(p,i){return{id:p.id,n:p.n,ll:p.ll,out:p.out,num:i+1,col:c(p)}});
      return window.MMMap.print([{after:$('gmap'),ps:ps,rows:G.p.map(function(p,i){return p.out?null:[c(p),i+1,p.n]}).filter(Boolean)}],{t:T.t});
    }:function(){};
    Promise.race([Promise.all(im.map(function(i){return i.decode().catch(function(){})})),new Promise(function(r){setTimeout(r,15000)})]).then(map).then(function(){pr.disabled=false;d.close();window.print()});
  };
  var open=[];
  addEventListener('beforeprint',function(){document.querySelectorAll('.wx').forEach(function(x){if(!x.open){x.open=true;open.push(x)}})});
  addEventListener('afterprint',function(){open.forEach(function(x){x.open=false});open=[]});
})();
