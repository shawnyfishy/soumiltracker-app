'use strict';
/* Shared pieces: formatting, springs, charts, flags, clocks. */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],D=window.D;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const num=(n,d=2)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(a,b)=>(a/b-1)*100,dir=c=>c==null?'flat':Math.abs(c)<.005?'flat':c>0?'up':'down';
const chg=(c,d=2)=>{if(c==null)return'<span class="sr">no figure</span>–';const k=dir(c);return k==='flat'?'0%':`<i class="ar${k==='down'?' dn':''}"></i><span class="sr">${k} </span>${num(Math.abs(c),d)}%`};
const col=(c,d)=>`<span class="${dir(c)}">${chg(c,d)}</span>`;
const SYM={QAR:'QAR ',AED:'AED ',INR:'₹',USD:'$'},RATE={QAR:1,AED:D.fx.AED.r,INR:D.fx.INR.r,USD:D.fx.USD.r};
const money=(v,c)=>SYM[c]+num(v,v<10&&(c==='QAR'||c==='AED')?3:2);
const whole=(v,c)=>v==null?'–':SYM[c]+Math.round(v).toLocaleString(c==='INR'?'en-IN':'en-US');
const big=v=>v>=1e7?(v/1e6).toFixed(1)+'M':v>=1e6?(v/1e6).toFixed(2)+'M':v>=1e4?Math.round(v/1e3)+'K':v.toLocaleString('en-US');
const MS=s=>+new Date((s.length===7?s+'-15':s)+'T12:00');
const day=(s,o={day:'numeric',month:'short',year:'numeric'})=>new Date(typeof s==='number'?s:MS(s)).toLocaleDateString('en-GB',o).replace('Sept','Sep');
const clock=h=>{const m=Math.floor((((h%24)+24)%24)*60+1e-6);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mixc=(a,b,t)=>a.map((v,i)=>Math.round(mix(v,b[i],t)));
const lum=c=>{const[r,g,b]=c.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const say=(el,t)=>{if(!el||el.dataset.t===t)return;el.dataset.t=t;el.innerHTML=`<span class="sr">${esc(t)}</span><span aria-hidden="true">${[...t].map((c,i)=>`<span class="ch" style="animation-delay:${i*16}ms">${esc(c)}</span>`).join('')}</span>`};

/* springs tuned to the reference: half way at 90ms, settled by 400ms with a hair of overshoot */
const springs=new Set;let raf=0,last=0;
function tick(t){const dt=Math.min(.032,(t-last)/1e3||.016);last=t;for(const s of springs){let rest=true;const n=Math.max(1,Math.round(dt/.004)),h=dt/n;for(const k in s.to){for(let i=0;i<n;i++){s.v[k]+=(-s.k*(s.at[k]-s.to[k])-s.c*s.v[k])*h;s.at[k]+=s.v[k]*h}if(Math.abs(s.v[k])>.02||Math.abs(s.at[k]-s.to[k])>.002)rest=false;else{s.at[k]=s.to[k];s.v[k]=0}}s.draw(s.at);if(rest){springs.delete(s);s.done?.()}}raf=springs.size?requestAnimationFrame(tick):0}
const spring=(at,draw,k=360,c=32)=>{const s={at:{...at},to:{...at},v:Object.fromEntries(Object.keys(at).map(x=>[x,0])),draw,k,c,go(to,now){Object.assign(s.to,to);if(CALM||now){Object.assign(s.at,s.to);for(const q in s.v)s.v[q]=0;draw(s.at);s.done?.();return}springs.add(s);if(!raf){last=performance.now();raf=requestAnimationFrame(tick)}}};draw(s.at);return s};

/* pictures */
const FLAG={Qatar:'<path fill="#fff" d="M0 0h25v25H0z"/><path fill="#8a1538" d="M25 0H8l3 1.400-3 2.800 3 2.700-3 2.800 3 2.800-3 2.800 3 2.700-3 2.800 3 2.800-3 1.400h17z"/>',Dubai:'<path fill="#00732f" d="M0 0h25v8.300H0z"/><path fill="#fff" d="M0 8.300h25v8.400H0z"/><path d="M0 16.700h25V25H0z"/><path fill="#e4002b" d="M0 0h8v25H0z"/>',India:'<path fill="#ff9933" d="M0 0h25v8.300H0z"/><path fill="#fff" d="M0 8.300h25v8.400H0z"/><path fill="#128807" d="M0 16.700h25V25H0z"/><circle cx="12.500" cy="12.500" r="3" fill="none" stroke="#000080"/>',USA:'<path fill="#fff" d="M0 0h25v25H0z"/><path stroke="#b22234" stroke-width="1.930" d="M0 1h25M0 4.850h25M0 8.700h25M0 12.500h25M0 16.400h25M0 20.200h25M0 24h25"/><path fill="#3c3b6e" d="M0 0h13v13.400H0z"/><path stroke="#fff" stroke-dasharray="1 2" d="M2 3h10M3.500 5.500h8M2 8h10M3.500 10.500h8"/>'};FLAG['Abu Dhabi']=FLAG.Dubai;
const flag=m=>`<svg class="flag" viewBox="0 0 25 25" aria-hidden="true">${FLAG[m]}</svg>`;
const path=(v,W,H,pad=1)=>{v=v.filter(x=>x!=null);const a=Math.min(...v),b=Math.max(...v);return'M'+v.map((q,i)=>(i/(v.length-1)*W).toFixed(1)+' '+(H-pad-(q-a)/(b-a||1)*(H-2*pad)).toFixed(1)).join('L')};
const thin=(v,n)=>{v=v.filter(x=>x!=null);const s=Math.max(1,Math.floor(v.length/n));return v.filter((_,i)=>(v.length-1-i)%s===0)};
const dot=v=>`<span class="o"><svg viewBox="0 0 26 18" aria-hidden="true"><path d="${path(thin(v,18),26,18)}" fill="none" stroke="#191919" stroke-width="1.600" stroke-linejoin="round" stroke-linecap="round"/></svg></span>`;
const spark=v=>`<svg class="sp" viewBox="0 0 92 26" aria-hidden="true"><path d="${path(thin(v,46),92,26)}"/></svg>`;
const teeth='<svg class="teeth" viewBox="0 0 10 90" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="M0 0L10 5 0 10 10 15 0 20 10 25 0 30 10 35 0 40 10 45 0 50 10 55 0 60 10 65 0 70 10 75 0 80 10 85 0 90z"/></svg>';
const STAR='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.300l2.400 4.900 5.300.800-3.900 3.800.900 5.400-4.700-2.600-4.700 2.600.900-5.400L2.300 8l5.300-.800z"/></svg>',PLUS='<svg viewBox="0 0 16 16" aria-hidden="true"><path class="pl" d="M8 3v10M3 8h10"/><path class="ck" d="M3.500 8.400l3 3 6-6.600"/></svg>',CROSS='<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9"/></svg>';
const seg=(id,items,on,cls='')=>`<div class="seg ${cls}" id="${id}" role="group" style="--n:${items.length};--k:${Math.max(0,items.findIndex(i=>i[0]===on))}"><i></i>${items.map(([v,t])=>`<button type="button" data-seg="${v}" aria-pressed="${v===on}">${t||v}</button>`).join('')}</div>`;
const wire=(id,fn)=>{const el=$('#'+id);el?.addEventListener('click',e=>{const b=e.target.closest('[data-seg]');if(!b||b.getAttribute('aria-pressed')==='true')return;const a=$$('button',el);el.style.setProperty('--k',a.indexOf(b));a.forEach(x=>x.setAttribute('aria-pressed',x===b));fn(b.dataset.seg)})};

/* analog clock; hands are turned by beat() */
let faces=0;
const face=(city,off,h,note='')=>{h=(((h+off)%24)+24)%24;const dk=h<6||h>=18,i=dk?'#f5f5f5':'#222',f=dk?['#2d2d2d','#131313']:['#fff','#ecebe8'],k='f'+faces++;
  return`<div class="${dk?'dk':''}"><svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${k}" x2="0" y2="1"><stop stop-color="${f[0]}"/><stop offset="1" stop-color="${f[1]}"/></linearGradient></defs><circle cx="60" cy="60" r="50" fill="url(#${k})" stroke="${dk?'#777':'#d6d6d4'}"/>${[...Array(60)].map((_,n)=>n%5?`<path d="M60 14v2.500" stroke="${i}" stroke-width=".6" opacity=".5" transform="rotate(${n*6} 60 60)"/>`:`<path d="M60 14v6" stroke="${i}" stroke-width="1.600" transform="rotate(${n*6} 60 60)"/>`).join('')}<g class="hh" data-off="${off}"><path d="M60 65V36" stroke="${i}" stroke-width="3.400" stroke-linecap="round"/><path d="M60 67V22" stroke="${i}" stroke-width="2.300" stroke-linecap="round"/><path d="M60 70V19" stroke="#c99b3a" stroke-width="1.200"/></g><circle cx="60" cy="60" r="2.800" fill="#c99b3a"/></svg>${esc(city)}<b data-time="${off}"></b>${note}</div>`};

/* one line chart for everything. o: x[], lines[{v,color,name}], fy, fx, ticks[[x,label]], base, band[[lo],[hi]], area */
const plot=(id,label)=>`<div class="plot" id="${id}" tabindex="0" role="img" aria-label="${esc(label)} Use the arrow keys to read values."><svg></svg><div class="tip"></div></div>`;
let grads=0;
function chart(el,o){
  if(!el)return;const W=el.clientWidth,H=el.clientHeight;if(!W)return;
  const svg=$('svg',el),tip=$('.tip',el),X=o.x,L=o.lines,all=L.flatMap(l=>l.v).concat(o.band?o.band.flat():[],o.base??[]).filter(v=>v!=null);
  let lo=Math.min(...all),hi=Math.max(...all);const raw=(hi-lo||Math.abs(hi)*.02||1)/(H>=280?4.6:3),m=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(k=>k*m).find(k=>k>=raw);lo=Math.floor(lo/st+1e-9)*st;hi=Math.ceil(hi/st-1e-9)*st;
  const dec=st<.1?2:st<1?1:st<10&&st%1?1:0,fv=o.fa||(v=>num(v,dec)),l=Math.max(fv(hi).length,fv(lo).length)*7.3+12,b=28,x0=o.from??X[0],x1=o.to??X.at(-1),x=t=>l+(t-x0)/(x1-x0||1)*(W-l-8),y=v=>10+(hi-v)/(hi-lo)*(H-b-10),g='g'+grads++;
  let s=`<defs><linearGradient id="${g}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".16"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`;
  for(let v=lo;v<=hi+st/9;v+=st)s+=`<path d="M${l} ${y(v).toFixed(1)}H${W}" stroke="currentColor" stroke-opacity=".09"/><text x="${l-10}" y="${(y(v)+4).toFixed(1)}" text-anchor="end">${fv(v)}</text>`;
  const T=W<440&&o.ticks.length>3?o.ticks.filter((_,i,a)=>i===0||i===a.length-1||i===Math.floor((a.length-1)/2)):o.ticks;T.forEach(([t,n],i)=>s+=`<text x="${x(t).toFixed(1)}" y="${H-5}" text-anchor="${i?(i===T.length-1&&x(t)>W-40?'end':'middle'):x(t)<l+20?'start':'middle'}">${n}</text>`);
  const P=v=>{let d='',up=true;v.forEach((q,i)=>{if(q==null)return;d+=(up?'M':'L')+x(X[i]).toFixed(1)+' '+y(q).toFixed(1);up=false});return d};
  if(o.band){const[p,q]=o.band;s+=`<path class="af" d="${P(p)}L${q.map((v,i)=>x(X[i]).toFixed(1)+' '+y(v).toFixed(1)).reverse().join('L')}Z" fill="${o.bandc||'currentColor'}" fill-opacity=".22"/>`}
  if(o.base!=null)s+=`<path d="M${l} ${y(o.base)}H${W}" stroke="currentColor" stroke-opacity=".55" stroke-dasharray="3 4"/>`;
  L.forEach((n,k)=>{const c=n.color||'currentColor',d=P(n.v),e=n.v.findLastIndex(v=>v!=null),f=n.v.findIndex(v=>v!=null);if(o.area&&!k)s+=`<path class="af" d="${d}L${x(X[e]).toFixed(1)} ${H-b}L${x(X[f]).toFixed(1)} ${H-b}Z" fill="url(#${g})"/>`;s+=`<path class="ln" pathLength="1" d="${d}" fill="none" stroke="${c}" stroke-width="2.100" stroke-linejoin="round" stroke-linecap="round"/><circle class="af" cx="${x(X[e])}" cy="${y(n.v[e])}" r="4.500" fill="${c}"/>`});
  s+=`<g class="h" visibility="hidden"><path stroke="currentColor" stroke-opacity=".35"/>${L.map(n=>`<circle r="5" fill="${n.color||'currentColor'}" stroke="#fff" stroke-width="1.500"/>`).join('')}</g>`;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;const G=$('.h',svg);let at=X.length-1;
  const show=i=>{at=clamp(i,0,X.length-1);while(at>0&&L.every(n=>n.v[at]==null))at--;const q=x(X[at]);G.setAttribute('visibility','visible');G.children[0].setAttribute('d',`M${q} 8V${H-b}`);L.forEach((n,k)=>{const c=G.children[k+1],v=n.v[at];c.setAttribute('visibility',v==null?'hidden':'inherit');if(v!=null){c.setAttribute('cx',q);c.setAttribute('cy',y(v))}});
    tip.innerHTML=L.length>1?`${L.map(n=>`<div><i style="background:${n.color}"></i>${esc(n.name)} <span style="font-weight:500">${n.v[at]==null?'–':o.fy(n.v[at])}</span></div>`).join('')}${o.fx(X[at])}`:`<b>${o.fy(L[0].v[at])}</b>${o.fx(X[at])}`;tip.style.display='block';const w=tip.offsetWidth/2;tip.style.left=clamp(q,l+w,Math.max(l+w,W-w))+'px';tip.style.top=(L.length>1?-6:Math.max(-16,y(L[0].v[at])-72))+'px'};
  const hide=()=>{G.setAttribute('visibility','hidden');tip.style.display='none'};hide();
  el.onpointermove=e=>{const t=e.clientX-el.getBoundingClientRect().left;let k=0,m=1e9;X.forEach((q,i)=>{const d=Math.abs(x(q)-t);if(d<m){m=d;k=i}});show(k)};
  el.onpointerleave=hide;el.onblur=hide;el.onfocus=()=>el.matches(':focus-visible')&&show(at);el.onkeydown=e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k){e.preventDefault();show(at+k)}};
}
const dateTicks=(X,n=innerWidth<700?3:4)=>X.at(-1)-X[0]>2e11?[...Array(40)].map((_,i)=>2000+i*2).map(y=>[+new Date(y,0,1),y]).filter(([t])=>t>=X[0]&&t<=X.at(-1)):[...Array(n)].map((_,i)=>{const t=X[0]+(X.at(-1)-X[0])*i/(n-1),d=X.at(-1)-X[0];return[t,day(t,d<1e10?{day:'numeric',month:'short'}:d<2e11?{month:'short',year:'numeric'}:{year:'numeric'})]});
const hourTicks=(a,b)=>{const r=[];for(let h=Math.ceil(a);h<=b+.01;h+=b-a>5?2:1)r.push([h,clock(h)]);return r};
