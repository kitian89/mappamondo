(function(){
  var Z=window.QZ,el=document.getElementById('quiz'),i=0,a=[];
  if(!Z||!el)return;
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function draw(){
    var n=Z.tag.length,h='';
    if(i<n){
      h='<p class="sub">'+(i+1)+' '+esc(Z.t.of)+' '+n+'</p><div class="pg"><i style="width:'+Math.round(i/n*100)+'%"></i></div><h2>'+esc(Z.q[i])+'</h2>';
      Z.o[i].forEach(function(o,j){h+='<button class="opt" data-j="'+j+'">'+esc(o)+'</button>'});
      el.innerHTML=h;
      Array.prototype.forEach.call(el.querySelectorAll('.opt'),function(b){b.onclick=function(){a[i]=Z.tag[i][+b.getAttribute('data-j')];i++;draw()}});
      return;
    }
    var pool=Z.cities.map(function(c){return{c:c,s:a.filter(function(x){return c.g.indexOf(x)>-1}).length}});
    var f=a[1]==='europe'?pool.filter(function(x){return x.c.g.indexOf('far')<0}):a[1]==='far'?pool.filter(function(x){return x.c.g.indexOf('far')>-1}):pool;
    if(!f.length)f=pool;
    f.sort(function(x,y){return y.s-x.s});
    var top=f[0].c;
    h='<p class="sub">'+esc(Z.t.rec)+'</p><div class="box"><h2 style="margin-top:0">'+esc(top.n)+' · '+esc(top.co)+'</h2>'+(top.u?'<p>'+esc(top.d)+'</p><a class="btn" href="'+esc(top.u)+'">'+esc(Z.t.see)+'</a>':'<p class="note">'+esc(Z.t.noGuide)+'</p>')+'</div>';
    if(f.length>1){
      h+='<h2>'+esc(Z.t.alt)+'</h2><div class="grid">';
      f.slice(1,3).forEach(function(x){var c=x.c;h+=(c.u?'<a class="tile" href="'+esc(c.u)+'">':'<div class="tile" style="cursor:default">')+'<b>'+esc(c.n)+'</b><span>'+esc(c.co)+(c.u?'':' · '+esc(Z.t.soonShort))+'</span>'+(c.u?'</a>':'</div>')});
      h+='</div>';
    }
    h+='<p><button id="rs">'+esc(Z.t.again)+'</button></p>';
    el.innerHTML=h;
    document.getElementById('rs').onclick=function(){i=0;a=[];draw()};
  }
  draw();
})();
