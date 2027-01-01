/* Mappa dei posti: Leaflet (copia locale, licenza BSD-2) e sfondo di OpenStreetMap, caricati solo quando si preme "Mostra la mappa". */
(function(){
  'use strict';
  var C=window.SITE_CFG||{},wait=null;
  function load(){
    return wait||(wait=new Promise(function(ok,no){
      var s=document.createElement('script'),c=document.createElement('link');
      c.rel='stylesheet';c.href=C.base+'/assets/leaflet.css?v='+C.v;document.head.appendChild(c);
      s.src=C.base+'/assets/leaflet.js?v='+C.v;s.onload=function(){ok(window.L)};s.onerror=function(){wait=null;s.remove();no()};document.head.appendChild(s);
    }));
  }
  function el(tag,cls,txt){var x=document.createElement(tag);if(cls)x.className=cls;if(txt)x.textContent=txt;return x}
  // ps: [{n, ll:[lon,lat], out, best, img, href, go, num, col}]; line: unisce i posti dello stesso gruppo (g)
  function draw(box,ps,o){
    return load().then(function(L){
      var m=L.map(box,Object.assign({scrollWheelZoom:false,zoomSnap:.5,maxZoom:19},o.print&&{zoomControl:false,attributionControl:false,keyboard:false,dragging:false,fadeAnimation:false,zoomAnimation:false})),lay=L.layerGroup().addTo(m);
      var tl=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(m);
      if(!o.print)m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      // la rotella ingrandisce solo dopo un clic sulla mappa, così non blocca lo scorrimento della pagina
      m.on('click',function(){m.scrollWheelZoom.enable()});box.addEventListener('mouseleave',function(){m.scrollWheelZoom.disable()});
      var api={map:m,tiles:tl,marks:{},set:function(ps,line,keep){
        lay.clearLayers();api.marks={};var gr={};
        ps.forEach(function(p){
          var at=[p.ll[1],p.ll[0]],i=el('span','pin'+(p.best?' best':''),p.num||'');if(p.col)i.style.background=p.col;
          var k=L.marker(at,{title:p.n,alt:p.n,keyboard:!o.print,riseOnHover:true,zIndexOffset:p.best?500:0,icon:L.divIcon({className:'pinw',html:i,iconSize:[34,34],iconAnchor:[17,17],popupAnchor:[0,-14]})}).addTo(lay);
          var d=el('div','mpop');if(p.img){var im=el('img');im.src=p.img;im.alt='';im.width=im.height=64;d.appendChild(im)}
          var s=el('span');s.appendChild(el('b','',p.n));if(p.sub)s.appendChild(el('small','',p.sub));
          if(p.href){var a=el('a','',o.card);a.href=p.href;if(o.go)a.onclick=function(e){e.preventDefault();m.closePopup();o.go(p)};s.appendChild(a)}
          d.appendChild(s);k.bindPopup(d,{maxWidth:260,minWidth:190});api.marks[p.id]=k;
          if(line)(gr[p.g]=gr[p.g]||{c:p.col,l:[]}).l.push(at);
        });
        Object.keys(gr).forEach(function(g){if(gr[g].l.length>1)L.polyline(gr[g].l,{color:gr[g].c,weight:3,opacity:.75,dashArray:'6 6',interactive:false}).addTo(lay)});
        if(keep)return;var near=ps.filter(function(p){return !p.out});if(!near.length)near=ps;
        if(near.length)m.fitBounds(near.map(function(p){return[p.ll[1],p.ll[0]]}),{padding:[34,34],maxZoom:15,animate:false});
      }};
      api.set(ps,o.line);return api;
    });
  }
  /* mappe per la stampa e il PDF (ms: [{after, ps, rows}]), una dopo ogni elemento "after": dimensioni fisse, fuori dallo schermo finché non si stampa. ps: come sopra; rows: [[colore, numero, testo]] per la legenda.
     Lo sfondo si scarica adesso, su richiesta di chi stampa. Se non arriva (niente rete) si stampa senza mappa. */
  function clear(){document.querySelectorAll('.pmap').forEach(function(x){x.remove()})}
  function print(ms,o){clear();return Promise.all(ms.map(function(m){return one(m.after,m.ps,m.rows||[],o)}))}
  function one(after,ps,rows,o){
    var w=el('section','pmap'),box=el('div','mapbox'),near=ps.filter(function(p){return !p.out}),far=near.length?ps.filter(function(p){return p.out}):[];if(!near.length)near=ps;
    w.setAttribute('inert','');w.setAttribute('aria-hidden','true');w.appendChild(box);
    w.appendChild(el('p','pcr',o.t.pcr));
    if(o.small)w.className+=' small';var l=el('p','pleg');rows.forEach(function(r){var s=el('span'),i=el('i','pin',r[1]);i.style.background=r[0];s.appendChild(i);s.appendChild(document.createTextNode(r[2]));l.appendChild(s)});if(rows.length)w.appendChild(l);
    if(far.length)w.appendChild(el('p','pfar',o.t.pfar+' '+far.map(function(p){return p.n}).join(', ')));
    after.parentNode.insertBefore(w,after.nextSibling);
    var late=new Promise(function(r){setTimeout(r,12000)}),n=0;
    return Promise.race([late,draw(box,near,{print:true,line:o.line}).then(function(api){
      // sulla carta non si può ingrandire: i puntini sovrapposti si scostano quanto basta per leggere i numeri
      var m=api.map,q=near.map(function(p){return m.latLngToContainerPoint([p.ll[1],p.ll[0]])});
      for(var k=0;k<60;k++)for(var i=0;i<q.length;i++)for(var j=0;j<i;j++){
        var x=q[i].x-q[j].x,y=q[i].y-q[j].y,d=Math.sqrt(x*x+y*y);if(d>=25)continue;if(!d){x=1;d=1}
        var f=(25-d)/2/d;q[i].x+=x*f;q[i].y+=y*f;q[j].x-=x*f;q[j].y-=y*f;
      }
      api.set(near.map(function(p,i){var l=m.containerPointToLatLng(q[i]);return Object.assign({},p,{ll:[l.lng,l.lat]})}),o.line,true);
      return new Promise(function(r){api.tiles.on('tileload',function(){n++});api.tiles.on('load',function(){setTimeout(r,150)})});
    })]).catch(function(){}).then(function(){if(!n)w.remove();return n>0});
  }
  window.MMMap={draw:draw,print:print,clear:clear};

  /* guida di una città */
  var g=document.getElementById('gmap');
  if(!g||!window.GMAP)return;
  var M=window.GMAP,b=g.querySelector('button');g.hidden=false;
  b.onclick=function(){
    b.disabled=true;var box=el('div','mapbox');box.setAttribute('role','region');box.setAttribute('aria-label',M.t.title);
    g.insertBefore(box,g.firstChild);g.classList.add('on');
    draw(box,M.p,{card:M.t.card,go:function(p){if(location.hash===p.href)dispatchEvent(new Event('hashchange'));else location.hash=p.href}}).then(function(api){
      b.hidden=true;var far=M.p.filter(function(p){return p.out});
      if(far.length){var r=el('p','mfar',M.t.far+' ');far.forEach(function(p){var x=el('button','chip',p.n);x.type='button';x.onclick=function(){api.map.setView([p.ll[1],p.ll[0]],13);api.marks[p.id].openPopup()};r.appendChild(x)});
        var y=el('button','chip',M.t.back);y.type='button';y.onclick=function(){api.map.closePopup();api.set(M.p)};r.appendChild(y);g.appendChild(r)}
    }).catch(function(){b.disabled=false;box.remove();g.classList.remove('on');g.querySelector('.note').textContent=M.t.err});
  };
})();
