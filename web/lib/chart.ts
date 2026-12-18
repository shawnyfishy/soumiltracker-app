// Moved from the approved mockup (design/mockup). Typed loosely: see web/tsconfig.json.
import { $, clamp, clock, day, esc, num } from './format.ts';

export let grads=0;
export function chart(el,o){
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
export const dateTicks=(X,n=innerWidth<700?3:4)=>X.at(-1)-X[0]>2e11?[...Array(40)].map((_,i)=>2000+i*2).map(y=>[+new Date(y,0,1),y]).filter(([t])=>t>=X[0]&&t<=X.at(-1)):[...Array(n)].map((_,i)=>{const t=X[0]+(X.at(-1)-X[0])*i/(n-1),d=X.at(-1)-X[0];return[t,day(t,d<1e10?{day:'numeric',month:'short'}:d<2e11?{month:'short',year:'numeric'}:{year:'numeric'})]});
export const hourTicks=(a,b)=>{const r=[];for(let h=Math.ceil(a);h<=b+.01;h+=b-a>5?2:1)r.push([h,clock(h)]);return r};
