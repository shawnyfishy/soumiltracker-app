// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from './lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from './lib/pieces.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from './state.ts';
import { openSheet } from './sheet.ts';
import { toggleCmp } from './state.ts';

/* ================= SEARCH ================= */
export const find=$('#find'),q=$('#q'),hits=$('#hits');let mode='open',sel=0;
export const hit=x=>`<button type="button" class="row hit" role="option" data-hit="${esc(x.id)}">${x.go?`<span class="o">${flag(x.n)}</span>`:dot(x.s?x.h:x.h.map(p=>p[1]))}<span><b>${esc(x.n)}</b><small>${x.go?'Market':x.s?`${esc(x.s)}, ${esc(x.m)}`:`Homes, ${x.m}`}</small></span><span>${x.go?num(MAIN[x.n].p):x.s?money(x.p,x.c):whole(x.p,x.c)}<br><small class="${dir(x.go?MAIN[x.n].d:x.s?x.d:x.y)}">${chg(x.go?MAIN[x.n].d:x.s?x.d:x.y,x.s||x.go?2:1)}</small></span></button>`;
export const every=()=>[...ORDER.map(n=>({id:'#/markets/'+encodeURIComponent(n),n,go:1,k:n+' '+MAIN[n].n})),...SH.map(s=>({...s,k:`${s.n} ${s.s} ${s.f} ${s.m}`})),...DXB.map(a=>({...a,k:a.n+' Dubai homes property'})),...IND.map(a=>({...a,k:a.n+' India homes property'}))].map(x=>({...x,k:x.k.toLowerCase()}));
export function look(){const ALLOF=every(),t=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean),P=mode==='cmp'?ALLOF.filter(x=>x.s&&!cmp.some(c=>c[0]===x.id)):ALLOF,L=t.length?P.filter(x=>t.every(w=>x.k.includes(w))).sort((a,b)=>b.k.startsWith(t[0])-a.k.startsWith(t[0])).slice(0,30):mode==='cmp'?P.slice(0,30):[...[...stars].map(id=>P.find(x=>x.id===id)).filter(Boolean),...P.filter(x=>x.go)];
  hits.innerHTML=(t.length?'':`<p>${mode==='cmp'?'Pick a share to add':'Starred and markets'}</p>`)+(L.map(hit).join('')||`<p>Nothing matches “${esc(q.value)}”. Try a company name, its short code or a Dubai area.</p>`);sel=0;mark()}
export const mark=()=>{const L=$$('.hit',hits);L.forEach((b,i)=>b.setAttribute('aria-selected',i===sel));L[sel]?.scrollIntoView({block:'nearest'})};
export const search=(m='open')=>{mode=m;q.value='';look();find.showModal();q.focus()};
export const choose=id=>{find.close();if(id.startsWith('#'))location.hash=id;else if(mode==='cmp')toggleCmp(id);else openSheet(id)};
q.addEventListener('input',look);find.addEventListener('click',e=>{const b=e.target.closest('[data-hit]');if(b)choose(b.dataset.hit);else if(e.target===find)find.close()});
find.addEventListener('keydown',e=>{const n=$$('.hit',hits).length,k={ArrowDown:1,ArrowUp:-1}[e.key];if(k&&n){e.preventDefault();sel=(sel+k+n)%n;mark()}else if(e.key==='Enter'&&e.target===q){e.preventDefault();const b=$$('.hit',hits)[sel];if(b)choose(b.dataset.hit)}});
