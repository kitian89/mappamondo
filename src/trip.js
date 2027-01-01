/* "Il mio viaggio": i posti delle guide divisi per giorno. Tutto resta nel browser (localStorage "trips"), senza account.
   Un viaggio: {id, c: città, s: data di partenza o '', d: [[id dei posti] per giorno], n: [appunti per giorno], dia: diario collegato, t: ultima modifica} */
(function(){
  'use strict';
  var T=window.TRIP;if(!T)return;
  var t=T.t,MAX=10,COL=['#0E7C86','#C2410C','#6D28D9','#15803D','#BE185D','#1D4ED8','#92400E','#475569','#A21CAF','#B91C1C'],mem=null;
  function $(i){return document.getElementById(i)}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function all(){if(mem)return mem;try{var a=JSON.parse(localStorage.getItem('trips')||'[]');return Array.isArray(a)?a.filter(function(x){return x&&x.id&&x.c&&Array.isArray(x.d)&&x.d.length}):[]}catch(e){return[]}}
  function store(a){try{localStorage.setItem('trips',JSON.stringify(a))}catch(e){mem=a}}
  function save(x){x.t=Date.now();store([x].concat(all().filter(function(y){return y.id!==x.id})))}
  function last(c){return all().filter(function(x){return x.c===c}).sort(function(a,b){return b.t-a.t})[0]}
  function blank(c,n){var d=[];while(d.length<n)d.push([]);return{id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),c:c,s:'',d:d,n:[]}}
  function km(a,b){var x=(a.ll[0]-b.ll[0])*111*Math.cos(a.ll[1]*Math.PI/180),y=(a.ll[1]-b.ll[1])*111;return Math.sqrt(x*x+y*y)}

  // mette un posto nel giorno più adatto: vicino agli altri, senza riempirlo troppo; le gite fuori città vogliono un giorno tutto loro
  function put(x,P,id){
    var p=P[id],best=0,min=1e9;
    x.d.forEach(function(d,i){
      var ps=d.map(function(k){return P[k]}).filter(Boolean),trip=ps.some(function(q){return q.out}),c;
      if(p.out)c=ps.length*10+(trip&&!ps.some(function(q){return q.out&&km(p,q)<12})?50:0);
      else c=ps.length?Math.min.apply(0,ps.map(function(q){return km(p,q)}))+ps.length*.5+(ps.length>=5?20:0)+(trip?60:0):1.6;
      if(c<min){min=c;best=i}
    });
    x.d[best].push(id);
  }
  // dal primo posto, sempre il più vicino che resta
  function path(ps){
    if(ps.length<3)return ps;
    var far=ps.reduce(function(a,b){var s=function(p){return ps.reduce(function(n,q){return n+km(p,q)},0)};return s(b)>s(a)?b:a}),out=[far],rest=ps.filter(function(p){return p!==far});
    while(rest.length){var l=out[out.length-1];rest.sort(function(a,b){return km(l,a)-km(l,b)});out.push(rest.shift())}
    return out;
  }
  // divide tutti i posti nei giorni del viaggio: gruppi di posti vicini, con lo stesso numero di tappe o quasi
  function split(x,P){
    var ps=[].concat.apply([],x.d).map(function(k){return P[k]}).filter(Boolean),n=x.d.length,out=ps.filter(function(p){return p.out}),near=ps.filter(function(p){return !p.out}),trips=[];
    out.forEach(function(p){var g=trips.filter(function(g){return km(g[0],p)<12})[0];if(g)g.push(p);else trips.push([p])});
    var k=Math.max(near.length?1:0,n-trips.length),days=[];
    while(near.length){
      var size=Math.ceil(near.length/Math.max(1,k-days.length)),cx={ll:[0,1].map(function(i){return near.reduce(function(s,p){return s+p.ll[i]},0)/near.length})};
      var g=[near.reduce(function(a,b){return km(b,cx)>km(a,cx)?b:a})];near.splice(near.indexOf(g[0]),1);
      while(g.length<size&&near.length){near.sort(function(a,b){var s=function(p){return Math.min.apply(0,g.map(function(q){return km(p,q)}))};return s(a)-s(b)});g.push(near.shift())}
      days.push(g);
    }
    // ritocchi: sposta o scambia posti fra i giorni finché la strada totale si accorcia
    var len=function(g){var s=0;path(g).forEach(function(p,i,a){if(i)s+=km(a[i-1],p)});return s},avg=Math.ceil(ps.filter(function(p){return !p.out}).length/Math.max(1,days.length)),max=Math.max(3,avg,Math.min(6,avg+1)),go=true,turns=0;
    var wo=function(g,p,q){var r=g.filter(function(z){return z!==p});return q?r.concat(q):r};
    while(go&&turns++<40){
      go=false;
      for(var a=0;a<days.length;a++)for(var b=0;b<days.length;b++)if(a!==b)for(var i=0;i<days[a].length;i++)for(var j=-1;j<(b>a?days[b].length:0);j++){
        var p=days[a][i],q=j<0?null:days[b][j];if(!p||!q&&(days[b].length>=max||days[a].length<3))continue;
        var A2=wo(days[a],p,q),B2=wo(days[b],q,p);
        if(len(A2)+len(B2)<len(days[a])+len(days[b])-.05){days[a]=A2;days[b]=B2;go=true}
      }
    }
    days=days.map(path);
    var must=function(g){return g.filter(function(p){return p.must}).length};
    days.sort(function(a,b){return must(b)-must(a)});
    days=days.concat(trips);while(days.length>n){var z=days.pop();days[days.length-1]=days[days.length-1].concat(z)}
    while(days.length<n)days.push([]);
    x.d=days.map(function(g){return g.map(function(p){return p.id})});
  }
  function dayDate(x,i){if(!x.s)return'';var d=new Date(x.s+'T12:00:00');d.setDate(d.getDate()+i);return isNaN(d)?'':d.toLocaleDateString(T.lang,{weekday:'short',day:'numeric',month:'short'})}
  function iso(x,i){var d=new Date(x.s+'T12:00:00');d.setDate(d.getDate()+i);return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  window.MMTrip={all:all,save:save,iso:iso,get:function(id){return all().filter(function(x){return x.id===id})[0]}};

  /* ---------- nella guida: "Al mio viaggio" su ogni posto ---------- */
  var M=window.GMAP;
  if(M&&M.c){
    var P={};M.p.forEach(function(p){P[p.id]=p});
    var bar=$('tripbar'),btns=[].slice.call(document.querySelectorAll('[data-trip]'));
    var paint=function(){
      var x=last(M.c),on=x?[].concat.apply([],x.d):[];
      btns.forEach(function(b){var y=on.indexOf(b.getAttribute('data-trip'))>-1;b.textContent=y?t.added:t.add;b.setAttribute('aria-pressed',y?'true':'false')});
      if(bar){bar.textContent=x?t.open+(on.length?' ('+on.length+')':''):t.btn;bar.href=T.url+(x?'?t='+x.id:'?c='+M.c)}
      document.querySelectorAll('.tsee').forEach(function(a){a.hidden=on.indexOf(a.getAttribute('data-k'))<0;if(x)a.href=T.url+'?t='+x.id});
    };
    btns.forEach(function(b){b.hidden=false;b.onclick=function(){
      var id=b.getAttribute('data-trip'),x=last(M.c)||blank(M.c,M.d),has=false;
      x.d.forEach(function(d){var i=d.indexOf(id);if(i>-1){d.splice(i,1);has=true}});
      if(!has)put(x,P,id);save(x);paint();
    }});
    addEventListener('pageshow',paint);paint();
  }

  /* ---------- pagina del viaggio ---------- */
  var el=$('trip');if(!el)return;
  var A=null,cur=null,undo=null,api=null,pickOpen=null,pmap=true,mday=-1;
  fetch(T.data).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){A=j;
    Object.keys(A).forEach(function(c){A[c].k={};A[c].p.forEach(function(p){A[c].k[p.id]=p})});start()
  }).catch(function(e){if(e)console.error(e);el.innerHTML='<p class="note">'+esc(t.err)+'</p>'});

  function start(){
    var q=new URLSearchParams(location.search),c=q.get('c'),p=q.get('p'),x=q.get('t')&&MMTrip.get(q.get('t'));
    if(!x&&c&&A[c]){
      if(p!==null&&A[c].plans[+p]){x=blank(c,1);x.d=A[c].plans[+p].map(function(d){return d.slice()});save(x)}
      else x=last(c)||blank(c,A[c].days);
    }
    if(x&&A[x.c]){clean(x);show(x,true)}else list();
  }
  function clean(x){x.n=x.n||[];x.d=x.d.slice(0,MAX).map(function(d){return d.filter(function(k){return A[x.c].k[k]})})}
  function go(u){history.replaceState(null,'',T.url+u)}
  function name(x){return t.hN.replace('{c}',A[x.c].n)}
  function nDays(n){return n===1?t.d1:t.dN.replace('{n}',n)}

  function list(){
    cur=null;api=null;go('');var a=all().filter(function(x){return A[x.c]});
    el.innerHTML='<h1>'+esc(t.title)+'</h1><p class="sub">'+esc(t.intro)+'</p>'+(a.length?'<h2>'+esc(t.mine)+'</h2><div class="grid">'+a.map(function(x){
      return '<a class="tile" href="'+T.url+'?t='+x.id+'" data-t="'+x.id+'"><b>'+esc(name(x))+'</b><span>'+esc(nDays(x.d.length)+(x.s?' · '+dayDate(x,0):''))+'</span></a>'}).join('')+'</div>':'')+
      '<h2>'+esc(t.new)+'</h2><div class="cgrid">'+Object.keys(A).map(function(c){var z=A[c];
      return '<a class="ctile mini" href="'+T.url+'?c='+c+'" data-c="'+c+'"><img src="'+esc(z.img)+'" alt="" loading="lazy" width="640" height="427"><span><b>'+esc(z.n)+'</b><span>'+esc(z.co)+'</span></span></a>'}).join('')+'</div><p class="note">'+esc(t.local)+'</p>';
  }
  function show(x,first){cur=x;undo=null;api=null;mday=-1;pickOpen=!x.d.some(function(d){return d.length});go(MMTrip.get(x.id)?'?t='+x.id:'?c='+x.c);render();if(!first)scrollTo(0,0)}

  function gmaps(z,ps){
    var q=function(p){return p.q},u='https://www.google.com/maps/',e=encodeURIComponent;
    if(ps.length===1)return u+'search/?api=1&query='+e(q(ps[0]));
    return u+'dir/?api=1&origin='+e(q(ps[0]))+'&destination='+e(q(ps[ps.length-1]))+(ps.length>2?'&waypoints='+e(ps.slice(1,-1).map(q).join('|')):'');
  }
  // posti per la mappa: tutti, o solo quelli di un giorno (allora si inquadrano anche le gite fuori città)
  function pts(only){var z=A[cur.c],r=[];cur.d.forEach(function(d,i){if(only>=0&&i!==only)return;d.forEach(function(k,j){var p=z.k[k];r.push({id:k,n:p.n,ll:p.ll,out:only>=0?0:p.out,num:j+1,col:COL[i],g:i,sub:t.day.replace('{n}',i+1),img:p.img,href:p.st?'':z.u+'#p-'+k})})});return r}
  function render(){
    var z=A[cur.c],on=[].concat.apply([],cur.d),any=on.length>0,sv=MMTrip.get(cur.id);
    var box=$('tmap'),act=document.activeElement,f=act&&el.contains(act)?act.getAttribute('data-f'):null;
    var h='<div class="noprint"><a class="back" href="'+T.url+'" data-a="list">'+esc(t.back)+'</a></div><h1>'+esc(t.h.replace('{c}',z.n))+'</h1>'+
      '<p class="sub noprint">'+esc(mem?t.nosave:t.local)+' <a href="'+esc(z.u)+'">'+esc(t.guide)+'</a></p>'+
      '<div class="tset noprint"><label>'+esc(t.start)+'<input type="date" id="tst" data-f="tst" value="'+esc(cur.s)+'"></label><div><span id="tdl">'+esc(t.days)+'</span><div class="step" role="group" aria-labelledby="tdl"><button type="button" class="ic" data-a="less" data-f="less" aria-label="'+esc(t.less)+'"'+(cur.d.length<2?' disabled':'')+'>−</button><b aria-live="polite">'+cur.d.length+'</b><button type="button" class="ic" data-a="more" data-f="more" aria-label="'+esc(t.more)+'"'+(cur.d.length>=MAX?' disabled':'')+'>＋</button></div></div></div>'+
      '<details class="box tpick noprint"'+(pickOpen?' open':'')+'><summary>'+esc(t.pick)+' <span class="lbl">'+esc(t.picked.replace('{n}',on.length))+'</span></summary>'+
      (any?'':'<p class="tready">'+esc(t.ready)+' '+z.plans.map(function(p,i){return '<button type="button" class="chip" data-a="plan" data-i="'+i+'">'+esc(nDays(p.length))+'</button>'}).join(' ')+'</p>')+
      '<div class="tpl">'+z.p.filter(function(p){return !p.st||on.indexOf(p.id)>-1}).map(function(p){
        return '<label>'+(p.img?'<img src="'+esc(p.img)+'" alt="" width="52" height="52" loading="lazy">':'<i></i>')+'<span><b>'+esc(p.n)+'</b>'+(p.must||p.out?'<small>'+esc([p.must?t.must:'',p.out?t.out:''].filter(Boolean).join(' · '))+'</small>':'')+'</span><input type="checkbox" value="'+p.id+'" data-f="c-'+p.id+'"'+(on.indexOf(p.id)>-1?' checked':'')+'></label>'}).join('')+'</div></details>';
    if(any){
      h+='<div class="tact noprint"><button type="button" class="ic" data-a="split" data-f="split" title="'+esc(t.splitN)+'">✨ '+esc(t.split)+'</button>'+(undo?'<span role="status">'+esc(t.done)+' <button type="button" class="lnk" data-a="undo" data-f="undo">'+esc(t.undo)+'</button></span>':'')+'</div><div id="tmaph" class="noprint"></div>';
      h+='<ol class="tdays">'+cur.d.map(function(d,i){
        var ps=d.map(function(k){return z.k[k]}),dt=dayDate(cur,i);
        return '<li class="box" style="--c:'+COL[i]+'"><h2>'+esc(t.day.replace('{n}',i+1))+(dt?' <small>'+esc(dt)+'</small>':'')+(d.length>5?' <span class="lbl">'+esc(t.full)+'</span>':'')+'</h2>'+
          (ps.length?'<ol class="titems">'+ps.map(function(p,j){
            return '<li><span class="num">'+(j+1)+'</span><span class="tn">'+(p.st?'<b>'+esc(p.n)+'</b>':'<a href="'+esc(z.u)+'#p-'+p.id+'">'+esc(p.n)+'</a>')+'<small>'+esc((p.a||'')+(p.out?(p.a?' · ':'')+t.out:''))+'</small></span><span class="tb noprint">'+
              '<button type="button" class="ic" data-a="up" data-k="'+p.id+'" data-f="up-'+p.id+'" aria-label="'+esc(t.up+': '+p.n)+'"'+(j?'':' disabled')+'>↑</button><button type="button" class="ic" data-a="down" data-k="'+p.id+'" data-f="dn-'+p.id+'" aria-label="'+esc(t.down+': '+p.n)+'"'+(j<ps.length-1?'':' disabled')+'>↓</button>'+
              (cur.d.length>1?'<select data-k="'+p.id+'" data-f="to-'+p.id+'" aria-label="'+esc(t.to+': '+p.n)+'">'+cur.d.map(function(_,m){return '<option value="'+m+'"'+(m===i?' selected':'')+'>'+esc(t.day.replace('{n}',m+1))+'</option>'}).join('')+'</select>':'')+
              '<button type="button" class="ic" data-a="rm" data-k="'+p.id+'" aria-label="'+esc(t.rm+': '+p.n)+'">✕</button></span></li>'}).join('')+'</ol><p class="noprint"><a href="'+esc(gmaps(z,ps))+'" target="_blank" rel="noopener">'+esc(t.route)+'</a></p>':'<p class="note">'+esc(t.empty)+'</p>')+
          '<textarea class="noprint" rows="2" maxlength="600" data-n="'+i+'" data-f="n-'+i+'" aria-label="'+esc(t.note+' · '+t.day.replace('{n}',i+1))+'" placeholder="'+esc(t.note)+'">'+esc(cur.n[i]||'')+'</textarea><p class="pn">'+esc(cur.n[i]||'')+'</p></li>'}).join('')+'</ol>'+
        '<div class="box noprint tend"><label class="pck"><input type="checkbox" id="tpm"'+(pmap?' checked':'')+'> <span>'+esc(t.pmapD)+'<small>'+esc(t.pmapN)+'</small></span></label><div class="tact"><button type="button" data-a="print">'+esc(t.print)+'</button><a class="btn" href="'+esc(cur.dia?T.diary+'?id='+encodeURIComponent(cur.dia):T.diaries+'?trip='+cur.id)+'">'+esc(cur.dia?t.diaO:t.dia)+'</a></div><p class="note">'+esc(t.diaN)+'</p></div>';
    }else h+='<p class="note">'+esc(t.none)+'</p>';
    if(sv)h+='<p class="noprint"><button type="button" class="lnk" data-a="del">'+esc(t.rmT)+'</button></p>';
    el.innerHTML=h;
    var mh=$('tmaph');
    if(mh){
      if(api&&box){
        var was=mday;if(mday>=0&&!(cur.d[mday]||[]).length)mday=-1;
        mh.innerHTML=chips();mh.appendChild(box);api.set(pts(mday),true,was===mday);
      }
      else{api=null;mh.innerHTML='<button type="button" class="ic" data-a="map">'+esc(t.map)+'</button><p class="note">'+esc(t.mnote)+'</p>'}
    }else api=null;
    if(f){var b=el.querySelector('[data-f="'+f+'"]');if(b&&b.disabled)b=b.parentNode.querySelector('button:not(:disabled)');if(b)b.focus({preventScroll:true})}
  }
  function chips(){
    var b=function(i,x){return '<button type="button" class="chip'+(i===mday?' on':'')+'" data-a="mday" data-i="'+i+'" data-f="md-'+i+'" aria-pressed="'+(i===mday)+'"'+(i>=0?' style="--c:'+COL[i]+'"':'')+'>'+(i>=0?'<i></i>':'')+esc(x)+'</button>'};
    return '<div class="mdays">'+b(-1,t.mall)+cur.d.map(function(d,i){return d.length?b(i,t.day.replace('{n}',i+1)):''}).join('')+'</div>';
  }
  function find(k){for(var i=0;i<cur.d.length;i++){var j=cur.d[i].indexOf(k);if(j>-1)return[i,j]}}
  function ok(){save(cur);go('?t='+cur.id);render()}

  el.addEventListener('click',function(e){
    var a=e.target.closest('a[data-t],a[data-c],[data-a]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(a.hasAttribute('data-t')){e.preventDefault();var x=MMTrip.get(a.getAttribute('data-t'));clean(x);return show(x)}
    if(a.hasAttribute('data-c')){e.preventDefault();var c=a.getAttribute('data-c');return show(blank(c,A[c].days))}
    var k=a.getAttribute('data-k'),w=k&&find(k),d=w&&cur.d[w[0]],act=a.getAttribute('data-a');
    if(act!=='map'&&act!=='mday'&&act!=='print'&&act!=='del'&&act!=='undo')undo=null;
    if(act==='list'){e.preventDefault();list();scrollTo(0,0)}
    else if(act==='less'){var z=cur.d.pop(),n=cur.n.splice(cur.d.length,1)[0],l=cur.d.length-1;cur.d[l]=cur.d[l].concat(z);if(n)cur.n[l]=((cur.n[l]?cur.n[l]+'\n':'')+n).slice(0,600);ok()}
    else if(act==='more'){cur.d.push([]);ok()}
    else if(act==='plan'){cur.d=A[cur.c].plans[+a.getAttribute('data-i')].map(function(d){return d.slice()});cur.n=[];pickOpen=false;ok()}
    else if(act==='split'){undo=JSON.stringify(cur.d);split(cur,A[cur.c].k);ok()}
    else if(act==='undo'){cur.d=JSON.parse(undo);undo=null;ok()}
    else if(act==='up'||act==='down'){var j=w[1]+(act==='up'?-1:1);d.splice(w[1],1);d.splice(j,0,k);ok()}
    else if(act==='rm'){d.splice(w[1],1);ok()}
    else if(act==='print'){
      window.MMMap.clear();if(!pmap)return window.print();
      a.disabled=true;a.textContent=t.pwait;
      // una mappa per giorno, inquadrata sui posti di quel giorno
      var ms=[];el.querySelectorAll('.tdays>li').forEach(function(li,i){if(cur.d[i].length)ms.push({after:li.querySelector('h2'),ps:pts(i)})});
      window.MMMap.print(ms,{line:true,small:true,t:t}).then(function(){a.disabled=false;a.textContent=t.print;window.print()});
    }
    else if(act==='del'){var p=a.parentNode;p.innerHTML='<span role="alert">'+esc(t.rmQ)+'</span> <button type="button" data-a="delok">'+esc(t.yes)+'</button> <button type="button" class="ic" data-a="delno">'+esc(t.no)+'</button>';p.querySelector('[data-a=delno]').focus()}
    else if(act==='delno')render();
    else if(act==='delok'){store(all().filter(function(y){return y.id!==cur.id}));list();scrollTo(0,0)}
    else if(act==='mday'){mday=+a.getAttribute('data-i');api.map.closePopup();api.set(pts(mday),true);var q=$('tmaph').querySelector('.mdays');q.outerHTML=chips();$('tmaph').querySelector('[data-i="'+mday+'"]').focus({preventScroll:true})}
    else if(act==='map'){
      a.disabled=true;var h=$('tmaph'),b=document.createElement('div');b.id='tmap';b.className='mapbox';b.setAttribute('role','region');b.setAttribute('aria-label',t.mt);h.insertBefore(b,h.firstChild);
      window.MMMap.draw(b,pts(),{card:t.card,line:true}).then(function(m){api=m;h.innerHTML=chips();h.appendChild(b)}).catch(function(){b.remove();a.disabled=false;h.querySelector('.note').textContent=t.merr});
    }
  });
  el.addEventListener('change',function(e){
    var i=e.target;
    if(i.id==='tpm')pmap=i.checked;
    else if(i.id==='tst'){cur.s=i.value;ok()}
    else if(i.type==='checkbox'){var w=find(i.value);undo=null;if(w)cur.d[w[0]].splice(w[1],1);else put(cur,A[cur.c].k,i.value);ok()}
    else if(i.tagName==='SELECT'){var v=find(i.getAttribute('data-k'));undo=null;cur.d[v[0]].splice(v[1],1);cur.d[+i.value].push(i.getAttribute('data-k'));ok()}
  });
  el.addEventListener('input',function(e){var n=e.target.getAttribute('data-n');if(n!==null){cur.n[+n]=e.target.value;e.target.nextSibling.textContent=e.target.value;save(cur)}});
  el.addEventListener('toggle',function(e){if(e.target.classList.contains('tpick'))pickOpen=e.target.open},true);
})();
