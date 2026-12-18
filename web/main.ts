// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from './lib/format.ts';
import { toggleCmp, toggleStar, hooks, put as take, LIVE, hh, TODAY } from './state.ts';
import { beat, forget, reveal } from './parts.ts';
import { openSheet, sheetChart, shut, shown, slide } from './sheet.ts';
import { find, search } from './search.ts';
import { offline } from './note.ts';
import { spring } from './lib/spring.ts';
import { Today } from './views/today.ts';
import { Markets } from './views/markets.ts';
import { Shares } from './views/shares.ts';
import { Property } from './views/property.ts';
import { Sources } from './views/sources.ts';
import type { Base, Live } from '../src/api.ts';

document.addEventListener('click',e=>{const b=e.target.closest('[data-star],[data-cmp],[data-find],[data-go],[data-open],#shut,#opener');if(!b)return;const d=b.dataset;
  if(b.id==='shut')shut();else if(b.id==='opener')search();else if(d.star)toggleStar(d.star);else if(d.cmp)toggleCmp(d.cmp);else if(d.find)search(d.find);else if(d.go)location.hash=d.go;else if(d.open&&!find.open)openSheet(d.open)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&shown&&!find.open)shut();else if((e.key==='/'&&!/INPUT/.test(e.target.tagName)||e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))&&!find.open){e.preventDefault();search()}});

setInterval(beat,1000);

/* glass lens behind the current tab */
const tabs=$$('#tabs a'),lens=spring({x:0,w:80},a=>{const l=$('#tabs .lens');l.style.transform=`translateX(${a.x.toFixed(1)}px)`;l.style.width=Math.max(0,a.w).toFixed(1)+'px'});
const tab=now=>{const a=tabs.find(a=>a.hasAttribute('aria-current'));if(a)lens.go({x:a.offsetLeft,w:a.offsetWidth},now)};

/* router */
const VIEWS={today:Today,markets:Markets,shares:Shares,property:Property,sources:Sources},main=$('#view');let view=null,turn=0;
function route(){
  const[,n='today',arg='']=(location.hash||'#/today').split('/'),name=VIEWS[n]?n:'today',v=VIEWS[name],a=decodeURIComponent(arg),first=!view;if(shown)shut();
    tabs.forEach(t=>t.getAttribute('href')==='#/'+name?t.setAttribute('aria-current','page'):t.removeAttribute('aria-current'));tab(first);
  const my=++turn,put=()=>{if(my!==turn)return;view?.leave?.();forget();view=v;main.innerHTML=v.html(a);main.classList.remove('out');scrollTo(0,0);v.mount(a);reveal();beat();document.title=({today:'Today',markets:'Markets',shares:'Shares',property:'Property',sources:'Sources'})[name]+' | Soumil';if(!first)main.focus({preventScroll:true})};
  if(first||CALM)put();else{main.classList.add('out');setTimeout(put,170)}
}
addEventListener('hashchange',route);let rz,wide=innerWidth;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{tab(true);if(innerWidth!==wide){wide=innerWidth;view?.size?.();sheetChart();slide.go({p:shown?1:0},true)}},120)});
/* ================= DATA ================= */
// Prices come from our own Worker only. The Worker reads each market at most every five minutes, so the page
// asks every five minutes while it is shown, at once when the Worker says more markets are due, when a market
// opens or closes, and as soon as the page is shown again.
const EVERY=5*60_000,off=$('#off'),checked=()=>LIVE?Math.max(0,...Object.values(LIVE.quotes).map(q=>q.fetchedAt)):0;
const stamp=()=>{const f=checked();$('#stamp').textContent=f?`Prices checked ${day(f,{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Qatar'})}, ${clock(hh(f))} in Doha. For tracking, not for placing trades.`:'No prices checked yet. For tracking, not for placing trades.'};

// New prices redraw the screen in place, except while Soumil is typing, dragging, searching or reading a detail.
let held=false,pending=false,due=0,retry=0;
addEventListener('pointerdown',()=>{held=true},true);
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>{held=false;if(pending)setTimeout(redraw,300)},true);
function redraw(){
  if(!view)return;
  if(held||shown||find.open||document.activeElement?.matches('input,select,textarea')){pending=true;clearTimeout(retry);if(!held)retry=setTimeout(redraw,2000);return}
  pending=false;const y=scrollY,a=decodeURIComponent(location.hash.split('/')[2]||'');
  view.leave?.();main.innerHTML=view.html(a);view.mount(a);$$('.rise').forEach(e=>e.classList.add('seen'));beat();scrollTo(0,y);
}
hooks.starred=()=>{if(view===Today)Today.stars();if(view===Shares)Shares.t.rows(Shares.rows())};
hooks.compared=full=>{if(full){if(view!==Shares)location.hash='#/shares';return}if(view===Shares)Shares.cmp()};
hooks.due=()=>{if(!due)due=setTimeout(()=>{due=0;pull(true)},1500)};
hooks.refresh=()=>pull(true);
hooks.left=id=>{if(shown===id)shut()};

const get=async(u:string):Promise<any>=>{const r=await fetch(u,{headers:{accept:'application/json'}});if(!r.ok)throw new Error(r.status===403?'This page is private.':'The prices could not load. Try again in a minute.');return r.json()};
let seen='',timer=0;
// A failed request means offline, or a login that has run out: Cloudflare then sends every request to its
// login page on another address, which the browser refuses. Asking again without following tells them apart.
async function unreachable(){
  try{const r=await fetch('/api/live',{redirect:'manual',cache:'no-store',headers:{accept:'application/json'}});
    if(r.type==='opaqueredirect'||r.status===401||r.status===403)return'Your login has expired. Reload the page to sign in again.'}catch{/* offline */}
  const f=checked();return f?offline(f,TODAY):'You are offline.';
}
async function pull(force=false){
  clearTimeout(timer);
  if(document.hidden&&view)return;
  try{
    const[b,l]:[Base,Live]=await Promise.all([get('/api/base'),get('/api/live')]),sig=JSON.stringify([b.shares,b.history,b.property,b.rates,l.quotes,l.sources,l.stars]);
    take(b,l);stamp();off.hidden=true;
    if(!view)route();else if(sig!==seen||force)redraw();
    seen=sig;timer=setTimeout(pull,l.more?1500:EVERY);
  }catch(e){
    // The page keeps what it last loaded and says how old it is.
    if(!view)main.innerHTML=`<h1 class="bi">${esc(e.message)}</h1>`;
    else{off.textContent=e instanceof TypeError?await unreachable():e.message;off.hidden=false}
    timer=setTimeout(pull,60000);
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});
pull();document.fonts?.ready.then(()=>{tab(true);view?.size?.()});
