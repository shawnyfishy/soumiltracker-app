// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from '../lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from '../lib/pieces.ts';
import { chart, dateTicks, hourTicks } from '../lib/chart.ts';
import { spring, springs } from '../lib/spring.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from '../state.ts';
import { star, add, mover, tile, flip, heat, split, table, shareCols, ui, reveal, beat } from '../parts.ts';
import { openSheet } from '../sheet.ts';

/* ================= PROPERTY ================= */
let place='Dubai',budget=load('budget',1500000),bedn='1 bed';
const LO=Math.log(2e5),HI=Math.log(2e7),toB=v=>{const b=Math.exp(LO+(HI-LO)*v/1000),r=10**Math.max(3,Math.floor(Math.log10(b))-1)*(b<1e6?1:.5);return Math.round(b/r)*r};
const WHY={Dubai:'They come from Dubai Land Department records, published by Data Dubai, and are read every morning.',
  India:'They are added by hand from the National Housing Bank’s RESIDEX, once a quarter.',
  'Abu Dhabi':'They are added by hand from the Abu Dhabi Real Estate Centre’s report, every six months.'};
export const Property={
  html(arg){if(['Dubai','India','Abu Dhabi'].includes(arg))place=arg;return`<div class="mid bi">${seg('pl',[['Dubai'],['India'],['Abu Dhabi']],place)}</div><div id="prop"></div>`},
  mount(){wire('pl',p=>{place=p;history.replaceState(null,'','#/property/'+encodeURIComponent(p));this.show()});this.show()},
  budget(c,txt){return`<section class="card bi" style="--i:2;margin-top:40px"><div class="budget"><div><h3>What your money buys</h3><strong id="b-q"></strong><p class="sub" id="b-l"></p></div><label><span class="sr">Budget in riyals</span><input type="range" id="b-r" min="0" max="1000" value="${Math.round((Math.log(budget)-LO)/(HI-LO)*1000)}"></label></div>${txt}</section>`},
  show(){
    const el=$('#prop');this.t=null;
    if(place==='Dubai'?!V.homes.dubai||!V.city.length:place==='India'?!IND.length:!V.homes.abuDhabi){
      el.innerHTML=`<h1 class="bi">${place} home prices are not loaded yet.</h1><p class="lede bi" style="--i:1">${WHY[place]} Nothing is shown until then.</p>`;return reveal()}
    if(place==='Dubai'){
      const up=DXB.filter(a=>a.y>0).length,old=V.city[0];
      el.innerHTML=`<h1 class="bi">Dubai homes cost about ${Math.round(Math.abs(CITYY))}% ${CITYY<0?'less':'more'} than the year before.</h1><p class="lede bi" style="--i:1">The middle price averaged AED ${N(Math.round(C12))} per sq ft over the 12 months to ${monthYear(C0[0])}. ${day(C0[0],{month:'long'})} alone is at AED ${N(Math.round(C0[1]))}, with late sales still being registered.</p>
      ${this.budget('AED',`<div class="beds" id="beds" role="group" aria-label="Home size"></div><div class="reach" id="reach"></div>`)}
      <section class="block card rise"><div class="k2"><div><h3>Ten years of prices</h3><p class="sub">AED per sq ft. The line is the middle sale, the band holds the middle half of all sales.</p></div><p class="res r0">${chg(pct(C0[1],old[1]),0)} <small>since ${day(old[0],{month:'long',year:'numeric'})}</small></p></div>${plot('p-long','Dubai price per sq ft since 2016.')}</section>
      <section class="block rise"><div class="bar2"><h2>Where prices rose and fell</h2><p class="note">${up} of ${DXB.filter(a=>a.y!=null).length} areas cost more than in the 12 months before. A bigger dot means more homes sold.</p></div><div class="scat" id="scat"></div></section>
      <section class="block"><div class="bar2 rise"><h2>Every area</h2><p class="note">12 months to ${monthYear(C0[0])}. Rent return compares homes of the same size, so it won’t match rent divided by price.</p></div><div id="pt"></div></section>`;
      (this.t=table($('#pt'),{rows:DXB,sort:'k',limit:20,cols:[
        {k:'n',t:'Area',v:a=>a.n,h:a=>`<div class="who"><button type="button" class="nm" data-open="${esc(a.id)}">${esc(a.n)}</button></div>`},{k:'z',t:'Three years',c:'p3',h:a=>spark(a.h.map(p=>p[1]))},{k:'p',t:'Per sq ft',v:a=>a.p,h:a=>whole(a.p,'AED')},{k:'y',t:'In a year',v:a=>a.y,h:a=>col(a.y,1)},{k:'price',t:'Middle price',c:'p1',v:a=>a.price,h:a=>whole(a.price,'AED')},{k:'rent',t:'Yearly rent',c:'p2',v:a=>a.rent,h:a=>whole(a.rent,'AED')},{k:'yl',t:'Rent return',c:'p2',v:a=>a.yl,h:a=>a.yl==null?'–':num(a.yl,1)+'%'},{k:'off',t:'Sold off-plan',c:'p3',v:a=>a.off,h:a=>a.off==null?'–':a.off+'%'},{k:'k',t:'Homes sold',c:'p1',v:a=>a.k,h:a=>N(a.k)}]}));
      $('#beds').addEventListener('click',e=>{const b=e.target.closest('[data-bed]');if(b){bedn=b.dataset.bed;this.money()}});
    }else if(place==='India'){
      const L=IND.filter(a=>a.y!=null),b=[...L].sort((a,b)=>b.y-a.y)[0],top=[...IND].sort((a,b)=>b.p-a.p)[0];
      el.innerHTML=`<h1 class="bi">${b.n} rose fastest, up ${num(b.y,1)}% in a year.</h1><p class="lede bi" style="--i:1">${top.n} is still the most expensive, at ₹${top.p.toLocaleString('en-IN')} per sq ft. Figures are for ${quarter(V.homes.india)}.</p>
      ${this.budget('INR',`<div class="buys" id="buys"></div>`)}
      <section class="block"><div class="bar2 rise"><h2>Ten cities</h2><p class="note">National Housing Bank, from home loan valuations</p></div><div id="pt"></div></section>`;
      (this.t=table($('#pt'),{rows:IND,sort:'p',cols:[{k:'n',t:'City',v:a=>a.n,h:a=>`<div class="who">${dot(a.h.map(p=>p[1]))}<button type="button" class="nm" data-open="${esc(a.id)}">${esc(a.n)}</button></div>`},{k:'p',t:'Per sq ft',v:a=>a.p,h:a=>whole(a.p,'INR')},{k:'r',t:'In riyals',c:'p1',v:a=>a.p,h:a=>whole(a.p*RATE.INR,'QAR')},{k:'y',t:'In a year',v:a=>a.y,h:a=>col(a.y,1)},{k:'k',t:'Valuations',c:'p1',v:a=>a.k,h:a=>N(a.k)}]}));
    }else{const ad=V.homes.abuDhabi,ch=ad.changes,f=ch.flatPrices;el.innerHTML=`<h1 class="bi">Abu Dhabi flats sold for ${f?`${Math.abs(f)}% ${f<0?'less':'more'} than`:'the same as'} a year earlier.</h1><p class="lede bi" style="--i:1">These are yearly changes for ${half(ad.through)}. No free source publishes Abu Dhabi prices per sq ft, so the app does not show any.</p>
      <section class="facts t-Abu bi" style="--i:2;margin-top:44px">${[['flatPrices','Flat prices'],['villaPrices','Villa prices'],['flatRents','New flat rents'],['villaRents','New villa rents']].map(([k,b])=>`<div><strong>${ch[k]>0?'+':''}${ch[k]}%</strong><span>${b}</span></div>`).join('')}</section>
      <section class="block two"><div class="card rise"><h3>Where this comes from</h3><p class="src s0">The Abu Dhabi Real Estate Centre's half-year report, added by hand when a new one comes out. The next one covers ${nextHalf(ad.through)}.</p></div><div class="card rise"><h3>The Abu Dhabi market today</h3><p class="res">${num(MAIN['Abu Dhabi'].p)} <small>${col(MAIN['Abu Dhabi'].d)}</small></p><p class="src s0"><a class="link" href="#/markets/Abu%20Dhabi">Open the Abu Dhabi market</a></p></div></section>`}
    const r=$('#b-r');if(r){r.addEventListener('input',()=>{budget=toB(+r.value);save('budget',budget);this.money()});this.money(true)}this.size();reveal();
  },
  money(){
    const r=$('#b-r');r.style.setProperty('--f',r.value/10+'%');r.setAttribute('aria-valuetext',whole(budget,'QAR'));$('#b-q').textContent=whole(budget,'QAR');const aed=budget/RATE.AED,inr=budget/RATE.INR;
    if(place==='India'){$('#b-l').textContent=`${whole(inr,'INR')} at today's rate`;const m=Math.max(...IND.map(a=>inr/a.p));$('#buys').innerHTML=[...IND].sort((a,b)=>a.p-b.p).map(a=>`<button type="button" data-open="${esc(a.id)}"><span>${esc(a.n)}</span><i><b style="width:${(inr/a.p/m*100).toFixed(1)}%"></b></i><span>${N(Math.round(inr/a.p))} sq ft</span></button>`).join('');return}
    $('#b-l').textContent=`${whole(aed,'AED')}, before fees. Dubai charges a 4% transfer fee.`;
    const H=V.beds.map(b=>`<button type="button" class="bed${b.price<=aed?' fit':''}" data-bed="${b.n}" aria-pressed="${b.n===bedn}"><b>${b.n}</b><em>${whole(b.price,'AED')}</em>${N(b.size)} sq ft<br>${whole(b.rent,'AED')} yearly rent</button>`).join(''),host=$('#beds');
    if(!host.children.length)host.innerHTML=H;else V.beds.forEach((b,i)=>{const c=host.children[i];c.classList.toggle('fit',b.price<=aed);c.setAttribute('aria-pressed',b.n===bedn)});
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
  size(){const el=$('#p-long');if(el){const X=V.city.map(r=>MS(r[0]));chart(el,{x:X,lines:[{v:V.city.map(r=>r[1])}],band:[V.city.map(r=>r[2]),V.city.map(r=>r[3])],bandc:'#a684c9',fy:v=>'AED '+N(Math.round(v)),fx:t=>{const r=V.city[X.indexOf(t)];return`${day(t,{month:'long',year:'numeric'})}<br>Middle half: ${N(r[2])} to ${N(r[3])}`},ticks:dateTicks(X,5)})}this.scatter()}
};
