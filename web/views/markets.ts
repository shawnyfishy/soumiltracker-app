// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from '../lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from '../lib/pieces.ts';
import { chart, dateTicks, hourTicks } from '../lib/chart.ts';
import { spring, springs } from '../lib/spring.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from '../state.ts';
import { note, over, against } from '../note.ts';
import { trading } from '../state.ts';
import { star, add, mover, tile, flip, heat, split, table, shareCols, ui, reveal, beat } from '../parts.ts';

/* ================= MARKETS ================= */
let mk='Qatar',mrange='1D',mix2=0;
export const Markets={
  html(arg){if(ORDER.includes(arg))mk=arg;return`<div class="reel bi" id="reel" role="group" aria-label="Choose a market"><span class="pill" aria-hidden="true"></span></div><div id="mkt"></div>`},
  mount(){reel($('#reel'),ORDER,ORDER.indexOf(mk),n=>{mk=n;mix2=0;history.replaceState(null,'','#/markets/'+encodeURIComponent(n));this.show()});mix2=0;this.show()},
  show(){
    const i=MAIN[mk],o=open(mk),L=SH.filter(s=>s.m===mk),[w,h,u]=when(mk),[op,cl]=hoursNext(mk),flat=Math.abs(i.d)<.05;
    const on=against(i,TODAY),name=mk==='USA'?'The USA':mk;
    $('#mkt').innerHTML=`<h1 class="bi">${trading(mk)&&i.session!==TODAY?`${name} is open. No price yet today.`:`${name} ${i.d==null?'has no change to show yet':flat?(o?(i.since?`is level with ${on.slice(8)}’s close`:'is flat today'):i.since?'was level with '+on.slice(8):'closed flat'+(on&&' '+on)):o?`is ${i.d>0?'up':'down'} ${num(Math.abs(i.d))}%${i.since?` since ${on.slice(8)}’s close`:''}`:`closed ${num(Math.abs(i.d))}% ${i.d>0?'higher':'lower'}${on&&' '+on}`}.`}</h1><p class="lede bi" style="--i:1">${hoursOf(mk,TODAY)?'':'Closed today. '}Trades ${clock(op)} to ${cl===24?'midnight':clock(cl)} in Doha, ${WEEK[mk]||'Monday to Friday'}. ${w==='closes'?'Closes':'Opens'} ${dayname(h)} at ${hh(h)===0?'midnight':clock(hh(h))}.</p>
    <section class="stage t-${key(mk)}${mk==='Qatar'?' tee':''} bi" style="--i:2;margin-top:40px">${mk==='Qatar'?teeth:''}<div><div class="k" id="mk-k"></div><div class="big" id="mk-p"></div><p id="mk-d"></p><p class="cond" id="mk-n" hidden></p>${plot('mk-plot',i.n+' chart.')}</div><dl class="glass kv" id="mk-kv"></dl></section>
    <section class="block three"><div class="card rise"><h3>${w==='closes'?'Closes':'Opens'} in</h3>${flip(mk)}<p class="sub">${dayname(h)[0].toUpperCase()+dayname(h).slice(1)}, ${hh(h)===0?'midnight':clock(hh(h))} Doha time${u?`, unless ${u} moves it`:''}</p></div>
      <div class="card rise"><h3>${mk==='Qatar'?'Doha and its neighbours':'Doha and '+CITY[mk][0]}</h3><div class="clocks ${mk==="Qatar"?"c3":"c2"}">${(mk==='Qatar'?['Qatar','Dubai','India']:['Qatar',mk]).map(m=>face(...CITY[m],now())).join('')}</div></div>
      <div class="card rise"><h3>${L.length?`${L.length} shares followed`:'Shares'}</h3>${L.length?split(L)+[[...L].sort((a,b)=>b.d-a.d)[0],[...L].sort((a,b)=>a.d-b.d)[0]].map(mover).join(''):'<p class="sub">Abu Dhabi share prices need a free sign-up with the exchange. Until that is approved, this page follows the index only.</p>'}</div></section>
    ${L.length?`<section class="block"><div class="bar2 rise"><h2>${mk==='USA'?'American':mk==='India'?'Indian':mk} shares</h2><p class="note">Tap a heading to sort, tap a share to open it</p></div><div id="mk-t"></div></section>`:''}`;
    this.stage();if(L.length)table($('#mk-t'),{rows:L,cols:shareCols(),sort:'d'});reveal();beat();
  },
  stage(){
    const pair=IX.filter(x=>x.m===mk),i=pair[mix2],R=i.h?[['1D','Today'],['1M','1 month'],['3M','3 months'],['1Y','1 year']]:[];if(!i.h)mrange='1D';
    $('#mk-k').innerHTML=(pair.length>1?seg('mk-i',pair.map((x,k)=>[String(k),x.n]),String(mix2)):`<span>${i.n}</span>`)+(R.length?seg('mk-r',R,mrange):'');
    wire('mk-i',k=>{mix2=+k;this.fill()});wire('mk-r',r=>{mrange=r;this.draw()});this.fill();
  },
  fill(){
    const i=IX.filter(x=>x.m===mk)[mix2],hi=i.h&&Math.max(...i.h.v),lo=i.h&&Math.min(...i.h.v),mv=n=>pct(i.p,i.h.v[since(i.h.d,i.h.v,n)]);say($('#mk-p'),num(i.p));$('#mk-d').innerHTML=i.d==null?'No change yet':`${chg(i.d)} ${i.since?over(i,TODAY):open(mk)?'so far today':i.session===TODAY?'at the close':'at the close '+over(i,TODAY)}, ${num(Math.abs(i.p-i.v))} points`;{const n=note(i,TODAY),e=$('#mk-n');e.hidden=!n;e.textContent=n||''}
    $('#mk-kv').innerHTML=[[mk==='Abu Dhabi'?'First price we have':'Open',num(i.day.o)],['High',num(i.day.h)],['Low',num(i.day.l)],['Previous close',num(i.v)],...(i.h?[['1 month',chg(mv(1),1)],['1 year',chg(mv(12),1)],['Highest close, 1 year',num(hi)],['Lowest close, 1 year',num(lo)]]:[['History','Starts on launch day']])].map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');this.draw();
  },
  draw(){
    const el=$('#mk-plot');if(!el)return;const i=IX.filter(x=>x.m===mk)[mix2];el.setAttribute('aria-label',`${i.n} chart. Use the arrow keys to read values.`);
    const hs=hoursOf(i.m,i.session);if(mrange==='1D')return chart(el,{x:i.day.t,from:hs[0],to:hs[1],lines:[{v:i.day.v}],base:i.v,fy:v=>num(v),fx:t=>clock(t)+' Doha',ticks:hourTicks(hs[0],hs[1]),area:true});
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
