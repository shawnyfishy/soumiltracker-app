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
import type { Base, Live } from '../src/api.ts';

document.addEventListener('click',e=>{const b=e.target.closest('[data-star],[data-cmp],[data-find],[data-go],[data-open],#shut,#opener');if(!b)return;const d=b.dataset;
  if(b.id==='shut')shut();else if(b.id==='opener')search();else if(d.star)toggleStar(d.star);else if(d.cmp)toggleCmp(d.cmp);else if(d.find)search(d.find);else if(d.go)location.hash=d.go;else if(d.open&&!find.open)openSheet(d.open)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&shown&&!find.open)shut();else if((e.key==='/'&&!/INPUT/.test(e.target.tagName)||e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))&&!find.open&&!locked){e.preventDefault();search()}});

setInterval(beat,1000);

/* glass lens behind the current tab */
const tabs=$$('#tabs a'),lens=spring({x:0,w:80},a=>{const l=$('#tabs .lens');l.style.transform=`translateX(${a.x.toFixed(1)}px)`;l.style.width=Math.max(0,a.w).toFixed(1)+'px'});
const tab=now=>{const a=tabs.find(a=>a.hasAttribute('aria-current'));if(a)lens.go({x:a.offsetLeft,w:a.offsetWidth},now)};

/* router */
const VIEWS={today:Today,markets:Markets,shares:Shares,property:Property},main=$('#view');let view=null,turn=0,locked=false;
function route(){
  if(locked)return;
  const[,n='today',arg='']=(location.hash||'#/today').split('/'),name=VIEWS[n]?n:'today',v=VIEWS[name],a=decodeURIComponent(arg),first=!view;if(shown)shut();
    tabs.forEach(t=>t.getAttribute('href')==='#/'+name?t.setAttribute('aria-current','page'):t.removeAttribute('aria-current'));tab(first);
  const my=++turn,put=()=>{if(my!==turn)return;view?.leave?.();forget();view=v;main.innerHTML=v.html(a);main.classList.remove('out');scrollTo(0,0);v.mount(a);reveal();beat();document.title=({today:'Today',markets:'Markets',shares:'Shares',property:'Property'})[name]+' | Soumil';if(!first)main.focus({preventScroll:true})};
  if(first||CALM)put();else{main.classList.add('out');setTimeout(put,170)}
}
addEventListener('hashchange',route);let rz,wide=innerWidth;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{tab(true);if(innerWidth!==wide){wide=innerWidth;view?.size?.();sheetChart();slide.go({p:shown?1:0},true)}},120)});
/* ================= DATA ================= */
// Prices come from the app's own server only. It reads each market at most every five minutes, so the page
// asks every five minutes while it is shown, at once when the server says more is due, when a market opens
// or closes, and as soon as the page is shown again.
const EVERY=5*60_000,off=$('#off'),checked=()=>LIVE?Math.max(0,...Object.values(LIVE.quotes).map(q=>q.fetchedAt)):0;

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

class SignIn extends Error {}
const get=async(u:string):Promise<any>=>{const r=await fetch(u,{headers:{accept:'application/json'}});if(r.status===401)throw new SignIn();if(!r.ok)throw new Error(r.status===403?'This page is private.':'The prices could not load. Try again in a minute.');return r.json()};
let seen='',timer=0;

/* The password, asked for on the first visit and again whenever the sign-in has run out. Nothing else is shown
   or reachable until the server says yes, then the page loads where Soumil was. */
function lock(){
  if(locked)return;locked=true;clearTimeout(timer);if(shown)shut();if(find.open)find.close();
  view?.leave?.();forget();view=null;off.hidden=true;document.body.classList.add('locked');document.title='Soumil';
  main.innerHTML=`<form class="lock" id="lock"><h1 class="bi">Enter your password.</h1>
    <label class="field bi" style="--i:1"><span class="sr">Password</span><input id="pw" type="password" autocomplete="current-password" required></label>
    <button class="pill sm bi" style="--i:2">Open</button><p class="said" id="said" role="alert"></p></form>`;
  const form=$('#lock'),pw=$('#pw'),said=$('#said'),go=$('#lock button');pw.focus();
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(go.disabled)return;go.disabled=true;said.textContent='';
    try{
      const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:pw.value})});
      if(r.ok){locked=false;document.body.classList.remove('locked');main.innerHTML='';pull(true);return}
      said.textContent=(await r.json().catch(()=>null))?.error??'That did not work. Try again in a minute.';pw.select();
    }catch{said.textContent='You are offline. Try again when you are back online.'}
    go.disabled=false;
  });
}
async function pull(force=false){
  clearTimeout(timer);
  if(document.hidden&&view)return;
  try{
    const[b,l]:[Base,Live]=await Promise.all([get('/api/base'),get('/api/live')]),sig=JSON.stringify([b.shares,b.history,b.property,b.rates,l.quotes,l.sources,l.stars]);
    take(b,l);off.hidden=true;
    if(!view)route();else if(sig!==seen||force)redraw();
    seen=sig;timer=setTimeout(pull,l.more?1500:EVERY);
  }catch(e){
    if(e instanceof SignIn)return lock();
    // The page keeps what it last loaded and says how old it is.
    if(!view)main.innerHTML=`<h1 class="bi">${esc(e.message)}</h1>`;
    else{const f=checked();off.textContent=e instanceof TypeError?f?offline(f,TODAY):'You are offline.':e.message;off.hidden=false}
    timer=setTimeout(pull,60000);
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!locked)pull()});
pull();document.fonts?.ready.then(()=>{tab(true);view?.size?.()});
