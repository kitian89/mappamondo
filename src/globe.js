/* Globo 3D della home: generato a partire dal prototipo. Un punto per ogni citta', con il nome accanto: porta alla pagina della citta'. */
var D=(window.SITE&&SITE.countries)||[];
function nm(c){return c.name}
var LAND=[[[-168,66],[-140,70],[-95,72],[-80,70],[-62,60],[-55,50],[-67,44],[-76,35],[-81,25],[-97,26],[-105,20],[-95,16],[-83,9],[-80,8],[-90,15],[-105,22],[-115,30],[-124,40],[-125,49],[-138,58],[-150,60],[-165,60]],[[-80,8],[-60,10],[-50,0],[-35,-6],[-40,-22],[-55,-35],[-65,-42],[-70,-54],[-75,-48],[-72,-30],[-70,-18],[-81,-5]],[[-10,36],[-9,43],[-2,48],[5,52],[10,57],[20,60],[30,70],[60,70],[100,77],[140,72],[170,68],[180,65],[160,58],[140,52],[142,46],[130,35],[122,30],[120,22],[108,18],[104,10],[100,3],[98,15],[92,22],[80,10],[72,20],[58,25],[50,30],[36,36],[28,36],[22,38],[16,40],[8,44],[3,43],[-5,36]],[[-17,21],[-6,36],[10,37],[32,31],[43,12],[51,12],[40,-5],[40,-15],[33,-26],[20,-35],[12,-18],[9,-1],[-8,4],[-17,14]],[[114,-22],[130,-12],[142,-11],[153,-26],[146,-39],[135,-35],[115,-34]],[[-55,60],[-20,70],[-20,82],[-60,82],[-70,76]],[[130,31],[135,34],[141,38],[142,44],[140,41],[135,36]]];
var ISO={italia:'IT',francia:'FR',spagna:'ES',giappone:'JP',usa:'US','regno-unito':'GB',germania:'DE',grecia:'GR',turchia:'TR',portogallo:'PT',thailandia:'TH',messico:'MX',argentina:'AR',russia:'RU',sudafrica:'ZA',egitto:'EG',australia:'AU',austria:'AT',marocco:'MA'};
var GL={lon:12,lat:24,scale:1,rings:null,real:false,loading:false,vx:0,vy:0,idle:9999};
function vec(lon,lat){var a=lon*Math.PI/180,b=lat*Math.PI/180;return[Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)]}
function prep(ring,id){
  var pts=[],prev=null;
  ring.forEach(function(c){
    var v=vec(c[0],c[1]);
    if(prev){
      var d=Math.acos(Math.max(-1,Math.min(1,prev[0]*v[0]+prev[1]*v[1]+prev[2]*v[2])));
      if(d>0.05&&d<3.1){var n=Math.ceil(d/0.05),sd=Math.sin(d);
        for(var i=1;i<n;i++){var k=i/n,a=Math.sin((1-k)*d)/sd,b=Math.sin(k*d)/sd;pts.push(prev[0]*a+v[0]*b,prev[1]*a+v[1]*b,prev[2]*a+v[2]*b)}}
    }
    pts.push(v[0],v[1],v[2]);prev=v;
  });
  return{p:new Float32Array(pts),id:id||''};
}
function parseGeo(g){
  var out=[];
  (g.features||[]).forEach(function(f){
    var id=f.id||(f.properties&&f.properties.id)||'';
    if(id==='AQ'||!f.geometry)return;
    var gm=f.geometry,polys=gm.type==='Polygon'?[gm.coordinates]:gm.type==='MultiPolygon'?gm.coordinates:[];
    polys.forEach(function(pl){pl.forEach(function(r){if(r&&r.length>2)out.push(prep(r,id))})});
  });
  return out;
}
function loadGeo(){
  if(GL.loading)return;GL.loading=true;
  var sc=document.createElement('script');
  sc.src='https://cdn.jsdelivr.net/npm/@amcharts/amcharts5-geodata@5.2.0/dist/worldLow.js';
  sc.integrity='sha384-7udAdX0QNdSWKzd/xNft6Ktl2KT5SQAsTEOXz5ajkkXZux3R5naETk9emwUhgWPP';sc.crossOrigin='anonymous';      // se il file sul CDN venisse alterato, il browser lo rifiuta
  sc.onload=function(){try{var g=window.am5geodata_worldLow,r=g?parseGeo(g):[];if(r.length>20){GL.rings=r;GL.real=true}}catch(e){console.error(e)}};
  sc.onerror=function(){console.error('geodata not loaded')};
  document.head.appendChild(sc);
}
function mountGlobes(){
  Array.prototype.forEach.call(document.querySelectorAll('.gl:not([data-m])'),function(box){
    box.setAttribute('data-m','1');
    if(!GL.rings)GL.rings=LAND.map(function(q){return prep(q)});
    if(!GL.real)loadGeo();
    var cv=box.querySelector('canvas'),cx=cv.getContext('2d');
    var focus=box.getAttribute('data-focus')||'',fc=focus?D.filter(function(c){return c.id===focus})[0]:null,selIso=fc?ISO[fc.id]:null;
    var V=fc?{lon:GL.lon,lat:GL.lat,scale:2.2,vx:0,vy:0,idle:0,src:null,has:false}:GL;
    var list=fc?fc.c.filter(function(ci){return ci.ll}).map(function(ci){return{id:ci.id,n:nm(ci),v:vec(ci.ll[0],ci.ll[1])}}):((window.SITE&&SITE.cities)||[]).map(function(c){return{id:c.id,n:c.name,s:c.country,u:c.url,v:vec(c.ll[0],c.ll[1])}});
    var hi={};if(fc){if(selIso)hi[selIso]=1}else list.forEach(function(c){if(ISO[c.s])hi[ISO[c.s]]=1});
    function fit(){
      var sel=GL.rings.filter(function(r){return r.id===selIso});
      V.src=GL.rings;V.has=sel.length>0;
      if(!V.has){V.lon=fc.ll[0];V.lat=fc.ll[1];V.scale=2.2;return}
      sel.sort(function(a,b){return b.p.length-a.p.length});
      var m0=sel[0].p,c=[0,0,0],i,l;
      for(i=0;i<m0.length;i+=3){c[0]+=m0[i];c[1]+=m0[i+1];c[2]+=m0[i+2]}
      l=Math.sqrt(c[0]*c[0]+c[1]*c[1]+c[2]*c[2])||1;c=[c[0]/l,c[1]/l,c[2]/l];
      V.lon=Math.atan2(c[0],c[2])*180/Math.PI;V.lat=Math.asin(Math.max(-1,Math.min(1,c[1])))*180/Math.PI;
      var amax=0;
      sel.forEach(function(r){var q=r.p;if(Math.acos(Math.max(-1,Math.min(1,q[0]*c[0]+q[1]*c[1]+q[2]*c[2])))>.5)return;
        for(var k=0;k<q.length;k+=3){var a=Math.acos(Math.max(-1,Math.min(1,q[k]*c[0]+q[k+1]*c[1]+q[k+2]*c[2])));if(a>amax)amax=a}});
      V.scale=Math.max(1.4,Math.min(5,.81/Math.max(.05,Math.sin(Math.min(amax,1.4)))));
    }
    var W=0,H=0,dpr=1,Rc=100,hov=null,drag=null,last=0,hits=[],stars=[],RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    for(var i=0;i<70;i++)stars.push([Math.random(),Math.random(),Math.random()*1.2+.3,Math.random()*.6+.3]);
    function pos(e){var r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}
    function pick(e,rad){var q=pos(e),b=null,bd=rad*rad;hits.forEach(function(h){var t=h.b;if(t&&q[0]>=t[0]-4&&q[0]<=t[2]+4&&q[1]>=t[1]-4&&q[1]<=t[3]+4){bd=0;b=h}});hits.forEach(function(h){var d=(h.x-q[0])*(h.x-q[0])+(h.y-q[1])*(h.y-q[1]);if(d<bd){bd=d;b=h}});return b}
    cv.addEventListener('pointerdown',function(e){drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:Date.now(),moved:false};V.vx=V.vy=0;V.idle=0;try{cv.setPointerCapture(e.pointerId)}catch(_){}});
    cv.addEventListener('pointermove',function(e){
      if(drag){
        var dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=57.3/Rc;
        drag.x=e.clientX;drag.y=e.clientY;
        if(Math.abs(e.clientX-drag.sx)+Math.abs(e.clientY-drag.sy)>5)drag.moved=true;
        V.lon-=dx*k;V.lat=Math.max(-80,Math.min(80,V.lat+dy*k));V.vx=-dx*k;V.vy=dy*k;V.idle=0;cv.style.cursor='grabbing';
      }else{var h=pick(e,16);hov=h?h.c.id:null;cv.style.cursor=h?'pointer':'grab'}
    });
    cv.addEventListener('pointerup',function(e){
      if(drag&&!drag.moved&&Date.now()-drag.t<600){var h=pick(e,e.pointerType==='touch'?26:18);if(h){var u=h.c.u||(window.SITE&&SITE.urls&&SITE.urls[h.c.id]);if(u)location.href=u}}
      drag=null;V.idle=0;cv.style.cursor='grab';
    });
    cv.addEventListener('pointercancel',function(){drag=null});
    cv.addEventListener('pointerleave',function(){hov=null});
    Array.prototype.forEach.call(box.querySelectorAll('[data-z]'),function(b){b.onclick=function(){V.scale=Math.max(1,Math.min(fc?8:3,V.scale*(b.getAttribute('data-z')==='1'?1.3:1/1.3)))}});
    function frame(ts){
      if(!cv.isConnected)return;
      requestAnimationFrame(frame);
      var dt=Math.min(50,ts-last);last=ts;
      var w=cv.clientWidth,h=cv.clientHeight;
      if(!w||!h)return;
      if(fc&&V.src!==GL.rings)fit();
      if(w!==W||h!==H){W=w;H=h;dpr=window.devicePixelRatio||1;cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
      if(!drag){
        V.lon+=V.vx;V.lat=Math.max(-80,Math.min(80,V.lat+V.vy));V.vx*=.93;V.vy*=.93;V.idle+=dt;
        if(V.idle>3000&&!hov&&!RM&&!fc)V.lon+=0.006*dt;
      }
      var a=V.lon*Math.PI/180,b=V.lat*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
      var R=Math.min(w,h)/2*0.86*V.scale,x0=w/2,y0=h/2,g;Rc=R;
      cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,w,h);
      cx.fillStyle='#fff';
      for(var i=0;i<stars.length;i++){var st=stars[i];cx.globalAlpha=st[3];cx.fillRect(st[0]*w,st[1]*h,st[2],st[2])}
      cx.globalAlpha=1;
      g=cx.createRadialGradient(x0,y0,R*.97,x0,y0,R*1.18);g.addColorStop(0,'rgba(110,170,255,.5)');g.addColorStop(1,'rgba(110,170,255,0)');
      cx.fillStyle=g;cx.beginPath();cx.arc(x0,y0,R*1.18,0,6.2832);cx.fill();
      g=cx.createRadialGradient(x0-R*.15,y0-R*.2,0,x0,y0,R*1.1);g.addColorStop(0,'#1b629f');g.addColorStop(.6,'#14538f');g.addColorStop(1,'#0a3566');
      cx.fillStyle=g;cx.beginPath();cx.arc(x0,y0,R,0,6.2832);cx.fill();
      cx.save();cx.beginPath();cx.arc(x0,y0,R,0,6.2832);cx.clip();
      cx.lineWidth=.6;cx.strokeStyle='rgba(10,40,20,.5)';
      var rings=GL.rings;
      for(var ri=0;ri<rings.length;ri++){
        var r=rings[ri],p=r.p,n=p.length/3,vis=false;
        if(fc&&V.has&&r.id!==selIso)continue;
        cx.beginPath();
        for(var j=0;j<n;j++){
          var X=p[3*j],Y=p[3*j+1],Z=p[3*j+2],x1=X*ca-Z*sa,z1=X*sa+Z*ca,y2=Y*cb-z1*sb,z2=Y*sb+z1*cb,sx=x1,sy=y2;
          if(z2<0){var l=Math.sqrt(sx*sx+sy*sy)||1;sx/=l;sy/=l}else vis=true;
          if(j===0)cx.moveTo(x0+sx*R,y0-sy*R);else cx.lineTo(x0+sx*R,y0-sy*R);
        }
        if(!vis)continue;
        cx.closePath();cx.fillStyle=hi[r.id]?'#d39a4e':'#5f9457';cx.fill();cx.stroke();
      }
      g=cx.createRadialGradient(x0,y0,R*.5,x0,y0,R);
      g.addColorStop(0,'rgba(0,0,20,0)');g.addColorStop(.45,'rgba(0,0,20,.06)');g.addColorStop(.75,'rgba(0,0,20,.2)');g.addColorStop(1,'rgba(0,0,10,.5)');
      cx.fillStyle=g;cx.fillRect(0,0,w,h);cx.restore();
      cx.lineWidth=1;cx.strokeStyle='rgba(150,200,255,.35)';cx.beginPath();cx.arc(x0,y0,R,0,6.2832);cx.stroke();
      hits=[];var lab=null;
      list.forEach(function(c){
        var v=c.v,x1=v[0]*ca-v[2]*sa,z1=v[0]*sa+v[2]*ca,y2=v[1]*cb-z1*sb,z2=v[1]*sb+z1*cb;
        if(z2<.05)return;
        var sx=x0+x1*R,sy=y0-y2*R,pl=RM?0:(Math.sin(ts/350+x1*5)+1)/2,rr=3+z2*2;
        hits.push({c:c,x:sx,y:sy,r:rr,z:z2});
        if(!RM){cx.beginPath();cx.arc(sx,sy,rr+2+pl*9,0,6.2832);cx.lineWidth=1.5;cx.strokeStyle='rgba(255,196,90,'+(.75*(1-pl))+')';cx.stroke()}
        cx.beginPath();cx.arc(sx,sy,rr,0,6.2832);cx.fillStyle=hov===c.id?'#fff':'#ffab2e';cx.fill();
        cx.lineWidth=1.5;cx.strokeStyle='#fff';cx.stroke();
        if(fc){cx.font='600 12px system-ui,sans-serif';cx.lineWidth=3;cx.strokeStyle='rgba(6,16,27,.85)';cx.strokeText(c.n,sx+rr+7,sy+4);cx.fillStyle='#fff';cx.fillText(c.n,sx+rr+7,sy+4)}
        else if(hov===c.id)lab={t:c.n,x:sx,y:sy};
      });
      // nomi delle citta': a destra, sinistra, sopra o sotto il punto, dove non coprono altri nomi o punti; se non c'e' posto il nome compare passandoci sopra
      if(!fc){
        cx.font='600 12px system-ui,sans-serif';cx.lineWidth=3;cx.lineJoin='round';
        var boxes=hits.map(function(h){return[h.x-h.r-1,h.y-h.r-1,h.x+h.r+1,h.y+h.r+1]});
        boxes.push([w-58,H-112,w,H]);                          // i pulsanti dello zoom
        hits.forEach(function(h,k){
          if(h.z<.2)return;
          var tw=cx.measureText(h.c.n).width,o=h.r+6,a=[[h.x+o,h.y-7],[h.x-o-tw,h.y-7],[h.x-tw/2,h.y-o-14],[h.x-tw/2,h.y+o]];
          for(var q=0;q<4;q++){
            var t=[a[q][0],a[q][1],a[q][0]+tw,a[q][1]+14];
            if(t[0]<2||t[1]<2||t[2]>w-2||t[3]>H-2)continue;
            if(boxes.some(function(m,i){return i!==k&&t[0]<m[2]&&t[2]>m[0]&&t[1]<m[3]&&t[3]>m[1]}))continue;
            boxes.push(t);h.b=t;if(lab&&hov===h.c.id)lab=null;
            cx.strokeStyle='rgba(6,16,27,.85)';cx.strokeText(h.c.n,t[0],t[1]+11);cx.fillStyle=hov===h.c.id?'#ffcf7a':'#fff';cx.fillText(h.c.n,t[0],t[1]+11);break;
          }
        });
      }
      if(lab){
        cx.font='600 13px system-ui,sans-serif';
        var tw=cx.measureText(lab.t).width+14,lx=Math.min(w-tw-4,Math.max(4,lab.x-tw/2)),ly=Math.max(4,lab.y-30);
        cx.fillStyle='rgba(8,12,22,.88)';cx.fillRect(lx,ly,tw,22);cx.fillStyle='#fff';cx.fillText(lab.t,lx+7,ly+15);
      }
    }
    requestAnimationFrame(frame);
  });
}

document.addEventListener('DOMContentLoaded',function(){mountGlobes()});
