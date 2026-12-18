// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from './lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from './lib/pieces.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from './state.ts';
import { openSheet } from './sheet.ts';
import { toggleCmp, followShare } from './state.ts';

/* ================= SEARCH ================= */
export const find=$('#find'),q=$('#q'),hits=$('#hits');let mode='open',sel=0;
// When nothing followed matches, our server asks Yahoo Finance for shares that could be followed.
let away=[],asked='',looking=false,said='',busy=false,wait=0;
async function further(typed){looking=true;try{const r=await fetch('/api/find?q='+encodeURIComponent(typed),{headers:{accept:'application/json'}});const L=r.ok?await r.json():[];if(asked===typed)away=Array.isArray(L)?L:[]}catch{if(asked===typed)away=[]}if(asked===typed){looking=false;look()}}
const far=()=>away.length?`<p>Not followed yet</p>${away.map(x=>`<button type="button" class="row hit" role="option" data-hit="follow:${esc(x.symbol)}"><span class="o">${flag(x.market)}</span><span><b>${esc(x.name)}</b><small>${esc(x.code)}, ${esc(x.market)}</small></span><span class="fol">Follow</span></button>`).join('')}`:'';
async function follow(symbol){if(busy)return;busy=true;said='';const name=away.find(x=>x.symbol===symbol)?.name||symbol;hits.insertAdjacentHTML('beforeend',`<p class="wait" role="status">Following ${esc(name)}…</p>`);
  const why=await followShare(symbol);busy=false;if(why){said=why;look();return}find.close();openSheet(symbol)}
export const hit=x=>`<button type="button" class="row hit" role="option" data-hit="${esc(x.id)}">${x.go?`<span class="o">${flag(x.n)}</span>`:dot(x.s?x.h:x.h.map(p=>p[1]))}<span><b>${esc(x.n)}</b><small>${x.go?'Market':x.s?`${esc(x.s)}, ${esc(x.m)}`:`Homes, ${x.m}`}</small></span><span>${x.go?num(MAIN[x.n].p):x.s?money(x.p,x.c):whole(x.p,x.c)}<br><small class="${dir(x.go?MAIN[x.n].d:x.s?x.d:x.y)}">${chg(x.go?MAIN[x.n].d:x.s?x.d:x.y,x.s||x.go?2:1)}</small></span></button>`;
export const every=()=>[...ORDER.map(n=>({id:'#/markets/'+encodeURIComponent(n),n,go:1,k:n+' '+MAIN[n].n})),...SH.map(s=>({...s,k:`${s.n} ${s.s} ${s.f} ${s.m}`})),...DXB.map(a=>({...a,k:a.n+' Dubai homes property'})),...IND.map(a=>({...a,k:a.n+' India homes property'}))].map(x=>({...x,k:x.k.toLowerCase()}));
export function look(){const ALLOF=every(),t=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean),P=mode==='cmp'?ALLOF.filter(x=>x.s&&!cmp.some(c=>c[0]===x.id)):ALLOF,L=t.length?P.filter(x=>t.every(w=>x.k.includes(w))).sort((a,b)=>b.k.startsWith(t[0])-a.k.startsWith(t[0])).slice(0,30):mode==='cmp'?P.slice(0,30):[...[...stars].map(id=>P.find(x=>x.id===id)).filter(Boolean),...P.filter(x=>x.go)];
  const typed=q.value.trim();
  if(mode==='open'&&!L.length&&typed.length>=2){if(asked!==typed){asked=typed;away=[];looking=true;clearTimeout(wait);wait=setTimeout(()=>further(typed),300)}}else{asked='';away=[];looking=false;clearTimeout(wait)}
  hits.innerHTML=(t.length?'':`<p>${mode==='cmp'?'Pick a share to add':'Starred and markets'}</p>`)+(L.map(hit).join('')||far()||`<p>Nothing matches “${esc(q.value)}”. ${looking?'Looking for shares not followed yet…':'Try a company name, its short code or a Dubai area.'}</p>`)+(said?`<p class="err" role="alert">${esc(said)}</p>`:'');sel=0;mark()}
export const mark=()=>{const L=$$('.hit',hits);L.forEach((b,i)=>b.setAttribute('aria-selected',i===sel));L[sel]?.scrollIntoView({block:'nearest'})};
export const search=(m='open')=>{mode=m;q.value='';said='';look();find.showModal();q.focus()};
export const choose=id=>{if(id.startsWith('follow:'))return follow(id.slice(7));find.close();if(id.startsWith('#'))location.hash=id;else if(mode==='cmp')toggleCmp(id);else openSheet(id)};
q.addEventListener('input',look);find.addEventListener('click',e=>{const b=e.target.closest('[data-hit]');if(b)choose(b.dataset.hit);else if(e.target===find)find.close()});
find.addEventListener('keydown',e=>{const n=$$('.hit',hits).length,k={ArrowDown:1,ArrowUp:-1}[e.key];if(k&&n){e.preventDefault();sel=(sel+k+n)%n;mark()}else if(e.key==='Enter'&&e.target===q){e.preventDefault();const b=$$('.hit',hits)[sel];if(b)choose(b.dataset.hit)}});
