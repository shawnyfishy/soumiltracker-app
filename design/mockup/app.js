'use strict';
/* The app: five views, the detail sheet and search. Shared pieces live in ui.js. */

/* ---------- facts, all times in Doha hours ---------- */
const t0=performance.now(),now=()=>D.now+(performance.now()-t0)/36e5,TODAY='2026-12-17';
const key=m=>m.split(' ')[0],ORDER=['Qatar','Dubai','Abu Dhabi','India','USA'],LANES=['India','Dubai','Abu Dhabi','Qatar','USA'];
const CITY={Qatar:['Doha',0],Dubai:['Dubai',1],'Abu Dhabi':['Abu Dhabi',1],India:['Mumbai',2.5],USA:['New York',-8]};
const NEXT={India:1,Dubai:1,'Abu Dhabi':1,Qatar:3,USA:1},WEEK={Qatar:'Sunday to Thursday'}; // 17 December is a Thursday, so Qatar reopens on Sunday
const IX=D.idx.map(i=>({...i,d:pct(i.p,i.v)})),MAIN=Object.fromEntries(ORDER.map(m=>[m,IX.find(i=>i.m===m)]));
const open=m=>now()>=MAIN[m].open&&now()<MAIN[m].close;
const back=n=>{const d=new Date(TODAY+'T12:00');d.setMonth(d.getMonth()-n);return d.toISOString().slice(0,10)};
const since=(ds,v,n)=>{const a=back(n);let k=Math.max(0,ds.findLastIndex(d=>d<=a));while(v[k]==null&&k<v.length-1)k++;return k};
const SH=D.shares.map(s=>{const c=D.cal[s.m],v=s.h.filter(x=>x!=null),mv=n=>pct(s.p,s.h[since(c,s.h,n)]);return{...s,id:s.s,d:pct(s.p,s.v),m1:mv(1),m3:mv(3),y1:mv(12),lo:Math.min(...v),hi:Math.max(...v),q$:s.p*RATE[s.c]}}),share=id=>SH.find(s=>s.id===id);
const DXB=D.dubai.map(a=>({...a,id:'Dubai:'+a.n,m:'Dubai',c:'AED'})),IND=D.india.map(a=>({...a,id:'India:'+a.n,m:'India',c:'INR'})),home=id=>DXB.concat(IND).find(a=>a.id===id);
// One month against the same month last year misleads: late sales are still being registered. Compare two full 12-month windows.
const mean=L=>L.reduce((a,r)=>a+r[1],0)/L.length,C0=D.city.at(-1),C12=mean(D.city.slice(-12)),CITYY=pct(C12,mean(D.city.slice(-24,-12)));

/* ---------- remembered choices ---------- */
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem('soumil.'+k))??d}catch{return d}},save=(k,v)=>{try{localStorage.setItem('soumil.'+k,JSON.stringify(v))}catch{}};
const stars=new Set(load('stars',['QNBK','EMAAR','RELIANCE','AAPL','NVDA']).filter(share));
const CMP=['#2a62d6','#e4571b','#b22a6b','#1a9f6e'];let cmp=[['QNBK',0],['EMAAR',1],['RELIANCE',2]];

/* ---------- small templates ---------- */
const star=s=>`<button type="button" class="star" data-star="${esc(s.id)}" aria-pressed="${stars.has(s.id)}" aria-label="Star ${esc(s.n)}">${STAR}</button>`;
const add=s=>`<button type="button" class="add" data-cmp="${esc(s.id)}" aria-pressed="${cmp.some(c=>c[0]===s.id)}" aria-label="Compare ${esc(s.n)}">${PLUS}</button>`;
const mover=s=>`<button type="button" class="row" data-open="${esc(s.id)}">${dot(s.h)}<span><b>${esc(s.n)}</b><small>${esc(s.m)}</small></span><span>${money(s.p,s.c)}<br><small class="${dir(s.d)}">${chg(s.d)}</small></span></button>`;
const tile=s=>{const p=path(thin(s.h,60),240,110,8);return`<button type="button" class="tile t-${key(s.m)}" data-open="${esc(s.id)}"><svg viewBox="0 0 240 110" preserveAspectRatio="none" aria-hidden="true"><path d="${p}L240 110L0 110Z" fill="currentColor" opacity=".14"/><path d="${p}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg><span class="a">${esc(s.n)}<small>${esc(s.m)}</small></span><span class="n">${money(s.p,s.c)}</span><span class="d">${chg(s.d)} today</span></button>`};
const when=m=>{const i=MAIN[m];return open(m)?['closes',i.close]:now()<i.open?['opens',i.open]:['opens',i.open+24*NEXT[m]]};
const dayname=h=>{const d=Math.floor(h/24);return h===24?'tonight':d<1?'today':d===1?'tomorrow':new Date(MS(TODAY)+d*864e5).toLocaleDateString('en-GB',{weekday:'long'})};
const flip=m=>`<div class="flip" data-flip="${esc(m)}">${['days','hours','min','sec'].map(u=>`<span><b>00</b>${u}</span>`).join('')}</div>`;
const heat=c=>{const k=clamp(c/4,-1,1);return`rgb(${mixc(hex('#efeeeb'),hex(k>0?'#86d3a8':'#f2a48f'),Math.abs(k)**.75)})`};
const split=L=>{const r=L.filter(s=>dir(s.d)==='up').length,f=L.filter(s=>dir(s.d)==='down').length,u=L.length-r-f;return`<div class="split" aria-hidden="true">${r?`<i style="flex:${r};background:#3fa877"></i>`:''}${u?`<i style="flex:${u};background:#cfceca"></i>`:''}${f?`<i style="flex:${f};background:#e0684b"></i>`:''}</div><p class="splitkey"><span class="up">${r} rose</span><span>${u} unchanged</span><span class="down">${f} fell</span></p>`};
const join=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0];
const N=n=>n.toLocaleString('en-US');

/* ---------- the sentence: fixed rules, never written by AI ---------- */
function headline(){
  const w=x=>Math.abs(x)<.05?'flat':x>0?'closed higher':'closed lower',c=m=>w(MAIN[m].d),g={};
  for(const[n,v]of[['Qatar',c('Qatar')],...(c('Dubai')===c('Abu Dhabi')?[['the UAE',c('Dubai')]]:[['Dubai',c('Dubai')],['Abu Dhabi',c('Abu Dhabi')]]),['India',c('India')]])(g[v]??=[]).push(n);
  const s=Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([v,n])=>join(n)+' '+(v==='flat'?(n.length>1?'were flat':'was flat'):v)).join(', ');
  return s[0].toUpperCase()+s.slice(1)+'.';
}

/* ---------- one sortable table for shares and areas ---------- */
function table(host,o){
  let sort=o.sort,desc=o.desc??true,all=!o.limit,rows=o.rows;
  const body=()=>{const c=o.cols.find(c=>c.k===sort),L=[...rows].sort((a,b)=>{const x=c.v(a),y=c.v(b);return x==null?1:y==null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*(desc?-1:1)}),S=all?L:L.slice(0,o.limit);
    $('tbody',host).innerHTML=S.map(r=>`<tr data-open="${esc(r.id)}">${o.cols.map(c=>`<td${c.c?` class="${c.c}"`:''}>${c.h(r)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${o.cols.length}" class="none">${o.empty||'Nothing here yet.'}</td></tr>`;
    $$('th',host).forEach((th,i)=>{const k=o.cols[i];k.k===sort?th.setAttribute('aria-sort',desc?'descending':'ascending'):th.removeAttribute('aria-sort')});
    $('.more',host).hidden=all||L.length<=o.limit;$('.more button',host).textContent=`Show all ${L.length}`};
  host.innerHTML=`<div class="tw"><table><thead><tr>${o.cols.map(c=>`<th scope="col"${c.c?` class="${c.c}"`:''}>${c.v?`<button type="button" data-k="${c.k}">${c.t}</button>`:`<span class="sr">${c.t}</span>`}</th>`).join('')}</tr></thead><tbody></tbody></table></div><div class="more"><button type="button" class="pill xs"></button></div>`;
  host.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b){const k=b.dataset.k;if(sort===k)desc=!desc;else{sort=k;desc=typeof o.cols.find(c=>c.k===k).v(rows[0]||o.rows[0])!=='string'}body()}else if(e.target.closest('.more button')){all=true;body()}});
  body();return{rows:r=>{rows=r;body()},body};
}
let riyals=false;
const shareCols=()=>[
  {k:'n',t:'Company',v:s=>s.n,h:s=>`<div class="who">${star(s)}<span><button type="button" class="nm" data-open="${esc(s.id)}">${esc(s.n)}</button><small>${esc(s.s)}, ${esc(s.m)}</small></span></div>`},
  {k:'z',t:'Past year',c:'p2',h:s=>spark(s.h)},
  {k:'p',t:'Price',v:s=>s.q$,h:s=>riyals?money(s.q$,'QAR'):money(s.p,s.c)},
  {k:'d',t:'Today',v:s=>s.d,h:s=>col(s.d)},
  {k:'m1',t:'1 month',c:'p1',v:s=>s.m1,h:s=>col(s.m1,1)},
  {k:'m3',t:'3 months',c:'p3',v:s=>s.m3,h:s=>col(s.m3,1)},
  {k:'y1',t:'1 year',c:'p2',v:s=>s.y1,h:s=>col(s.y1,1)},
  {k:'r',t:'Year low to high',c:'p3',v:s=>(s.p-s.lo)/(s.hi-s.lo),h:s=>`<span class="rng" title="${esc(money(s.lo,s.c)+' to '+money(s.hi,s.c))}"><i style="left:${((s.p-s.lo)/(s.hi-s.lo)*100).toFixed(1)}%"></i></span>`},
  {k:'q',t:'Traded',c:'p3',v:s=>s.q*s.q$,h:s=>big(s.q)},
  {k:'x',t:'Compare',c:'p1 px',h:add}];

/* ================= TODAY ================= */
const SKY=[[6,'#b9b6dd','#ecc3c6','#ffe0c0'],[7.5,'#d3e5f7','#e6e8f3','#fbe8da'],[10,'#e2f0fb','#bcdcf4','#a9d0ef'],[14,'#d9eaf9','#bbd9f2','#b9d2ee'],[16,'#d0d6ef','#d9c8e2','#f5d0c2'],[16.785,'#bba7d6','#ebb4c0','#ffd2ad'],[17.4,'#ab9ad0','#dda8be','#f8c3a4'],[17.95,'#2c2e66','#4b3d7d','#83588c'],[19.3,'#171b47','#2b2d66','#4d4283'],[21,'#0f1236','#1c1f50','#33306b'],[24,'#0b0d2a','#151741','#28275a']].map(r=>[r[0],...r.slice(1).map(hex)]);
const skyAt=t=>{let i=SKY.findLastIndex(r=>r[0]<=t);i=clamp(i,0,SKY.length-2);const a=SKY[i],b=SKY[i+1],f=clamp((t-a[0])/(b[0]-a[0]),0,1);return[1,2,3].map(k=>mixc(a[k],b[k],f))};
let swept=false;
const Today={
  html(){
    const u=MAIN.USA,S=[...SH].sort((a,b)=>b.d-a.d),soon=ORDER.map(m=>[m,...when(m)]).sort((a,b)=>a[2]-b[2]);
    return`<h1 class="bi">${esc(headline())}</h1><p class="lede bi" style="--i:1">${open('USA')?`Wall Street is still trading, ${u.d>0?'up':'down'} ${num(Math.abs(u.d))}% so far.`:''} Drag through the day to see how it went.</p>
    <section class="day bi" id="day" style="--i:2" aria-label="The trading day"><div class="sun"></div><div class="moon"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M15.500 2.200A10 10 0 1 0 21.800 15 8 8 0 0 1 15.500 2.200z"/></svg></div><svg aria-hidden="true"></svg>
      ${LANES.map((m,i)=>`<div class="lane" data-i="${i}"><button type="button" data-go="#/markets/${encodeURIComponent(m)}">${flag(m)}<span><b>${m}</b><small>${MAIN[m].n}</small></span></button><div class="v"></div></div>`).join('')}
      <div class="dayhead"><div><strong></strong><p>Thursday 17 December, Doha</p></div><div><button type="button" class="pill xs" id="play">Play the day</button></div></div>
      <div class="head2"><div class="pill" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="360"></div></div></section>
    <p class="note under">The dashed line is the previous close. Each line has its own scale, so compare the percentages, not the heights. Abu Dhabi prices before 11:00 are missing from the free feed.</p>
    <section class="block rise"><div class="bar2"><h2>Starred</h2><p class="note">Tap the star on any share to keep it here. <a href="#/shares">See all ${SH.length}</a></p></div><div class="tiles" id="stars"></div></section>
    <section class="block two"><div class="card rise"><h3>Biggest moves</h3><p class="sub">Out of ${SH.length} shares followed today</p><div class="rows"><div><h4>Up most</h4>${S.slice(0,4).map(mover).join('')}</div><div><h4>Down most</h4>${S.slice(-4).reverse().map(mover).join('')}</div></div></div>
      <div class="card rise"><h3>${esc(soon[0][0])} ${soon[0][1]} in</h3>${flip(soon[0][0])}${soon.slice(1).map(([m,w,h])=>`<div class="ev"><span>${flag(m)}${m} ${w}</span><span>${dayname(h)} ${clock(h)}</span></div>`).join('')}<p class="src">Doha time. Qatar may stay shut on Sunday for National Day, if the exchange says so.</p></div></section>
    <section class="block rise"><div class="bar2"><h2>Every share today</h2><p class="note">Green rose, red fell. The stronger the colour, the bigger the move.</p></div><div class="heat">${['Qatar','Dubai','India','USA'].map(m=>{const L=SH.filter(s=>s.m===m).sort((a,b)=>b.d-a.d);return`<div><h3>${flag(m)}${m}<small>${L.filter(s=>dir(s.d)==='up').length} of ${L.length} rose</small></h3><div class="cells">${L.map(s=>`<button type="button" class="cell" data-open="${esc(s.id)}" style="background:${heat(s.d)}"><span>${esc(s.n)}</span><b>${s.d>0?'+':''}${num(s.d)}%</b></button>`).join('')}</div></div>`}).join('')}</div></section>
    <section class="block three"><div class="card rise"><h3>The time there</h3><p class="sub">Dark dials mean it is night</p><div class="clocks">${['Qatar','Dubai','India','USA'].map(m=>face(...CITY[m],now())).join('')}</div></div>
      <div class="card rise"><h3>Riyals into other money</h3><p class="sub">Rates from 17 December</p><label class="conv"><span>QAR</span><span class="sr">Amount in riyals</span><input id="amt" inputmode="decimal" value="1,000" autocomplete="off"></label><dl class="kv" id="conv"></dl></div>
      <a class="card rise link0" href="#/property"><h3>Dubai homes</h3><p class="sub">Average middle price per sq ft, 12 months to November</p><p class="res">AED ${N(Math.round(C12))} <small>${col(CITYY,1)} on the 12 before</small></p><div class="plot mini" id="homes" aria-hidden="true"><svg></svg><div class="tip"></div></div></a></section>`;
  },
  mount(){
    this.stars();dayPanel();
    const conv=()=>{const v=parseFloat($('#amt').value.replace(/[^\d.]/g,''))||0;$('#conv').innerHTML=[['Indian rupees','INR'],['UAE dirhams','AED'],['US dollars','USD']].map(([n,c])=>`<div><dt>${n}</dt><dd>${SYM[c]}${(v/RATE[c]).toLocaleString(c==='INR'?'en-IN':'en-US',{maximumFractionDigits:2,minimumFractionDigits:2})}</dd></div>`).join('')};
    $('#amt').addEventListener('input',conv);$('#amt').addEventListener('blur',e=>{const v=parseFloat(e.target.value.replace(/[^\d.]/g,''))||0;e.target.value=N(v)});conv();this.size();
  },
  stars(){const el=$('#stars');if(el)el.innerHTML=[...stars].map(share).map(tile).join('')||'<p class="note">No starred shares yet.</p>'},
  size(){const L=D.city.slice(-36);chart($('#homes'),{x:L.map(r=>MS(r[0])),lines:[{v:L.map(r=>r[1])}],fy:v=>'AED '+N(v),fx:t=>day(t,{month:'long',year:'numeric'}),ticks:dateTicks(L.map(r=>MS(r[0])),3),area:true});drawDay?.()},
  leave(){stopDay?.()}
};

let drawDay=null,stopDay=null;
function dayPanel(){
  const el=$('#day'),svg=$(':scope>svg',el),sun=$('.sun',el),moon=$('.moon',el),big=$('.dayhead strong',el),knob=$('.head2 .pill',el),lanes=$$('.lane',el),play=$('#play'),end=()=>Math.min(24,D.now);
  let g={},t=end(),run=0,fail=0;
  const lane=LANES.map(m=>{const i=MAIN[m],v=i.day.v.map(x=>pct(x,i.v));return{i,v,lim:Math.max(.5,...v.map(Math.abs))}});
  const X=h=>g.a+(h-6)/18*(g.b-g.a);
  function draw(){
    const W=el.clientWidth;if(!W)return;const ph=W<700,top=ph?150:132,LH=ph?100:82,H=top+LH*5+42;g=ph?{a:20,b:W-20}:{a:236,b:W-206};Object.assign(g,{W,H,top,LH,ph});el.style.height=H+'px';
    let s=`<defs><clipPath id="past"><rect x="0" y="0" width="0" height="${H}"/></clipPath></defs><g class="stars" fill="#fff">${[...Array(54)].map((_,k)=>`<circle cx="${((k*7919)%997/997*W).toFixed(0)}" cy="${((k*104729)%991/991*H*.72).toFixed(0)}" r="${(.5+(k*31%10)/11).toFixed(2)}" opacity="${(.25+(k*17%10)/16).toFixed(2)}"/>`).join('')}</g>`;
    lanes.forEach((l,k)=>{const y0=top+k*LH,{i,v,lim}=lane[k],mid=y0+(ph?LH*.72:LH/2),amp=ph?17:LH*.33,y=q=>mid-q/lim*amp,d='M'+v.map((q,n)=>X(i.day.t[n]).toFixed(1)+' '+y(q).toFixed(1)).join('L');
      Object.assign(lane[k],{y});l.style.top=y0+(ph?4:0)+'px';l.style.height=(ph?44:LH)+'px';
      if(k)s+=`<path d="M${ph?20:32} ${y0}H${W-(ph?20:32)}" stroke="currentColor" stroke-opacity=".13"/>`;
      s+=`<rect x="${X(i.open)}" y="${mid-amp-5}" width="${X(i.close)-X(i.open)}" height="${amp*2+10}" rx="12" fill="currentColor" fill-opacity=".075"/><path d="M${X(i.open)+8} ${mid}H${X(i.close)-8}" stroke="currentColor" stroke-opacity=".5" stroke-dasharray="2 5"/><path d="${d}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2" stroke-linejoin="round"/><path clip-path="url(#past)" d="${d}" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linejoin="round" stroke-linecap="round"/><circle class="dt" r="5" fill="currentColor"/>`});
    for(let h=6;h<=24;h+=ph?6:3)s+=`<text x="${X(h)}" y="${H-15}" text-anchor="${ph&&h===6?'start':ph&&h===24?'end':'middle'}" font-size="13" fill="currentColor" opacity=".8">${clock(h)}</text>`;
    s+=`<path class="nl" stroke="currentColor" stroke-opacity=".75" d="${ph?lane.map((_,k)=>{const m=top+k*LH+LH*.72;return`M0 ${m-22}V${m+22}`}).join(''):`M0 ${top-18}V${H-38}`}"/>`;
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;knob.style.top=top-46+'px';set(t);
  }
  function set(h){
    t=clamp(h,6,end());const x=X(t),c=skyAt(t),L=c.map(lum),w=Math.min(...L.map(l=>1.05/(l+.05))),dk=Math.min(...L.map(l=>(l+.05)/(lum([24,28,58])+.05)));
    c.forEach((v,i)=>el.style.setProperty('--s'+i,`rgb(${v})`));el.style.setProperty('--on',w>dk?'#fff':'#181c3a');
    const f=(t-6.2)/(16.785-6.2),night=clamp((t-17.3)/1.2,0,1);sun.style.transform=`translate(${x.toFixed(1)}px,${(g.H*(.78-.62*Math.sin(Math.PI*clamp(f,0,1)))).toFixed(1)}px)`;sun.style.opacity=clamp(1-Math.max(0,f-1)*9,0,1);
    moon.style.opacity=night;$('.stars',svg).setAttribute('opacity',night.toFixed(2));
    $('#past rect',svg).setAttribute('width',x.toFixed(1));$('.nl',svg).setAttribute('transform',`translate(${x.toFixed(1)} 0)`);knob.style.left=clamp(x,g.ph?48:40,g.W-48)+'px';
    const s=clock(t);if(knob.textContent!==s){knob.textContent=s;big.textContent=s;const m=Math.round(t*60);knob.setAttribute('aria-valuenow',m);knob.setAttribute('aria-valuemax',Math.round(end()*60));knob.setAttribute('aria-valuetext',s)}
    $$('.dt',svg).forEach((q,k)=>{const{i,v,y}=lane[k],n=i.day.t.findLastIndex(z=>z<=t+1e-6),live=t>=i.open&&t<i.close,fin=t>=i.close||t>=D.now-.01&&n>=0,o=$('.v',lanes[k]);let h;
      if(n<0||t<i.open){q.setAttribute('visibility','hidden');h=t<i.open?`<small>opens ${clock(i.open)}</small>`:'<small>waiting for a price</small>'}
      else{const p=fin?i.p:i.day.v[n],d=fin?i.d:v[n];q.setAttribute('visibility','visible');q.setAttribute('cx',X(i.day.t[n]));q.setAttribute('cy',y(v[n]));h=`${live?'<i class="on"></i>':''}${num(p)}<br><small>${chg(d)}${live?'':' at close'}</small>`}
      if(o.innerHTML!==h&&o.dataset.h!==h){o.dataset.h=h;o.innerHTML=h}});
  }
  const stop=()=>{cancelAnimationFrame(run);clearTimeout(fail);run=0;say(play,'Play the day')};
  const go=(from,ms)=>{stop();say(play,'Pause');const s=performance.now(),z=end();const f=n=>{const p=clamp((n-s)/ms,0,1),e=p<.5?2*p*p:1-(-2*p+2)**2/2;set(mix(from,z,e));if(p<1)run=requestAnimationFrame(f);else stop()};run=requestAnimationFrame(f);fail=setTimeout(()=>{stop();set(z)},ms+900)};
  const ease=spring({t},a=>{if(g.W)set(a.t)},150,26),to=h=>{stop();ease.at.t=t;ease.go({t:clamp(h,6,end())})};
  const at=e=>6+(e.clientX-el.getBoundingClientRect().left-g.a)/(g.b-g.a)*18;let held=false,far=0,x0=0;
  el.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;held=true;far=0;x0=e.clientX;stop();if(e.pointerType==='mouse'||e.target===knob){el.setPointerCapture(e.pointerId);to(at(e))}});
  el.addEventListener('pointermove',e=>{if(!held)return;far=Math.abs(e.clientX-x0);if(far>3){springs.delete(ease);ease.v.t=0;set(at(e))}});
  const up=e=>{if(!held)return;held=false;if(far<=3&&e.type==='pointerup')to(at(e))};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  knob.addEventListener('keydown',e=>{const k={ArrowLeft:-.25,ArrowDown:-.25,ArrowRight:.25,ArrowUp:.25,PageDown:-1,PageUp:1}[e.key];if(k||e.key==='Home'||e.key==='End'){e.preventDefault();to(e.key==='Home'?6:e.key==='End'?24:ease.to.t+k)}});
  play.addEventListener('click',()=>run?stop():go(t>end()-.2?6:t,6200));
  drawDay=draw;stopDay=()=>{stop();springs.delete(ease);drawDay=null};say(play,'Play the day');draw();
  if(!swept&&!CALM&&!document.hidden){swept=true;set(6);setTimeout(()=>drawDay===draw&&go(6,3800),520)}
}

/* ================= MARKETS ================= */
let mk='Qatar',mrange='1D',mix2=0;
const Markets={
  html(arg){if(ORDER.includes(arg))mk=arg;return`<div class="reel bi" id="reel" role="group" aria-label="Choose a market"><span class="pill" aria-hidden="true"></span></div><div id="mkt"></div>`},
  mount(){reel($('#reel'),ORDER,ORDER.indexOf(mk),n=>{mk=n;mix2=0;history.replaceState(null,'','#/markets/'+encodeURIComponent(n));this.show()});mix2=0;this.show()},
  show(){
    const i=MAIN[mk],o=open(mk),L=SH.filter(s=>s.m===mk),pair=IX.filter(x=>x.m===mk),[w,h]=when(mk),flat=Math.abs(i.d)<.05;
    $('#mkt').innerHTML=`<h1 class="bi">${mk==='USA'?'The USA':mk} ${flat?(o?'is flat today':'closed flat'):o?`is ${i.d>0?'up':'down'} ${num(Math.abs(i.d))}%`:`closed ${num(Math.abs(i.d))}% ${i.d>0?'higher':'lower'}`}.</h1><p class="lede bi" style="--i:1">Trades ${clock(i.open)} to ${i.close===24?'midnight':clock(i.close)} in Doha, ${WEEK[mk]||'Monday to Friday'}. ${o?'Closes':'Opens'} ${dayname(h)} at ${i.close===24&&o?'midnight':clock(h)}.</p>
    <section class="stage t-${key(mk)}${mk==='Qatar'?' tee':''} bi" style="--i:2;margin-top:40px">${mk==='Qatar'?teeth:''}<div><div class="k" id="mk-k"></div><div class="big" id="mk-p"></div><p id="mk-d"></p>${plot('mk-plot',i.n+' chart.')}</div><dl class="glass kv" id="mk-kv"></dl></section>
    <section class="block three"><div class="card rise"><h3>${o?'Closes':'Opens'} in</h3>${flip(mk)}<p class="sub">${dayname(h)[0].toUpperCase()+dayname(h).slice(1)}, ${h===24?'midnight':clock(h)} Doha time${mk==='Qatar'?', unless National Day moves it':''}</p></div>
      <div class="card rise"><h3>${mk==='Qatar'?'Doha and its neighbours':'Doha and '+CITY[mk][0]}</h3><div class="clocks ${mk==="Qatar"?"c3":"c2"}">${(mk==='Qatar'?['Qatar','Dubai','India']:['Qatar',mk]).map(m=>face(...CITY[m],now())).join('')}</div></div>
      <div class="card rise"><h3>${L.length?`${L.length} shares followed`:'Shares'}</h3>${L.length?split(L)+[[...L].sort((a,b)=>b.d-a.d)[0],[...L].sort((a,b)=>a.d-b.d)[0]].map(mover).join(''):'<p class="sub">Abu Dhabi share prices need a free sign-up with the exchange. Until that is approved, this page follows the index only.</p>'}</div></section>
    ${L.length?`<section class="block"><div class="bar2 rise"><h2>${mk==='USA'?'American':mk==='India'?'Indian':mk} shares</h2><p class="note">Tap a heading to sort, tap a share to open it</p></div><div id="mk-t"></div></section>`:''}`;
    this.stage();if(L.length)tables.push(table($('#mk-t'),{rows:L,cols:shareCols(),sort:'d'}));reveal();beat();
  },
  stage(){
    const pair=IX.filter(x=>x.m===mk),i=pair[mix2],R=i.h?[['1D','Today'],['1M','1 month'],['3M','3 months'],['1Y','1 year']]:[];if(!i.h)mrange='1D';
    $('#mk-k').innerHTML=(pair.length>1?seg('mk-i',pair.map((x,k)=>[String(k),x.n]),String(mix2)):`<span>${i.n}</span>`)+(R.length?seg('mk-r',R,mrange):'');
    wire('mk-i',k=>{mix2=+k;this.fill()});wire('mk-r',r=>{mrange=r;this.draw()});this.fill();
  },
  fill(){
    const i=IX.filter(x=>x.m===mk)[mix2],hi=i.h&&Math.max(...i.h.v),lo=i.h&&Math.min(...i.h.v),mv=n=>pct(i.p,i.h.v[since(i.h.d,i.h.v,n)]);say($('#mk-p'),num(i.p));$('#mk-d').innerHTML=`${chg(i.d)} ${open(mk)?'so far today':'at the close'}, ${num(Math.abs(i.p-i.v))} points`;
    $('#mk-kv').innerHTML=[[mk==='Abu Dhabi'?'First price we have':'Open',num(i.day.o)],['High',num(i.day.h)],['Low',num(i.day.l)],['Previous close',num(i.v)],...(i.h?[['1 month',chg(mv(1),1)],['1 year',chg(mv(12),1)],['Highest close, 1 year',num(hi)],['Lowest close, 1 year',num(lo)]]:[['History','Starts on launch day']])].map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');this.draw();
  },
  draw(){
    const el=$('#mk-plot');if(!el)return;const i=IX.filter(x=>x.m===mk)[mix2];el.setAttribute('aria-label',`${i.n} chart. Use the arrow keys to read values.`);
    if(mrange==='1D')return chart(el,{x:i.day.t,from:i.open,to:i.close,lines:[{v:i.day.v}],base:i.v,fy:v=>num(v),fx:t=>clock(t)+' Doha',ticks:hourTicks(i.open,i.close),area:true});
    const k=since(i.h.d,i.h.v,{'1M':1,'3M':3,'1Y':12}[mrange]),X=i.h.d.slice(k).map(MS);chart(el,{x:X,lines:[{v:i.h.v.slice(k)}],fy:v=>num(v),fx:t=>day(t),ticks:dateTicks(X),area:true});
  },
  size(){this.draw();reelSize?.()},leave(){reelSize=null}
};

/* labels on the front of a drum you can spin */
let reelSize=null;
function reel(el,names,start,pick){
  const n=names.length,T=n*3,lens=$('.pill',el),md=(a,b)=>((a%b)+b)%b;let pos=start,cur=start,W=[],d=null;
  const items=[...Array(T)].map((_,k)=>{const b=document.createElement('button');b.type='button';b.innerHTML=flag(names[k%n])+esc(names[k%n]);b.dataset.k=k;el.append(b);return b});
  const w=k=>W[md(k,T)]||120,glass=spring({w:180},a=>lens.style.width=a.w.toFixed(1)+'px',300,28);
  const draw=()=>{const r=Math.min(innerWidth*.92,1200)/2.05,gap=innerWidth<600?34:50,base=Math.round(pos),arc={[base]:0},f=pos-base,sh=f*(w(base)/2+w(base+(f>=0?1:-1))/2+gap);
    for(let k=1;k<=7;k++){arc[base+k]=arc[base+k-1]+w(base+k-1)/2+w(base+k)/2+gap;arc[base-k]=arc[base-k+1]-w(base-k+1)/2-w(base-k)/2-gap}
    for(let k=base-7;k<=base+7;k++){const b=items[md(k,T)],a=(arc[k]-sh)/r,hid=Math.abs(a)>1.45;b.style.visibility=hid?'hidden':'visible';if(hid)continue;const c=Math.cos(a);b.style.transform=`translate(-50%,0) translateX(${(Math.sin(a)*r).toFixed(1)}px) perspective(900px) rotateY(${(a*57.3).toFixed(2)}deg) scale(${(.72+.28*c).toFixed(3)})`;b.style.opacity=(clamp((c-.12)*1.25,0,1)*(k===base?1:.75)).toFixed(2);b.tabIndex=k===base?0:-1;b.setAttribute('aria-pressed',k===base)}};
  const s=spring({p:start},a=>{pos=a.p;draw()},170,24),note=b=>{glass.go({w:w(b)+58});if(md(b,n)!==cur){cur=md(b,n);clearTimeout(note.t);note.t=setTimeout(()=>el.isConnected&&pick(names[cur]),90)}},to=p=>{p=Math.round(p);s.go({p});note(p)};
  el.addEventListener('pointerdown',e=>{d={x:e.clientX,p:s.at.p,l:e.clientX,t:e.timeStamp,v:0,far:0};springs.delete(s);s.v.p=0;el.setPointerCapture(e.pointerId)});
  el.addEventListener('pointermove',e=>{if(!d)return;const dx=e.clientX-d.x,dt=Math.max(1,e.timeStamp-d.t);d.far=Math.max(d.far,Math.abs(dx));d.v=.6*d.v+.4*(e.clientX-d.l)/dt;d.l=e.clientX;d.t=e.timeStamp;pos=s.at.p=s.to.p=d.p-dx/165;draw();glass.go({w:w(Math.round(pos))+58})});
  el.addEventListener('pointerup',e=>{if(!d)return;const q=d;d=null;if(q.far<6){const hit=document.elementsFromPoint(e.clientX,e.clientY).find(x=>x.dataset?.k&&el.contains(x));let k=hit?+hit.dataset.k-Math.round(pos):0;k=md(k,T);if(k>T/2)k-=T;return to(pos+k)}to(pos-q.v*1.1)});
  el.addEventListener('pointercancel',()=>{d=null;to(pos)});
  el.addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k){e.preventDefault();const p=Math.round(s.to.p)+k;to(p);items[md(p,T)].tabIndex=0;items[md(p,T)].focus({preventScroll:true})}});
  reelSize=()=>{W=items.map(b=>b.offsetWidth);glass.go({w:w(Math.round(s.to.p))+58},true);draw()};reelSize();document.fonts?.ready.then(()=>reelSize?.());
}

/* ================= SHARES ================= */
let smarket='All',srange='1Y';
const Shares={
  html(){const r=SH.filter(s=>dir(s.d)==='up').length;return`<h1 class="bi">${r} of your ${SH.length} shares rose today.</h1><p class="lede bi" style="--i:1">Put up to four side by side, or open any share for its full history.</p>
    <section class="card bi" style="--i:2;margin-top:40px"><div class="k2"><div><h3>Side by side</h3><p class="sub">Change since the start of the period, so different currencies can share one chart</p></div>${seg('cr',[['1M','1 month'],['3M','3 months'],['1Y','1 year']],srange)}</div><div class="chips" id="chips"></div>${plot('cplot','Shares compared.')}</section>
    <section class="block"><div class="bar2 rise"><h2>All shares</h2><div class="tools">${seg('sm',[['All'],['Starred'],['Qatar'],['Dubai'],['India'],['USA']],smarket,'scroll wide')}${seg('sc',[['own','Own currency'],['QAR','In riyals']],riyals?'QAR':'own')}</div></div><div id="st"></div></section>`},
  mount(){wire('cr',r=>{srange=r;this.cmp()});wire('sc',c=>{riyals=c==='QAR';this.t.body()});wire('sm',m=>{smarket=m;this.t.rows(this.rows())});
    this.t=table($('#st'),{rows:this.rows(),cols:shareCols(),sort:'d',limit:25,empty:'No starred shares yet. Tap a star to add one.'});tables.push(this.t);this.cmp()},
  rows(){return SH.filter(s=>smarket==='All'||(smarket==='Starred'?stars.has(s.id):s.m===smarket))},
  cmp(){
    const el=$('#cplot');if(!el)return;const a=back({'1M':1,'3M':3,'1Y':12}[srange]),L=cmp.map(([id,k])=>[share(id),CMP[k]]);
    const days=[...new Set(L.flatMap(([s])=>D.cal[s.m]))].filter(d=>d>=a).sort(),lines=L.map(([s,color])=>{const c=D.cal[s.m],b=s.h[since(c,s.h,{'1M':1,'3M':3,'1Y':12}[srange])],at=new Map(c.map((d,i)=>[d,s.h[i]]));let q=b;return{name:s.n,color,v:days.map(d=>{q=at.get(d)??q;return pct(q,b)})}});
    $('#chips').innerHTML=L.map(([s,c],i)=>`<span class="chip"><i style="background:${c}"></i>${esc(s.n)} ${col(lines[i].v.at(-1),1)}<button type="button" data-cmp="${esc(s.id)}" aria-label="Remove ${esc(s.n)}">${CROSS}</button></span>`).join('')+(L.length<4?`<button type="button" class="chip plus" data-find="cmp">${PLUS}Add a share</button>`:'<span class="note">Four is the most. Remove one to add another.</span>');
    if(!L.length){$('svg',el).innerHTML='';return}
    const X=days.map(MS),sg=v=>(v>0?'+':'')+num(v,1)+'%';chart(el,{x:X,lines,base:0,fy:sg,fa:v=>(v>0?'+':'')+Math.round(v*10)/10+'%',fx:t=>day(t),ticks:dateTicks(X)});
  },
  size(){this.cmp()}
};

/* ================= PROPERTY ================= */
let place='Dubai',budget=load('budget',1500000),bedn='1 bed';
const LO=Math.log(2e5),HI=Math.log(2e7),toB=v=>{const b=Math.exp(LO+(HI-LO)*v/1000),r=10**Math.max(3,Math.floor(Math.log10(b))-1)*(b<1e6?1:.5);return Math.round(b/r)*r};
const Property={
  html(){return`<div class="mid bi">${seg('pl',[['Dubai'],['India'],['Abu Dhabi']],place)}</div><div id="prop"></div>`},
  mount(){wire('pl',p=>{place=p;history.replaceState(null,'','#/property/'+encodeURIComponent(p));this.show()});this.show()},
  budget(c,txt){return`<section class="card bi" style="--i:2;margin-top:40px"><div class="budget"><div><h3>What your money buys</h3><strong id="b-q"></strong><p class="sub" id="b-l"></p></div><label><span class="sr">Budget in riyals</span><input type="range" id="b-r" min="0" max="1000" value="${Math.round((Math.log(budget)-LO)/(HI-LO)*1000)}"></label></div>${txt}</section>`},
  show(){
    const el=$('#prop');this.t=null;
    if(place==='Dubai'){
      const up=DXB.filter(a=>a.y>0).length,old=D.city[0];
      el.innerHTML=`<h1 class="bi">Dubai homes cost about ${Math.round(Math.abs(CITYY))}% ${CITYY<0?'less':'more'} than the year before.</h1><p class="lede bi" style="--i:1">The middle price averaged AED ${N(Math.round(C12))} per sq ft over the 12 months to November 2026. November alone is at AED ${N(Math.round(C0[1]))}, with late sales still being registered.</p>
      ${this.budget('AED',`<div class="beds" id="beds" role="group" aria-label="Home size"></div><div class="reach" id="reach"></div>`)}
      <section class="block card rise"><div class="k2"><div><h3>Ten years of prices</h3><p class="sub">AED per sq ft. The line is the middle sale, the band holds the middle half of all sales.</p></div><p class="res r0">${chg(pct(C0[1],old[1]),0)} <small>since ${day(old[0],{month:'long',year:'numeric'})}</small></p></div>${plot('p-long','Dubai price per sq ft since 2016.')}</section>
      <section class="block rise"><div class="bar2"><h2>Where prices rose and fell</h2><p class="note">${up} of ${DXB.filter(a=>a.y!=null).length} areas cost more than in the 12 months before. A bigger dot means more homes sold.</p></div><div class="scat" id="scat"></div></section>
      <section class="block"><div class="bar2 rise"><h2>Every area</h2><p class="note">12 months to November 2026. Rent return compares homes of the same size, so it won’t match rent divided by price.</p></div><div id="pt"></div></section>`;
      tables.push(this.t=table($('#pt'),{rows:DXB,sort:'k',limit:20,cols:[
        {k:'n',t:'Area',v:a=>a.n,h:a=>`<div class="who"><button type="button" class="nm" data-open="${esc(a.id)}">${esc(a.n)}</button></div>`},{k:'z',t:'Three years',c:'p3',h:a=>spark(a.h.map(p=>p[1]))},{k:'p',t:'Per sq ft',v:a=>a.p,h:a=>whole(a.p,'AED')},{k:'y',t:'In a year',v:a=>a.y,h:a=>col(a.y,1)},{k:'price',t:'Middle price',c:'p1',v:a=>a.price,h:a=>whole(a.price,'AED')},{k:'rent',t:'Yearly rent',c:'p2',v:a=>a.rent,h:a=>whole(a.rent,'AED')},{k:'yl',t:'Rent return',c:'p2',v:a=>a.yl,h:a=>a.yl==null?'–':num(a.yl,1)+'%'},{k:'off',t:'Sold off-plan',c:'p3',v:a=>a.off,h:a=>a.off==null?'–':a.off+'%'},{k:'k',t:'Homes sold',c:'p1',v:a=>a.k,h:a=>N(a.k)}]}));
      $('#beds').addEventListener('click',e=>{const b=e.target.closest('[data-bed]');if(b){bedn=b.dataset.bed;this.money()}});
    }else if(place==='India'){
      const L=IND.filter(a=>a.y!=null),b=[...L].sort((a,b)=>b.y-a.y)[0],top=[...IND].sort((a,b)=>b.p-a.p)[0];
      el.innerHTML=`<h1 class="bi">${b.n} rose fastest, up ${num(b.y,1)}% in a year.</h1><p class="lede bi" style="--i:1">${top.n} is still the most expensive, at ₹${top.p.toLocaleString('en-IN')} per sq ft. Figures are for July to September 2026.</p>
      ${this.budget('INR',`<div class="buys" id="buys"></div>`)}
      <section class="block"><div class="bar2 rise"><h2>Ten cities</h2><p class="note">National Housing Bank, from home loan valuations</p></div><div id="pt"></div></section>`;
      tables.push(this.t=table($('#pt'),{rows:IND,sort:'p',cols:[{k:'n',t:'City',v:a=>a.n,h:a=>`<div class="who">${dot(a.h.map(p=>p[1]))}<button type="button" class="nm" data-open="${esc(a.id)}">${esc(a.n)}</button></div>`},{k:'p',t:'Per sq ft',v:a=>a.p,h:a=>whole(a.p,'INR')},{k:'r',t:'In riyals',c:'p1',v:a=>a.p,h:a=>whole(a.p*RATE.INR,'QAR')},{k:'y',t:'In a year',v:a=>a.y,h:a=>col(a.y,1)},{k:'k',t:'Valuations',c:'p1',v:a=>a.k,h:a=>N(a.k)}]}));
    }else el.innerHTML=`<h1 class="bi">Abu Dhabi flats sold for 20% more than a year earlier.</h1><p class="lede bi" style="--i:1">These are yearly changes for January to June 2026. No free source publishes Abu Dhabi prices per sq ft, so the app does not show any.</p>
      <section class="facts t-Abu bi" style="--i:2;margin-top:44px">${[['20','Flat prices'],['12','Villa prices'],['17','New flat rents'],['9','New villa rents']].map(([a,b])=>`<div><strong>+${a}%</strong><span>${b}</span></div>`).join('')}</section>
      <section class="block two"><div class="card rise"><h3>Where this comes from</h3><p class="src s0">The Abu Dhabi Real Estate Centre's half-year report, added by hand when a new one comes out. The next one covers July to December 2026.</p></div><div class="card rise"><h3>The Abu Dhabi market today</h3><p class="res">${num(MAIN['Abu Dhabi'].p)} <small>${col(MAIN['Abu Dhabi'].d)}</small></p><p class="src s0"><a class="link" href="#/markets/Abu%20Dhabi">Open the Abu Dhabi market</a></p></div></section>`;
    const r=$('#b-r');if(r){r.addEventListener('input',()=>{budget=toB(+r.value);save('budget',budget);this.money()});this.money(true)}this.size();reveal();
  },
  money(){
    const r=$('#b-r');r.style.setProperty('--f',r.value/10+'%');r.setAttribute('aria-valuetext',whole(budget,'QAR'));$('#b-q').textContent=whole(budget,'QAR');const aed=budget/RATE.AED,inr=budget/RATE.INR;
    if(place==='India'){$('#b-l').textContent=`${whole(inr,'INR')} at today's rate`;const m=Math.max(...IND.map(a=>inr/a.p));$('#buys').innerHTML=[...IND].sort((a,b)=>a.p-b.p).map(a=>`<button type="button" data-open="${esc(a.id)}"><span>${esc(a.n)}</span><i><b style="width:${(inr/a.p/m*100).toFixed(1)}%"></b></i><span>${N(Math.round(inr/a.p))} sq ft</span></button>`).join('');return}
    $('#b-l').textContent=`${whole(aed,'AED')}, before fees. Dubai charges a 4% transfer fee.`;
    const H=D.beds.map(b=>`<button type="button" class="bed${b.price<=aed?' fit':''}" data-bed="${b.n}" aria-pressed="${b.n===bedn}"><b>${b.n}</b><em>${whole(b.price,'AED')}</em>${N(b.size)} sq ft<br>${whole(b.rent,'AED')} yearly rent</button>`).join(''),host=$('#beds');
    if(!host.children.length)host.innerHTML=H;else D.beds.forEach((b,i)=>{const c=host.children[i];c.classList.toggle('fit',b.price<=aed);c.setAttribute('aria-pressed',b.n===bedn)});
    const A=DXB.map(a=>[a,a.b.find(b=>b.n===bedn)]).filter(x=>x[1]),F=A.filter(x=>x[1].price<=aed).sort((a,b)=>b[1].k-a[1].k),nm=bedn==='Studio'?'studio':bedn;
    $('#reach').innerHTML=`<p>${F.length?`A typical ${nm} fits this budget in <b>${F.length} of ${A.length}</b> areas. Where most were sold:`:`A typical ${nm} costs more than this in all ${A.length} areas with enough sales. Try a smaller home or a bigger budget.`}</p><div class="chips">${F.slice(0,innerWidth<600?5:8).map(([a,b])=>`<button type="button" class="chip go" data-open="${esc(a.id)}">${esc(a.n)} <span>AED ${num(b.price/1e6)}M</span></button>`).join('')}</div>`;
  },
  scatter(){
    const el=$('#scat'),CAP=50;if(!el)return;const W=el.clientWidth,H=el.clientHeight,L=DXB.filter(a=>a.y!=null).sort((a,b)=>b.k-a.k),l=46,b=44,X=[500,Math.ceil(Math.max(...L.map(a=>a.p))/500)*500],ys=L.map(a=>Math.min(a.y,CAP)),st=20,Y=[Math.floor(Math.min(...ys)/10)*10,CAP],x=v=>l+14+(v-X[0])/(X[1]-X[0])*(W-l-40),y=v=>12+(Y[1]-Math.min(v,CAP))/(Y[1]-Y[0])*(H-b-12),R=a=>clamp(Math.sqrt(a.k)/(W<600?9:6.5),4,24);
    let s='';for(let v=Math.ceil(Y[0]/st)*st;v<=Y[1];v+=st)s+=`<path d="M${l} ${y(v)}H${W}" stroke="#191919" stroke-opacity="${v?'.08':'.4'}"/><text x="${l-10}" y="${y(v)+4}" text-anchor="end">${v>0?'+':''}${v}%</text>`;
    for(let v=Math.ceil(X[0]/1000)*1000;v<=X[1];v+=W<600?2000:1000)s+=`<text x="${x(v)}" y="${H-22}" text-anchor="middle">${N(v)}</text>`;s+=`<text x="${W}" y="${H-3}" text-anchor="end">AED per sq ft</text>`;
    const box=[],put=a=>{const w=(a.n.length+(a.y>CAP?W<600?7:22:0))*6.6,far=x(a.p)+R(a)+6+w>W,bx=far?x(a.p)-R(a)-6-w:x(a.p)+R(a)+6,by=y(a.y)+4,q=[bx,by-13,bx+w,by+4];if(q[2]>W||box.some(o=>q[0]<o[2]&&q[2]>o[0]&&q[1]<o[3]&&q[3]>o[1])||L.some(o=>o!==a&&x(o.p)+R(o)>q[0]&&x(o.p)-R(o)<q[2]&&y(o.y)+R(o)>q[1]&&y(o.y)-R(o)<q[3]))return'';box.push(q);return`<text x="${bx}" y="${by}">${esc(a.n)}${a.y>CAP?`, +${Math.round(a.y)}%${W<600?'':', off the chart'}`:''}</text>`};
    s+=L.map((a,i)=>`<circle data-open="${esc(a.id)}" data-n="${i}" cx="${x(a.p).toFixed(1)}" cy="${y(a.y).toFixed(1)}" r="${R(a).toFixed(1)}" fill="#8f6fb8" fill-opacity=".5" stroke="#fff" stroke-width="1.500"/>`).join('')+L.map(put).join('');
    el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price per sq ft against yearly change for ${L.length} Dubai areas. The table below holds the same figures.">${s}</svg><div class="tip"></div>`;const tip=$('.tip',el),C=$$('circle',el);let was=null;
    const near=e=>{const r=el.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;let k=-1,m=34;L.forEach((a,i)=>{const d=Math.hypot(x(a.p)-px,y(a.y)-py)-R(a)*.5;if(d<m){m=d;k=i}});return k};
    const hi=k=>{if(was!=null)C[was].setAttribute('fill-opacity','.5');was=k<0?null:k;if(k<0){tip.style.display='none';el.style.cursor='';return}C[k].setAttribute('fill-opacity','.95');const a=L[k];el.style.cursor='pointer';tip.innerHTML=`<b>${esc(a.n)}</b>${whole(a.p,'AED')} per sq ft, ${a.y>0?'up':'down'} ${num(Math.abs(a.y),1)}%<br>${N(a.k)} homes sold`;tip.style.display='block';const w=tip.offsetWidth/2;tip.style.left=clamp(x(a.p),w,W-w)+'px';tip.style.top=(y(a.y)-R(a)-84<0?y(a.y)+R(a)+12:y(a.y)-R(a)-84)+'px'};
    el.onpointermove=e=>hi(near(e));el.onpointerleave=()=>hi(-1);el.onclick=e=>{const k=near(e);if(k>=0){e.stopPropagation();openSheet(L[k].id)}};
  },
  size(){const el=$('#p-long');if(el){const X=D.city.map(r=>MS(r[0]));chart(el,{x:X,lines:[{v:D.city.map(r=>r[1])}],band:[D.city.map(r=>r[2]),D.city.map(r=>r[3])],bandc:'#a684c9',fy:v=>'AED '+N(Math.round(v)),fx:t=>{const r=D.city[X.indexOf(t)];return`${day(t,{month:'long',year:'numeric'})}<br>Middle half: ${N(r[2])} to ${N(r[3])}`},ticks:dateTicks(X,5)})}this.scatter()}
};

/* ================= SOURCES ================= */
const Sources={
  html(){const R=[
    ['India shares, NIFTY, Sensex','Yahoo Finance','None yet','17 Dec, 13:00',1],['Qatar shares and index','Yahoo Finance','None yet','17 Dec, 13:15',1],['Dubai shares and index','Yahoo Finance','Dubai Financial Market, after sign-up','17 Dec, 14:00',1],['Abu Dhabi index','Yahoo Finance','The exchange, after sign-up','17 Dec, 14:00',1],['Abu Dhabi shares','Abu Dhabi Securities Exchange','None','Waiting for the free sign-up',0],['USA shares and indexes','Yahoo Finance','St. Louis Fed, next day','17 Dec, 19:18',1],['Exchange rates','Yahoo Finance','None','17 Dec',1],['Dubai homes','Data Dubai, from Dubai Land Department records','Yearly sales count against the official total','November 2026',1],['India homes','National Housing Bank','Official, none needed','July to September 2026',1],['Abu Dhabi homes','Abu Dhabi Real Estate Centre','Official, none needed','January to June 2026',1]];
    return`<h1 class="bi">Where every number comes from.</h1><p class="lede bi" style="--i:1">Ten sets of numbers, with the date of the latest figure in each. The app never makes up or fills in a price.</p>
    <section class="srcs bi" style="--i:2"><div class="tw"><table><thead><tr><th scope="col">What</th><th scope="col">Source</th><th scope="col">Checked against</th><th scope="col">Latest figure</th></tr></thead><tbody>${R.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td><span class="ok${r[4]?'':' wait'}">${r[3]}</span></td></tr>`).join('')}</tbody></table></div></section>
    <section class="block three rules">${[['One month can mislead','Dubai sales keep being registered long after the month ends. Yearly changes compare two full 12-month periods, never one month with another.'],['Our own daily change','Yahoo’s “previous close” was wrong for all 8 Qatar shares we tested. The app works out each change from the last two closing prices instead.'],['Strange jumps wait','A move past the normal limit is held as “checking” until a second reading agrees.'],['Gaps stay gaps','The free history has no Friday prices for Dubai and no past values for the Gulf indexes. The app saves its own from launch day.'],['Old numbers say so','If a source stops answering, you see the last good price, its date and the name of the source that failed.'],['Homes measured differently','Dubai counts registered area, India counts carpet area. Compare areas inside one country, not across the two.']].map(([a,b])=>`<div class="card rise"><h3>${a}</h3><p>${b}</p></div>`).join('')}</section>
    <p class="note mid" style="margin-top:40px">Earlier drafts: <a href="v1/">first</a> <a href="v2/">second</a></p>`},
  mount(){}
};

/* ================= DETAIL SHEET ================= */
const veil=$('#veil'),sheet=$('#sheet');let shown=null,prior=null,crange='1Y';
const slide=spring({p:0},a=>{sheet.style.transform=innerWidth<=600?`translateY(${((1-a.p)*105).toFixed(2)}%)`:`translateX(${((1-a.p)*112).toFixed(2)}%)`;sheet.style.visibility=a.p<.004?'hidden':'visible';veil.style.opacity=clamp(a.p,0,1)},230,29);
function openSheet(id){
  const s=share(id),a=s?null:home(id),x=s||a;if(!x)return;if(!shown)prior=document.activeElement;shown=id;
  const bar=`<div class="top">${flag(x.m)}<h2>${esc(x.n)}<small>${s?`${esc(s.s)}, ${esc(s.m)}`:x.m==='Dubai'?'Dubai':'India'}</small></h2>${s?star(s)+`<button type="button" class="add tx" data-cmp="${esc(s.id)}" aria-pressed="${cmp.some(c=>c[0]===s.id)}">${PLUS}Compare</button>`:''}<button type="button" class="add" id="shut" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>`,kv=L=>`<dl class="kv">${L.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  if(s){const at={Qatar:'Closing price, 17 December 13:15',Dubai:'Closing price, 17 December 14:00',India:'Closing price, 17 December 13:00',USA:'Price at 19:18 on 17 December, market open'}[s.m];
    sheet.innerHTML=bar+`<div class="price">${money(s.p,s.c)}</div><p>${col(s.d)} today${s.c==='QAR'?'':`, ${money(s.q$,'QAR')}`}</p><div style="margin-top:18px">${seg('sr',[['1D','Today'],['1M','1 month'],['3M','3 months'],['1Y','1 year']],crange,'wide')}</div>${plot('splot',s.n+' price.')}${kv([['Open',money(s.day.o,s.c)],['1 month',col(s.m1,1)],['High',money(s.day.h,s.c)],['3 months',col(s.m3,1)],['Low',money(s.day.l,s.c)],['1 year',col(s.y1,1)],['Previous close',money(s.v,s.c)],['Highest, 1 year',money(s.hi,s.c)],['Shares traded',big(s.q)],['Lowest, 1 year',money(s.lo,s.c)],['Usual day',big(s.a)],['Against its index',`<span class="${dir(s.d-MAIN[s.m].d)}">${s.d-MAIN[s.m].d>0?'+':''}${num(s.d-MAIN[s.m].d)} pts</span>`]])}<p class="src">${at} Doha time. Yahoo Finance. Highest and lowest use closing prices.${s.m==='Dubai'?' Fridays are missing from the free history.':''}</p>`;
    wire('sr',r=>{crange=r;sheetChart()})}
  else{const dx=a.m==='Dubai';
    sheet.innerHTML=bar+`<div class="price">${whole(a.p,a.c)}</div><p>per sq ft${a.y==null?', no figure for a year ago':`, ${col(a.y,1)} in a year`}</p>${plot('splot',a.n+' price per sq ft.')}${kv([['In riyals',whole(a.p*RATE[a.c],'QAR')],[dx?'Homes sold':'Valuations',N(a.k)],...(dx?[['Middle price',whole(a.price,'AED')],['Yearly rent',whole(a.rent,'AED')],['Rent return',a.yl==null?'–':num(a.yl,1)+'% a year'],['Sold off-plan',a.off==null?'–':a.off+'%']]:[])])}${dx&&a.b.length?`<h3>By home size</h3><table><thead><tr><th scope="col">Size</th><th scope="col">Middle price</th><th scope="col">Sq ft</th><th scope="col">Yearly rent</th><th scope="col">Sold</th></tr></thead><tbody>${a.b.map(b=>`<tr><td>${b.n}</td><td>${whole(b.price,'AED')}</td><td>${N(b.size)}</td><td>${whole(b.rent,'AED')}</td><td>${N(b.k)}</td></tr>`).join('')}</tbody></table>`:''}<p class="src">${dx?'12 months to November 2026. Data Dubai, from Dubai Land Department records. Registered area, so not comparable with India.':'July to September 2026. National Housing Bank, from home loan valuations. Carpet area, so not comparable with Dubai.'}</p>`}
  sheet.scrollTop=0;sheet.inert=false;sheet.setAttribute('aria-label',x.n);veil.style.pointerEvents='auto';$$('body>header,body>main,body>footer').forEach(e=>e.inert=true);$('#shut').focus({preventScroll:true});sheetChart();slide.go({p:1});
}
function sheetChart(){
  const el=$('#splot');if(!el||!shown)return;const s=share(shown),a=s?null:home(shown);
  if(a){const X=a.h.map(p=>MS(p[0]));return chart(el,{x:X,lines:[{v:a.h.map(p=>p[1])}],fy:v=>whole(v,a.c),fx:t=>day(t,{month:'long',year:'numeric'}),ticks:dateTicks(X,3),area:true})}
  const f=v=>money(v,s.c);if(crange==='1D'){const i=MAIN[s.m];return chart(el,{x:s.day.t,from:i.open,to:i.close,lines:[{v:s.day.v}],base:s.v,fy:f,fx:t=>clock(t)+' Doha',ticks:hourTicks(i.open,i.close),area:true})}
  const c=D.cal[s.m],k=since(c,s.h,{'1M':1,'3M':3,'1Y':12}[crange]),J=c.map((_,i)=>i).filter(i=>i>=k&&s.h[i]!=null),X=J.map(i=>MS(c[i]));chart(el,{x:X,lines:[{v:J.map(i=>s.h[i])}],fy:f,fx:t=>day(t),ticks:dateTicks(X),area:true});
}
function shut(){if(!shown)return;shown=null;slide.go({p:0});sheet.inert=true;veil.style.pointerEvents='none';$$('body>header,body>main,body>footer').forEach(e=>e.inert=false);if(prior?.isConnected)prior.focus({preventScroll:true})}
veil.addEventListener('click',shut);for(const n of['wheel','touchmove'])veil.addEventListener(n,e=>e.preventDefault(),{passive:false});

/* ================= SEARCH ================= */
const find=$('#find'),q=$('#q'),hits=$('#hits');let mode='open',sel=0;
const hit=x=>`<button type="button" class="row hit" role="option" data-hit="${esc(x.id)}">${x.go?`<span class="o">${flag(x.n)}</span>`:dot(x.s?x.h:x.h.map(p=>p[1]))}<span><b>${esc(x.n)}</b><small>${x.go?'Market':x.s?`${esc(x.s)}, ${esc(x.m)}`:`Homes, ${x.m}`}</small></span><span>${x.go?num(MAIN[x.n].p):x.s?money(x.p,x.c):whole(x.p,x.c)}<br><small class="${dir(x.go?MAIN[x.n].d:x.s?x.d:x.y)}">${chg(x.go?MAIN[x.n].d:x.s?x.d:x.y,x.s||x.go?2:1)}</small></span></button>`;
const ALLOF=[...ORDER.map(n=>({id:'#/markets/'+encodeURIComponent(n),n,go:1,k:n+' '+MAIN[n].n})),...SH.map(s=>({...s,k:`${s.n} ${s.s} ${s.f} ${s.m}`})),...DXB.map(a=>({...a,k:a.n+' Dubai homes property'})),...IND.map(a=>({...a,k:a.n+' India homes property'}))].map(x=>({...x,k:x.k.toLowerCase()}));
function look(){const t=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean),P=mode==='cmp'?ALLOF.filter(x=>x.s&&!cmp.some(c=>c[0]===x.id)):ALLOF,L=t.length?P.filter(x=>t.every(w=>x.k.includes(w))).sort((a,b)=>b.k.startsWith(t[0])-a.k.startsWith(t[0])).slice(0,30):mode==='cmp'?P.slice(0,30):[...[...stars].map(id=>P.find(x=>x.id===id)).filter(Boolean),...P.filter(x=>x.go)];
  hits.innerHTML=(t.length?'':`<p>${mode==='cmp'?'Pick a share to add':'Starred and markets'}</p>`)+(L.map(hit).join('')||`<p>Nothing matches “${esc(q.value)}”. Try a company name, its short code or a Dubai area.</p>`);sel=0;mark()}
const mark=()=>{const L=$$('.hit',hits);L.forEach((b,i)=>b.setAttribute('aria-selected',i===sel));L[sel]?.scrollIntoView({block:'nearest'})};
const search=(m='open')=>{mode=m;q.value='';look();find.showModal();q.focus()};
const choose=id=>{find.close();if(id.startsWith('#'))location.hash=id;else if(mode==='cmp')toggleCmp(id);else openSheet(id)};
q.addEventListener('input',look);find.addEventListener('click',e=>{const b=e.target.closest('[data-hit]');if(b)choose(b.dataset.hit);else if(e.target===find)find.close()});
find.addEventListener('keydown',e=>{const n=$$('.hit',hits).length,k={ArrowDown:1,ArrowUp:-1}[e.key];if(k&&n){e.preventDefault();sel=(sel+k+n)%n;mark()}else if(e.key==='Enter'&&e.target===q){e.preventDefault();const b=$$('.hit',hits)[sel];if(b)choose(b.dataset.hit)}});

/* ================= WIRING ================= */
let tables=[];
function toggleStar(id){stars.has(id)?stars.delete(id):stars.add(id);save('stars',[...stars]);$$('[data-star]').forEach(b=>b.setAttribute('aria-pressed',stars.has(b.dataset.star)));if(view===Today)Today.stars();if(view===Shares&&smarket==='Starred')Shares.t.rows(Shares.rows())}
function toggleCmp(id){const i=cmp.findIndex(c=>c[0]===id);if(i>=0)cmp.splice(i,1);else if(cmp.length<4)cmp.push([id,[0,1,2,3].find(k=>!cmp.some(c=>c[1]===k))]);else{if(view!==Shares)location.hash='#/shares';return}$$('.add[data-cmp]').forEach(b=>b.setAttribute('aria-pressed',cmp.some(c=>c[0]===b.dataset.cmp)));if(view===Shares)Shares.cmp()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-star],[data-cmp],[data-find],[data-go],[data-open],#shut,#opener');if(!b)return;const d=b.dataset;
  if(b.id==='shut')shut();else if(b.id==='opener')search();else if(d.star)toggleStar(d.star);else if(d.cmp)toggleCmp(d.cmp);else if(d.find)search(d.find);else if(d.go)location.hash=d.go;else if(d.open&&!find.open)openSheet(d.open)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&shown&&!find.open)shut();else if((e.key==='/'&&!/INPUT/.test(e.target.tagName)||e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))&&!find.open){e.preventDefault();search()}});

const io=new IntersectionObserver(E=>E.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'}),reveal=()=>$$('.rise:not(.seen)').forEach(e=>io.observe(e));
function beat(){
  const t=now();
  $$('.hh').forEach(g=>{const h=(((t+ +g.dataset.off)%24)+24)%24,p=g.children,s=h*3600%60;p[0].setAttribute('transform',`rotate(${h%12*30} 60 60)`);p[1].setAttribute('transform',`rotate(${h%1*360} 60 60)`);p[2].setAttribute('transform',`rotate(${Math.floor(s+.01)*6} 60 60)`)});
  $$('[data-time]').forEach(b=>b.textContent=clock(t+ +b.dataset.time));
  $$('[data-flip]').forEach(f=>{const left=Math.max(0,Math.round((when(f.dataset.flip)[1]-t)*3600)),v=[left/86400,left/3600%24,left/60%60,left%60];$$('b',f).forEach((b,i)=>{const x=String(Math.floor(v[i])).padStart(2,'0');if(b.textContent!==x)b.innerHTML=`<span class="ch">${x}</span>`})});
}
setInterval(beat,1000);

/* glass lens behind the current tab */
const tabs=$$('#tabs a'),lens=spring({x:0,w:80},a=>{const l=$('#tabs .lens');l.style.transform=`translateX(${a.x.toFixed(1)}px)`;l.style.width=Math.max(0,a.w).toFixed(1)+'px'});
const tab=now=>{const a=tabs.find(a=>a.hasAttribute('aria-current'));if(a)lens.go({x:a.offsetLeft,w:a.offsetWidth},now)};

/* router */
const VIEWS={today:Today,markets:Markets,shares:Shares,property:Property,sources:Sources},main=$('#view');let view=null,turn=0;
function route(){
  const[,n='today',arg='']=(location.hash||'#/today').split('/'),name=VIEWS[n]?n:'today',v=VIEWS[name],a=decodeURIComponent(arg),first=!view;if(shown)shut();
  if(v===Property&&['Dubai','India','Abu Dhabi'].includes(a))place=a;
  tabs.forEach(t=>t.getAttribute('href')==='#/'+name?t.setAttribute('aria-current','page'):t.removeAttribute('aria-current'));tab(first);
  const my=++turn,put=()=>{if(my!==turn)return;view?.leave?.();tables=[];view=v;main.innerHTML=v.html(a);main.classList.remove('out');scrollTo(0,0);v.mount(a);reveal();beat();document.title=({today:'Today',markets:'Markets',shares:'Shares',property:'Property',sources:'Sources'})[name]+' | Soumil';if(!first)main.focus({preventScroll:true})};
  if(first||CALM)put();else{main.classList.add('out');setTimeout(put,170)}
}
addEventListener('hashchange',route);let rz,wide=innerWidth;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{tab(true);if(innerWidth!==wide){wide=innerWidth;view?.size?.();sheetChart();slide.go({p:shown?1:0},true)}},120)});
route();document.fonts?.ready.then(()=>{tab(true);view?.size?.()});
