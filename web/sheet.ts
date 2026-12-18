// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from './lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from './lib/pieces.ts';
import { chart, dateTicks, hourTicks } from './lib/chart.ts';
import { spring, springs } from './lib/spring.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from './state.ts';
import { star } from './parts.ts';
import { note, over } from './note.ts';
import { unfollowShare } from './state.ts';

/* ================= DETAIL SHEET ================= */
export const veil=$('#veil'),sheet=$('#sheet');export let shown=null;let prior=null,crange='1Y';
export const slide=spring({p:0},a=>{sheet.style.transform=innerWidth<=600?`translateY(${((1-a.p)*105).toFixed(2)}%)`:`translateX(${((1-a.p)*112).toFixed(2)}%)`;sheet.style.visibility=a.p<.004?'hidden':'visible';veil.style.opacity=clamp(a.p,0,1)},230,29);
export function openSheet(id){
  const s=share(id),a=s?null:home(id),x=s||a;if(!x)return;if(!shown)prior=document.activeElement;shown=id;
  const bar=`<div class="top">${flag(x.m)}<h2>${esc(x.n)}<small>${s?`${esc(s.s)}, ${esc(s.m)}`:x.m==='Dubai'?'Dubai':'India'}</small></h2>${s?star(s)+`<button type="button" class="add tx" data-cmp="${esc(s.id)}" aria-pressed="${cmp.some(c=>c[0]===s.id)}">${PLUS}Compare</button>`:''}<button type="button" class="add" id="shut" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>`,kv=L=>`<dl class="kv">${L.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  if(s){const dd=day(s.session,{day:'numeric',month:'long'}),at=live(s.m,s.session)?`Price at ${clock(hh(s.asOf))} on ${dd}, market open`:`Closing price, ${dd} ${clock(hoursOf(s.m,s.session)[1])}`;
    sheet.innerHTML=bar+`<div class="price">${money(s.p,s.c)}</div><p>${[s.d==null?'':`${col(s.d)} ${over(s,TODAY)}`,s.c==='QAR'?'':money(s.q$,'QAR')].filter(Boolean).join(', ')}</p>${(n=>n?`<p class="cond">${esc(n)}</p>`:'')(note(s,TODAY))}<div style="margin-top:18px">${seg('sr',[['1D','Today'],['1M','1 month'],['3M','3 months'],['1Y','1 year']],crange,'wide')}</div>${plot('splot',s.n+' price.')}${kv([['First price',money(s.day.o,s.c)],['1 month',col(s.m1,1)],['High',money(s.day.h,s.c)],['3 months',col(s.m3,1)],['Low',money(s.day.l,s.c)],['1 year',col(s.y1,1)],['Previous close',money(s.v,s.c)],['Highest, 1 year',money(s.hi,s.c)],['Shares traded',big(s.q)],['Lowest, 1 year',money(s.lo,s.c)],['Usual day',big(s.a)],['Against its index',s.d==null||MAIN[s.m].d==null?'–':`<span class="${dir(s.d-MAIN[s.m].d)}">${s.d-MAIN[s.m].d>0?'+':''}${num(s.d-MAIN[s.m].d)} pts</span>`]])}<p class="src">${at} Doha time. Yahoo Finance. Highest and lowest use closing prices.${s.m==='Dubai'?' Fridays are missing from the free history.':''}</p><p class="stopf"><button type="button" class="pill xs" data-unfollow="${esc(s.id)}">Stop following</button></p>`;
    wire('sr',r=>{crange=r;sheetChart()})}
  else{const dx=a.m==='Dubai';
    sheet.innerHTML=bar+`<div class="price">${whole(a.p,a.c)}</div><p>per sq ft${a.y==null?', no figure for a year ago':`, ${col(a.y,1)} in a year`}</p>${plot('splot',a.n+' price per sq ft.')}${kv([['In riyals',whole(a.p*RATE[a.c],'QAR')],[dx?'Homes sold':'Valuations',N(a.k)],...(dx?[['Middle price',whole(a.price,'AED')],['Yearly rent',whole(a.rent,'AED')],['Rent return',a.yl==null?'–':num(a.yl,1)+'% a year'],['Sold off-plan',a.off==null?'–':a.off+'%']]:[])])}${dx&&a.b.length?`<h3>By home size</h3><table><thead><tr><th scope="col">Size</th><th scope="col">Middle price</th><th scope="col">Sq ft</th><th scope="col">Yearly rent</th><th scope="col">Sold</th></tr></thead><tbody>${a.b.map(b=>`<tr><td>${b.n}</td><td>${whole(b.price,'AED')}</td><td>${N(b.size)}</td><td>${whole(b.rent,'AED')}</td><td>${N(b.k)}</td></tr>`).join('')}</tbody></table>`:''}<p class="src">${dx?`12 months to ${monthYear(V.homes.dubai.through)}. Data Dubai, from Dubai Land Department records. Registered area, so not comparable with India.`:`${quarter(V.homes.india)}. National Housing Bank, from home loan valuations. Carpet area, so not comparable with Dubai.`}</p>`}
  sheet.scrollTop=0;sheet.inert=false;sheet.setAttribute('aria-label',x.n);veil.style.pointerEvents='auto';$$('body>header,body>main,body>footer').forEach(e=>e.inert=true);$('#shut').focus({preventScroll:true});sheetChart();slide.go({p:1});
}
export function sheetChart(){
  const el=$('#splot');if(!el||!shown)return;const s=share(shown),a=s?null:home(shown);
  if(a){const X=a.h.map(p=>MS(p[0]));return chart(el,{x:X,lines:[{v:a.h.map(p=>p[1])}],fy:v=>whole(v,a.c),fx:t=>day(t,{month:'long',year:'numeric'}),ticks:dateTicks(X,3),area:true})}
  const f=v=>money(v,s.c);if(crange==='1D'){const hs=hoursOf(s.m,s.session);return chart(el,{x:s.day.t,from:hs[0],to:hs[1],lines:[{v:s.day.v}],base:s.v,fy:f,fx:t=>clock(t)+' Doha',ticks:hourTicks(hs[0],hs[1]),area:true})}
  const c=V.cal[s.m],k=since(c,s.h,{'1M':1,'3M':3,'1Y':12}[crange]),J=c.map((_,i)=>i).filter(i=>i>=k&&s.h[i]!=null),X=J.map(i=>MS(c[i]));chart(el,{x:X,lines:[{v:J.map(i=>s.h[i])}],fy:f,fx:t=>day(t),ticks:dateTicks(X),area:true});
}
export function shut(){if(!shown)return;shown=null;slide.go({p:0});sheet.inert=true;veil.style.pointerEvents='none';$$('body>header,body>main,body>footer').forEach(e=>e.inert=false);if(prior?.isConnected)prior.focus({preventScroll:true})}
veil.addEventListener('click',shut);
sheet.addEventListener('click',async e=>{const b=e.target.closest('[data-unfollow]');if(!b||b.disabled)return;b.disabled=true;
  const why=await unfollowShare(b.dataset.unfollow);if(why&&b.isConnected){b.disabled=false;b.insertAdjacentHTML('afterend',`<span class="cond" role="alert">${esc(why)}</span>`)}});for(const n of['wheel','touchmove'])veil.addEventListener(n,e=>e.preventDefault(),{passive:false});
