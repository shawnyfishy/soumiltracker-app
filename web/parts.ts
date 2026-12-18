// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from './lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from './lib/pieces.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from './state.ts';
import { tag, over } from './note.ts';

/* ---------- small templates ---------- */
export const star=s=>`<button type="button" class="star" data-star="${esc(s.id)}" aria-pressed="${stars.has(s.id)}" aria-label="Star ${esc(s.n)}">${STAR}</button>`;
export const add=s=>`<button type="button" class="add" data-cmp="${esc(s.id)}" aria-pressed="${cmp.some(c=>c[0]===s.id)}" aria-label="Compare ${esc(s.n)}">${PLUS}</button>`;
/** "on Thursday" beside a move that is not today's, or nothing. */
export const onDay=s=>s.session===TODAY&&!s.since?'':`<small class="tg"> ${esc(over(s,TODAY))}</small>`;
export const mover=s=>`<button type="button" class="row" data-open="${esc(s.id)}">${dot(s.h)}<span><b>${esc(s.n)}</b><small>${esc(s.m)}</small></span><span>${money(s.p,s.c)}<br><small class="${dir(s.d)}">${chg(s.d)}</small>${onDay(s)}</span></button>`;
export const tile=s=>{const p=path(thin(s.h,60),240,110,8);return`<button type="button" class="tile t-${key(s.m)}" data-open="${esc(s.id)}"><svg viewBox="0 0 240 110" preserveAspectRatio="none" aria-hidden="true"><path d="${p}L240 110L0 110Z" fill="currentColor" opacity=".14"/><path d="${p}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg><span class="a">${esc(s.n)}<small>${esc(s.m)}</small></span><span class="n">${money(s.p,s.c)}</span><span class="d">${[s.d==null?'':chg(s.d)+' '+over(s,TODAY),tag(s,TODAY)??''].filter(Boolean).join(', ')}</span></button>`};
export const flip=m=>`<div class="flip" data-flip="${esc(m)}">${['days','hours','min','sec'].map(u=>`<span><b>00</b>${u}</span>`).join('')}</div>`;
export const heat=c=>{const k=clamp(c/4,-1,1);return`rgb(${mixc(hex('#efeeeb'),hex(k>0?'#86d3a8':'#f2a48f'),Math.abs(k)**.75)})`};
export const split=L=>{const r=L.filter(s=>dir(s.d)==='up').length,f=L.filter(s=>dir(s.d)==='down').length,u=L.length-r-f;return`<div class="split" aria-hidden="true">${r?`<i style="flex:${r};background:#3fa877"></i>`:''}${u?`<i style="flex:${u};background:#cfceca"></i>`:''}${f?`<i style="flex:${f};background:#e0684b"></i>`:''}</div><p class="splitkey"><span class="up">${r} rose</span><span>${u} unchanged</span><span class="down">${f} fell</span></p>`};

/* ---------- one sortable table for shares and areas ---------- */
// Sorting is remembered per table, so new prices do not undo it. Moving to another screen forgets it.
export const memo={};export const forget=()=>{for(const k in memo)delete memo[k]};
export function table(host,o){
  const mem=memo[host.id]??={};let sort=o.cols.some(c=>c.k===mem.sort)?mem.sort:o.sort,desc=mem.desc??o.desc??true,all=mem.all??!o.limit,rows=o.rows;
  const body=()=>{Object.assign(mem,{sort,desc,all});const c=o.cols.find(c=>c.k===sort),L=[...rows].sort((a,b)=>{const x=c.v(a),y=c.v(b);return x==null?1:y==null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*(desc?-1:1)}),S=all?L:L.slice(0,o.limit);
    $('tbody',host).innerHTML=S.map(r=>`<tr data-open="${esc(r.id)}">${o.cols.map(c=>`<td${c.c?` class="${c.c}"`:''}>${c.h(r)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${o.cols.length}" class="none">${o.empty||'Nothing here yet.'}</td></tr>`;
    $$('th',host).forEach((th,i)=>{const k=o.cols[i];k.k===sort?th.setAttribute('aria-sort',desc?'descending':'ascending'):th.removeAttribute('aria-sort')});
    $('.more',host).hidden=all||L.length<=o.limit;$('.more button',host).textContent=`Show all ${L.length}`};
  host.innerHTML=`<div class="tw"><table><thead><tr>${o.cols.map(c=>`<th scope="col"${c.c?` class="${c.c}"`:''}>${c.v?`<button type="button" data-k="${c.k}">${c.t}</button>`:`<span class="sr">${c.t}</span>`}</th>`).join('')}</tr></thead><tbody></tbody></table></div><div class="more"><button type="button" class="pill xs"></button></div>`;
  host.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b){const k=b.dataset.k;if(sort===k)desc=!desc;else{sort=k;desc=typeof o.cols.find(c=>c.k===k).v(rows[0]||o.rows[0])!=='string'}body()}else if(e.target.closest('.more button')){all=true;body()}});
  body();return{rows:r=>{rows=r;body()},body};
}
export const ui={riyals:false};
export const shareCols=()=>[
  {k:'n',t:'Company',v:s=>s.n,h:s=>`<div class="who">${star(s)}<span><button type="button" class="nm" data-open="${esc(s.id)}">${esc(s.n)}</button><small>${esc(s.s)}, ${esc(s.m)}</small></span></div>`},
  {k:'z',t:'Past year',c:'p2',h:s=>spark(s.h)},
  {k:'p',t:'Price',v:s=>s.q$,h:s=>ui.riyals?money(s.q$,'QAR'):money(s.p,s.c)},
  {k:'d',t:'Today',v:s=>s.d,h:s=>{const t=tag(s,TODAY);return col(s.d)+onDay(s)+(t?` <small class="tg">${esc(t)}</small>`:'')}},
  {k:'m1',t:'1 month',c:'p1',v:s=>s.m1,h:s=>col(s.m1,1)},
  {k:'m3',t:'3 months',c:'p3',v:s=>s.m3,h:s=>col(s.m3,1)},
  {k:'y1',t:'1 year',c:'p2',v:s=>s.y1,h:s=>col(s.y1,1)},
  {k:'r',t:'Year low to high',c:'p3',v:s=>(s.p-s.lo)/(s.hi-s.lo),h:s=>`<span class="rng" title="${esc(money(s.lo,s.c)+' to '+money(s.hi,s.c))}"><i style="left:${((s.p-s.lo)/(s.hi-s.lo)*100).toFixed(1)}%"></i></span>`},
  {k:'q',t:'Traded',c:'p3',v:s=>s.q*s.q$,h:s=>big(s.q)},
  {k:'x',t:'Compare',c:'p1 px',h:add}];

export const io=new IntersectionObserver(E=>E.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'}),reveal=()=>$$('.rise:not(.seen)').forEach(e=>io.observe(e));
export function beat(){
  const t=now();
  $$('.hh').forEach(g=>{const h=(((t+ +g.dataset.off)%24)+24)%24,p=g.children,s=h*3600%60;p[0].setAttribute('transform',`rotate(${h%12*30} 60 60)`);p[1].setAttribute('transform',`rotate(${h%1*360} 60 60)`);p[2].setAttribute('transform',`rotate(${Math.floor(s+.01)*6} 60 60)`)});
  $$('[data-time]').forEach(b=>b.textContent=clock(t+ +b.dataset.time));
  $$('[data-flip]').forEach(f=>{const left=Math.max(0,Math.round((when(f.dataset.flip)[1]-nowMs())/1000)),v=[left/86400,left/3600%24,left/60%60,left%60];if(!left)hooks.due();$$('b',f).forEach((b,i)=>{const x=String(Math.floor(v[i])).padStart(2,'0');if(b.textContent!==x)b.innerHTML=`<span class="ch">${x}</span>`})});
}
