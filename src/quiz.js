(function(){
  var Z=window.QZ,el=document.getElementById('quiz'),i=0,a=[];
  if(!Z||!el)return;
  var MONTHS={mild:[4,5,9,10],summer:[6,7,8],winter:[12,1,2]};
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  // Quanto una citta' va d'accordo con ogni risposta: da 0 (per niente) a 3 (perfetta), nell'ordine delle domande.
  function marks(c,a){
    var z=c.z,m=MONTHS[a[6]];
    return [
      z.i[a[0]]||0,
      a[1]==='any'?0:(a[1]==='europe')===c.eu?3:0,
      z.c[a[2]]||0,
      a[3]==='calm'?{slow:3,mixed:1.5,lively:0}[z.p]:a[3]==='lively'?{slow:0,mixed:1.5,lively:3}[z.p]:{slow:1.5,mixed:3,lively:1.5}[z.p],
      a[4]==='cheap'?(z.b<=120?3:z.b<=160?1.5:0):a[4]==='mid'?(z.b<=180?3:1):(z.b>=170?3:2),
      a[5]==='short'?(c.eu?3:0):a[5]==='week'?3:(c.eu?1:3),
      m.reduce(function(s,x){return s+(z.m[x]||0)},0)/m.length,
      a[7]===z.s?3:a[7]==='small'&&z.s==='medium'?2:0
    ];
  }
  // Quello che si cerca conta di piu'; un weekend dall'altra parte del mondo quasi mai.
  var W=[3,1,1,1.5,1.5,2,1.5,1];
  function rank(a){
    var p=Z.cities.filter(function(c){return a[1]==='any'||c.eu===(a[1]==='europe')});
    return p.map(function(c){var k=marks(c,a);return{c:c,k:k,s:k.reduce(function(s,x,j){return s+x*W[j]},0)}}).sort(function(x,y){return y.s-x.s});
  }
  window.QZ.rank=rank;
  function draw(move){
    var n=Z.tag.length,h='',back=i?'<button type="button" class="ic" id="pv">'+esc(Z.t.prev)+'</button>':'';
    if(i<n){
      h='<p class="sub">'+(i+1)+' '+esc(Z.t.of)+' '+n+'</p><div class="pg"><i style="width:'+Math.round(i/n*100)+'%"></i></div><h2 tabindex="-1">'+esc(Z.q[i])+'</h2>';
      Z.o[i].forEach(function(o,j){h+='<button type="button" class="opt" data-j="'+j+'"'+(a[i]===Z.tag[i][j]?' aria-pressed="true"':'')+'>'+esc(o)+'</button>'});
      h+=back?'<div class="qnav">'+back+'</div>':'';
    }else{
      var f=rank(a),top=f[0],why=top.k.map(function(x,j){return x>=2.5&&a[j]!=='any'?'<span>'+(j===4?esc(Z.t.bud)+': ':'')+esc(Z.o[j][Z.tag[j].indexOf(a[j])])+'</span>':''}).join('');
      h='<h2 tabindex="-1">'+esc(Z.t.rec)+'</h2><div class="qtop">'+top.c.h+(why?'<p class="why">'+esc(Z.t.why)+'<br>'+why+'</p>':'')+'</div>'+
        '<h2>'+esc(Z.t.alt)+'</h2><div class="grid">'+f.slice(1,3).map(function(x){return x.c.h}).join('')+'</div>'+
        '<div class="qnav">'+back+'<button type="button" class="ic" id="rs">'+esc(Z.t.again)+'</button></div>';
    }
    el.innerHTML=h;
    Array.prototype.forEach.call(el.querySelectorAll('.opt'),function(b){b.onclick=function(){a[i]=Z.tag[i][+b.getAttribute('data-j')];i++;draw(true)}});
    var p=document.getElementById('pv'),r=document.getElementById('rs');
    if(p)p.onclick=function(){i--;draw(true)};
    if(r)r.onclick=function(){i=0;a=[];draw(true)};
    if(move){el.querySelector('h2').focus({preventScroll:true});var y=document.querySelector('main h1').getBoundingClientRect().top;if(y<0)window.scrollTo(0,0)}
  }
  draw();
})();
