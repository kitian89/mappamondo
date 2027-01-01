(function(){
  var C=window.SITE_CFG||{},$=function(i){return document.getElementById(i)};
  var mb=$('mb'),nav=$('nav');
  if(mb)mb.onclick=function(){nav.classList.toggle('open')};
  var th=$('th');
  if(th)th.onclick=function(){
    var r=document.documentElement,cur=r.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'),n=cur==='dark'?'light':'dark';
    r.setAttribute('data-theme',n);try{localStorage.setItem('theme',n)}catch(e){}
  };
  // lingua: popup con la lista; si resta sulla stessa pagina, compresi parametri (?...) e punto (#...)
  var lb=$('lang'),ld=$('langd');
  if(lb&&ld&&ld.showModal){
    lb.onclick=function(){ld.showModal();ld.querySelector('[aria-current]').focus()};
    ld.onclick=function(e){
      var a=e.target.closest('a');
      if(a){try{localStorage.setItem('lang',a.getAttribute('data-l'))}catch(x){}
        if(a.hasAttribute('aria-current')){e.preventDefault();ld.close()}else a.href=a.getAttribute('href').split(/[?#]/)[0]+location.search+location.hash}
      else if(e.target===ld||e.target.closest('button'))ld.close();
    };
  }
  var q=$('q'),sr=$('sr'),idx=null;
  function norm(s){return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
  function load(cb){if(idx)return cb();fetch(C.search).then(function(r){return r.json()}).then(function(j){idx=j;cb()}).catch(function(){idx=[];cb()})}
  function lev(a,b,m){if(Math.abs(a.length-b.length)>m)return m+1;var p=[],i,j;for(j=0;j<=b.length;j++)p[j]=j;for(i=1;i<=a.length;i++){var c=[i],mn=i;for(j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));if(c[j]<mn)mn=c[j]}if(mn>m)return m+1;p=c}return p[b.length]}
  function score(x,qs){var tot=0,ws=x.w||(x.w=x.k.split(/\s+/));for(var i=0;i<qs.length;i++){var q=qs[i],best=9;
    if((' '+x.k).indexOf(' '+q)>-1||norm(x.n).indexOf(q)>-1)best=0;else{var m=q.length>=5?2:q.length>=3?1:0;if(m)for(var j=0;j<ws.length;j++){var w=ws[j],d=Math.min(lev(q,w,m),lev(q,w.slice(0,q.length),m)+0.5);if(d<best&&d<=m)best=d}}
    if(best>=9)return -1;tot+=best}return tot}
  function hits(v){v=norm(v.trim());if(!v)return[];var qs=v.split(/\s+/),out=[];idx.forEach(function(x){var s=score(x,qs);if(s>=0)out.push([s,x])});out.sort(function(a,b){return a[0]-b[0]});return out.slice(0,8).map(function(a){return a[1]})}
  if(q&&sr){
    q.oninput=function(){
      if(!q.value.trim()){sr.hidden=true;return}
      load(function(){
        var r=hits(q.value);sr.innerHTML='';
        if(!r.length){var n=document.createElement('a');n.style.color='var(--mute)';n.textContent=C.none||'—';sr.appendChild(n)}
        r.forEach(function(x){var a=document.createElement('a');a.href=x.u;a.textContent=x.n;a.setAttribute('role','option');a.onclick=function(){sr.hidden=true;if(location.hash&&a.href===location.href)dispatchEvent(new Event('hashchange'))};sr.appendChild(a)});sr.setAttribute('role','listbox');
        sr.hidden=false;
      });
    };
    q.onkeydown=function(e){
      var items=[].slice.call(sr.querySelectorAll('a[href]')),cur=items.indexOf(document.activeElement);
      if((e.key==='ArrowDown'||e.key==='ArrowUp')&&items.length){e.preventDefault();var n=e.key==='ArrowDown'?cur+1:cur-1;if(n<0){q.focus()}else items[Math.min(n,items.length-1)].focus();return}
      if(e.key==='Enter'&&idx){var r=hits(q.value);if(r[0])sr.firstChild.click()}
      else if(e.key==='Escape'){q.value='';sr.hidden=true}
    };
    sr.onkeydown=function(e){var items=[].slice.call(sr.querySelectorAll('a[href]')),cur=items.indexOf(document.activeElement);
      if(e.key==='ArrowDown'&&cur<items.length-1){e.preventDefault();items[cur+1].focus()}
      else if(e.key==='ArrowUp'){e.preventDefault();if(cur>0)items[cur-1].focus();else q.focus()}
      else if(e.key==='Escape'){sr.hidden=true;q.focus()}};
    document.addEventListener('click',function(e){if(!e.target.closest('.srch'))sr.hidden=true});
  }

  /* ---------- guida città: sezioni come tab, su due livelli (senza JavaScript restano link) ---------- */
  var gt=document.querySelector('.gtoc');
  if(gt){
    var all=function(s){return [].slice.call(document.querySelectorAll(s))},hd=document.querySelector('header');
    // --hh: altezza dell'intestazione quando resta fissa in alto
    var hh=function(){document.documentElement.style.setProperty('--hh',(getComputedStyle(hd).position==='sticky'?hd.offsetHeight:0)+'px')};
    hh();if(window.ResizeObserver)new ResizeObserver(hh).observe(hd);addEventListener('resize',hh);
    var sec=function(a){return $(a.hash.slice(1))};
    var show=function(a){
      [].forEach.call(a.parentNode.children,function(x){var on=x===a;x.classList.toggle('on',on);x.setAttribute('aria-selected',on?'true':'false');x.tabIndex=on?0:-1;sec(x).classList.toggle('on',on)});
      if(a.parentNode===gt)gt.scrollLeft=a.offsetLeft-(gt.clientWidth-a.offsetWidth)/2;
    };
    // apre la tab (e la parte di Consigli) che contiene l'elemento
    var reveal=function(el){['.gu','.gs'].forEach(function(c){var p=el.closest(c);if(p)show($('t-'+p.id.slice(2)))})};
    // porta in cima l'inizio della tab, ma solo se la pagina è già scesa oltre
    var toStart=function(el){var y=el.closest('.gs').getBoundingClientRect().top+scrollY-gt.offsetHeight-(parseFloat(getComputedStyle(gt).top)||0);if(scrollY>y)scrollTo(0,y)};
    var pick=function(h){var el=$(h.slice(1));reveal(el);history.replaceState(null,'',h);toStart(el);return el};
    all('.gtoc,.gsub').forEach(function(nv){
      nv.setAttribute('role','tablist');
      var tabs=[].slice.call(nv.children);
      tabs.forEach(function(a){var p=sec(a);a.setAttribute('role','tab');a.setAttribute('aria-controls',p.id);p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby',a.id);p.tabIndex=-1});
      nv.addEventListener('click',function(e){var a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();pick(a.hash)});
      nv.addEventListener('keydown',function(e){
        var i=tabs.indexOf(document.activeElement),n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1,' ':i}[e.key];
        if(i<0||n===undefined)return;e.preventDefault();n=tabs[(n+tabs.length)%tabs.length];pick(n.hash);n.focus({preventScroll:true})});
      show(tabs[0]);
    });
    // sul telefono i posti sono righe compatte che si aprono con un tocco
    var openP=function(g,on){g.classList.toggle('open',on);g.querySelector('.gph').setAttribute('aria-expanded',on?'true':'false')};
    all('.gph').forEach(function(b){b.onclick=function(){openP(b.parentNode,!b.parentNode.classList.contains('open'))}});
    all('.gn a').forEach(function(b){b.onclick=function(e){e.preventDefault();pick(b.hash).focus({preventScroll:true})}});
    var gi=$('gi'),gim=$('gim'),moreT=gim.textContent;gim.hidden=false;
    gim.onclick=function(){var on=gi.classList.toggle('open');gim.setAttribute('aria-expanded',on?'true':'false');gim.textContent=on?gim.getAttribute('data-less'):moreT};
    // #g-… apre una tab o una parte di Consigli, #p-… apre il posto e ci scorre
    var fromHash=function(){
      var el=location.hash.length>1&&$(location.hash.slice(1));if(!el||!el.closest('.gs'))return false;
      reveal(el);var g=el.closest('.gp');if(g)openP(g,true);if(el.tagName==='DETAILS')el.open=true;(el.classList.contains('gu')?el.closest('.gs'):el).scrollIntoView();return true;
    };
    // la freccia a destra dice che ci sono altre tab fuori schermo
    var more=function(){gt.classList.toggle('more',gt.scrollWidth-gt.clientWidth-gt.scrollLeft>8)};
    gt.addEventListener('scroll',more,{passive:true});addEventListener('resize',more);more();
    addEventListener('hashchange',function(){if(!fromHash()&&!location.hash)show(gt.firstElementChild)});
    fromHash();
  }

  /* ---------- preferiti salvati su questo dispositivo ---------- */
  function getSaved(){try{return JSON.parse(localStorage.getItem('saved')||'[]')}catch(e){return[]}}
  function setSaved(a){try{localStorage.setItem('saved',JSON.stringify(a))}catch(e){}}
  var fav=$('fav');
  if(fav){
    var id=fav.getAttribute('data-id');
    var paint=function(){var on=getSaved().indexOf(id)>-1;fav.textContent=on?C.savedB:C.saveB;fav.setAttribute('aria-pressed',on?'true':'false')};
    fav.onclick=function(){var a=getSaved(),i=a.indexOf(id);if(i>-1)a.splice(i,1);else a.push(id);setSaved(a);paint()};
    paint();
  }
  var sl=$('saved-list');
  if(sl&&window.SAVED){
    var draw=function(){var a=getSaved().filter(function(i){return window.SAVED.items[i]});sl.innerHTML='';
      a.forEach(function(i){var it=window.SAVED.items[i],box=document.createElement('div'),l=document.createElement('a'),b=document.createElement('button');
        box.className='tile';l.href=it.u;l.style.cssText='color:inherit;text-decoration:none;flex:1';l.innerHTML='<b></b> <span style="display:block;text-align:left"></span>';
        l.firstChild.textContent=it.n;l.lastChild.textContent=it.co;b.type='button';b.className='ic';b.textContent='✕';b.title=window.SAVED.rm;b.setAttribute('aria-label',window.SAVED.rm+' '+it.n);
        b.onclick=function(){setSaved(getSaved().filter(function(x){return x!==i}));draw()};box.appendChild(l);box.appendChild(b);sl.appendChild(box)});
      $('saved-empty').hidden=a.length>0};
    draw();
  }

  /* ---------- filtri per interesse nella pagina destinazioni ---------- */
  var chips=document.querySelectorAll('.chip');
  if(chips.length){
    var apply=function(f){
      chips.forEach(function(c){var on=c.getAttribute('data-f')===f;c.classList.toggle('on',on);c.setAttribute('aria-pressed',on?'true':'false')});
      var any=false;
      document.querySelectorAll('[data-tags]').forEach(function(t){var ok=!f||(' '+t.getAttribute('data-tags')+' ').indexOf(' '+f+' ')>-1;t.hidden=!ok;if(ok)any=true});
      if($('soon'))$('soon').hidden=!!f;
      $('filtnone').hidden=any||!f;
      try{history.replaceState(null,'',f?'#'+f:location.pathname+location.search)}catch(e){}
    };
    chips.forEach(function(c){c.onclick=function(){apply(c.getAttribute('data-f'))}});
    var h=location.hash.slice(1);if(h&&[].some.call(chips,function(c){return c.getAttribute('data-f')===h}))apply(h);
  }

  /* ---------- torna su ---------- */
  var top=$('top');
  if(top){
    var tg=function(){top.hidden=window.scrollY<600};addEventListener('scroll',tg,{passive:true});tg();
    top.onclick=function(){window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
  }

  /* ---------- app installabile / offline ---------- */
  if('serviceWorker' in navigator&&C.sw&&location.protocol!=='file:'){addEventListener('load',function(){navigator.serviceWorker.register(C.sw).catch(function(){})})}
})();
