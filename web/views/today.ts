// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from '../lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from '../lib/pieces.ts';
import { chart, dateTicks, hourTicks } from '../lib/chart.ts';
import { spring, springs } from '../lib/spring.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from '../state.ts';
import { star, add, mover, tile, flip, heat, split, table, shareCols, ui, reveal, beat } from '../parts.ts';
import { hoursOn } from '../view.ts';
import { over } from '../note.ts';

/* ================= TODAY ================= */
const SKY=[[6,'#b9b6dd','#ecc3c6','#ffe0c0'],[7.5,'#d3e5f7','#e6e8f3','#fbe8da'],[10,'#e2f0fb','#bcdcf4','#a9d0ef'],[14,'#d9eaf9','#bbd9f2','#b9d2ee'],[16,'#d0d6ef','#d9c8e2','#f5d0c2'],[16.785,'#bba7d6','#ebb4c0','#ffd2ad'],[17.4,'#ab9ad0','#dda8be','#f8c3a4'],[17.95,'#2c2e66','#4b3d7d','#83588c'],[19.3,'#171b47','#2b2d66','#4d4283'],[21,'#0f1236','#1c1f50','#33306b'],[24,'#0b0d2a','#151741','#28275a']].map(r=>[r[0],...r.slice(1).map(hex)]);
const skyAt=t=>{let i=SKY.findLastIndex(r=>r[0]<=t);i=clamp(i,0,SKY.length-2);const a=SKY[i],b=SKY[i+1],f=clamp((t-a[0])/(b[0]-a[0]),0,1);return[1,2,3].map(k=>mixc(a[k],b[k],f))};
let swept=false;
/** The day the panel shows: today from 06:00, yesterday before that. */
const panelDay=()=>now()<6?shift(TODAY,-1):TODAY;
/** Where the free feed left a market's line short or empty on the day shown. */
const gaps=()=>{const D0=panelDay();return LANES.map(m=>{const i=MAIN[m],hs=hoursOf(m,D0);if(!hs||i.session!==D0||i.d==null)return'';if(i.day.t.length<2)return` ${m}’s line is missing from the free feed.`;return i.day.t[0]>hs[0]+.2?` No ${m} prices before ${clock(i.day.t[0])}.`:''}).join('')};
export const Today={
  html(){
    const S=SH.filter(s=>s.d!=null).sort((a,b)=>b.d-a.d),soon=ORDER.map(m=>[m,...when(m)]).sort((a,b)=>a[2]-b[2]);
    return`<h1 class="bi">${esc(SAY.head)}</h1><p class="lede bi" style="--i:1">${esc(SAY.sub)} Drag through the day to see how it went.</p>
    <section class="day bi" id="day" style="--i:2" aria-label="The trading day"><div class="sun"></div><div class="moon"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M15.500 2.200A10 10 0 1 0 21.800 15 8 8 0 0 1 15.500 2.200z"/></svg></div><svg aria-hidden="true"></svg>
      ${LANES.map((m,i)=>`<div class="lane" data-i="${i}"><button type="button" data-go="#/markets/${encodeURIComponent(m)}">${flag(m)}<span><b>${m}</b><small>${MAIN[m].n}</small></span></button><div class="v"></div></div>`).join('')}
      <div class="dayhead"><div><strong></strong><p>${esc(day(panelDay(),{weekday:'long',day:'numeric',month:'long'}))}, Doha</p></div><div><button type="button" class="pill xs" id="play">Play the day</button></div></div>
      <div class="head2"><div class="pill" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="360"></div></div></section>
    <p class="note under">The dashed line is the previous close. Each line has its own scale, so compare the percentages, not the heights.${gaps()}</p>
    <section class="block rise"><div class="bar2"><h2>Starred</h2><p class="note">Tap the star on any share to keep it here. <a href="#/shares">See all ${SH.length}</a></p></div><div class="tiles" id="stars"></div></section>
    <section class="block two"><div class="card rise"><h3>Biggest moves</h3><p class="sub">Out of ${SH.length} shares followed</p><div class="rows"><div><h4>Up most</h4>${S.slice(0,4).map(mover).join('')}</div><div><h4>Down most</h4>${S.slice(-4).reverse().map(mover).join('')}</div></div></div>
      <div class="card rise"><h3>${esc(soon[0][0])} ${soon[0][1]} in</h3>${flip(soon[0][0])}${soon.slice(1).map(([m,w,h])=>`<div class="ev"><span>${flag(m)}${m} ${w}</span><span>${dayname(h)} ${clock(hh(h))}</span></div>`).join('')}<p class="src">Doha time.${soon.filter(x=>x[3]).map(([m,,h,u])=>` ${m} may stay shut on ${day(h,{weekday:'long',timeZone:'Asia/Qatar'})} for ${u}, if the exchange says so.`).join('')}</p></div></section>
    <section class="block rise"><div class="bar2"><h2>Every share${SH.every(s=>s.session===TODAY&&!s.since)?' today':''}</h2><p class="note">Green rose, red fell. The stronger the colour, the bigger the move.</p></div><div class="heat">${['Qatar','Dubai','India','USA'].map(m=>{const L=SH.filter(s=>s.m===m).sort((a,b)=>b.d-a.d);return`<div><h3>${flag(m)}${m}<small>${L.filter(s=>dir(s.d)==='up').length} of ${L.length} rose${L.every(s=>s.session===TODAY&&!s.since)?'':new Set(L.map(s=>s.session)).size===1&&!L.some(s=>s.since)?' '+over(L[0],TODAY):' on their last day'}</small></h3><div class="cells">${L.map(s=>`<button type="button" class="cell" data-open="${esc(s.id)}" style="background:${heat(s.d)}"><span>${esc(s.n)}</span><b>${s.d>0?'+':''}${num(s.d)}%</b></button>`).join('')}</div></div>`}).join('')}</div></section>
    <section class="block three"><div class="card rise"><h3>The time there</h3><p class="sub">Dark dials mean it is night</p><div class="clocks">${['Qatar','Dubai','India','USA'].map(m=>face(...CITY[m],now())).join('')}</div></div>
      <div class="card rise"><h3>Riyals into other money</h3><p class="sub">${V.ratesDate?'Rates from '+day(V.ratesDate,{day:'numeric',month:'long'}):'No exchange rates yet'}</p><label class="conv"><span>QAR</span><span class="sr">Amount in riyals</span><input id="amt" inputmode="decimal" value="1,000" autocomplete="off"></label><dl class="kv" id="conv"></dl></div>
      ${C0?`<a class="card rise link0" href="#/property"><h3>Dubai homes</h3><p class="sub">Average middle price per sq ft, 12 months to ${day(C0[0],{month:'long'})}</p><p class="res">AED ${N(Math.round(C12))} <small>${col(CITYY,1)} on the 12 before</small></p><div class="plot mini" id="homes" aria-hidden="true"><svg></svg><div class="tip"></div></div></a>`:''}</section>`;
  },
  mount(){
    this.stars();dayPanel();
    const conv=()=>{const v=parseFloat($('#amt').value.replace(/[^\d.]/g,''))||0;$('#conv').innerHTML=[['Indian rupees','INR'],['UAE dirhams','AED'],['US dollars','USD']].map(([n,c])=>`<div><dt>${n}</dt><dd>${SYM[c]}${(v/RATE[c]).toLocaleString(c==='INR'?'en-IN':'en-US',{maximumFractionDigits:2,minimumFractionDigits:2})}</dd></div>`).join('')};
    $('#amt').addEventListener('input',conv);$('#amt').addEventListener('blur',e=>{const v=parseFloat(e.target.value.replace(/[^\d.]/g,''))||0;e.target.value=N(v)});conv();this.size();
  },
  stars(){const el=$('#stars');if(el)el.innerHTML=[...stars].map(share).filter(Boolean).map(tile).join('')||'<p class="note">Star a share to keep it here.</p>'},
  size(){const L=V.city.slice(-36);if(L.length)chart($('#homes'),{x:L.map(r=>MS(r[0])),lines:[{v:L.map(r=>r[1])}],fy:v=>'AED '+N(v),fx:t=>day(t,{month:'long',year:'numeric'}),ticks:dateTicks(L.map(r=>MS(r[0])),3),area:true});drawDay?.()},
  leave(){stopDay?.()}
};

let drawDay=null,stopDay=null;
function dayPanel(){const D0=panelDay(),tnow=()=>hoursOn(D0,nowMs());
  const el=$('#day'),svg=$(':scope>svg',el),sun=$('.sun',el),moon=$('.moon',el),big=$('.dayhead strong',el),knob=$('.head2 .pill',el),lanes=$$('.lane',el),play=$('#play'),end=()=>Math.min(24,tnow());
  let g={},t=end(),run=0,fail=0;
  // A lane draws only a price from the day shown. A market that is shut that day gets no line.
  const lane=LANES.map(m=>{const i=MAIN[m],hs=hoursOf(m,D0),mine=!!hs&&i.session===D0&&i.v!=null,line=mine&&i.day.t.length>1,
    // The day's price with no line from the free feed (one moment is not a line): one point, at the time of the price.
    one=mine&&!line&&i.asOf!=null&&i.d!=null,v=line?i.day.v.map(x=>pct(x,i.v)):one?[i.d]:[];
    return{i,v,lim:Math.max(.5,...v.map(Math.abs)),open:hs?hs[0]:null,close:hs?hs[1]:null,t:line?i.day.t:one?[hoursOn(D0,i.asOf)]:[]}});
  const X=h=>g.a+(h-6)/18*(g.b-g.a);
  function draw(){
    const W=el.clientWidth;if(!W)return;const ph=W<700,top=ph?150:132,LH=ph?100:82,H=top+LH*5+42;g=ph?{a:20,b:W-20}:{a:236,b:W-206};Object.assign(g,{W,H,top,LH,ph});el.style.height=H+'px';
    let s=`<defs><clipPath id="past"><rect x="0" y="0" width="0" height="${H}"/></clipPath></defs><g class="stars" fill="#fff">${[...Array(54)].map((_,k)=>`<circle cx="${((k*7919)%997/997*W).toFixed(0)}" cy="${((k*104729)%991/991*H*.72).toFixed(0)}" r="${(.5+(k*31%10)/11).toFixed(2)}" opacity="${(.25+(k*17%10)/16).toFixed(2)}"/>`).join('')}</g>`;
    lanes.forEach((l,k)=>{const y0=top+k*LH,{v,lim,t:T,open:o,close:c}=lane[k],mid=y0+(ph?LH*.72:LH/2),amp=ph?17:LH*.33,y=q=>mid-q/lim*amp,d=v.length?'M'+v.map((q,n)=>X(T[n]).toFixed(1)+' '+y(q).toFixed(1)).join('L'):'';
      Object.assign(lane[k],{y});l.style.top=y0+(ph?4:0)+'px';l.style.height=(ph?44:LH)+'px';
      if(k)s+=`<path d="M${ph?20:32} ${y0}H${W-(ph?20:32)}" stroke="currentColor" stroke-opacity=".13"/>`;
      s+=(o==null?'':`<rect x="${X(o)}" y="${mid-amp-5}" width="${X(c)-X(o)}" height="${amp*2+10}" rx="12" fill="currentColor" fill-opacity=".075"/><path d="M${X(o)+8} ${mid}H${X(c)-8}" stroke="currentColor" stroke-opacity=".5" stroke-dasharray="2 5"/>`)+(d?`<path d="${d}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2" stroke-linejoin="round"/><path clip-path="url(#past)" d="${d}" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linejoin="round" stroke-linecap="round"/>`:'')+`<circle class="dt" r="5" fill="currentColor"/>`});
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
    $$('.dt',svg).forEach((q,k)=>{const{i,v,y,t:T,open:op,close:cl}=lane[k],n=T.findLastIndex(z=>z<=t+1e-6),live=t>=op&&t<cl,fin=t>=cl||t>=tnow()-.01&&n>=0,o=$('.v',lanes[k]);let h;
      if(op==null){q.setAttribute('visibility','hidden');h=`${i.p!=null?num(i.p)+'<br>':''}<small>closed ${D0===TODAY?'today':'all day'}</small>`}
      else if(n<0||t<op){q.setAttribute('visibility','hidden');h=t<op?`<small>opens ${clock(op)}</small>`:'<small>waiting for a price</small>'}
      else{const p=fin||!i.day.v.length?i.p:i.day.v[n],d=fin?i.d:v[n];q.setAttribute('visibility','visible');q.setAttribute('cx',X(T[n]));q.setAttribute('cy',y(v[n]));h=`${live?'<i class="on"></i>':''}${num(p)}<br><small>${chg(d)}${live?'':' at close'}</small>`}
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
