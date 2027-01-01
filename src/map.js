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
      var m=L.map(box,{scrollWheelZoom:false,zoomSnap:.5,maxZoom:19}),lay=L.layerGroup().addTo(m);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(m);
      m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      // la rotella ingrandisce solo dopo un clic sulla mappa, così non blocca lo scorrimento della pagina
      m.on('click',function(){m.scrollWheelZoom.enable()});box.addEventListener('mouseleave',function(){m.scrollWheelZoom.disable()});
      var api={map:m,marks:{},set:function(ps,line,keep){
        lay.clearLayers();api.marks={};var gr={};
        ps.forEach(function(p){
          var at=[p.ll[1],p.ll[0]],i=el('span','pin'+(p.best?' best':''),p.num||'');if(p.col)i.style.background=p.col;
          var k=L.marker(at,{title:p.n,alt:p.n,riseOnHover:true,zIndexOffset:p.best?500:0,icon:L.divIcon({className:'pinw',html:i,iconSize:[34,34],iconAnchor:[17,17],popupAnchor:[0,-14]})}).addTo(lay);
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
  window.MMMap={draw:draw};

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
