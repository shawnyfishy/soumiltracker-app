// Moved from the approved mockup (design/mockup). Typed loosely: see web/tsconfig.json.
export const $=(s:string,r:ParentNode=document):any=>r.querySelector(s),$$=(s:string,r:ParentNode=document):any[]=>[...r.querySelectorAll(s)];
export const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
// A missing figure shows as a dash rather than breaking the screen.
export const none=n=>n==null||!Number.isFinite(n);
export const num=(n,d=2)=>none(n)?'–':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
export const pct=(a,b)=>(a/b-1)*100,dir=c=>c==null?'flat':Math.abs(c)<.005?'flat':c>0?'up':'down';
export const chg=(c,d=2)=>{if(c==null)return'<span class="sr">no figure</span>–';const k=dir(c);return k==='flat'?'0%':`<i class="ar${k==='down'?' dn':''}"></i><span class="sr">${k} </span>${num(Math.abs(c),d)}%`};
export const col=(c,d)=>`<span class="${dir(c)}">${chg(c,d)}</span>`;
export const SYM={QAR:'QAR ',AED:'AED ',INR:'₹',USD:'$'},RATE:Record<string,number>={QAR:1,AED:1,INR:1,USD:1}; // filled when prices arrive
export const money=(v,c)=>SYM[c]+num(v,v<10&&(c==='QAR'||c==='AED')?3:2);
export const whole=(v,c)=>v==null?'–':SYM[c]+Math.round(v).toLocaleString(c==='INR'?'en-IN':'en-US');
export const big=v=>none(v)?'–':v>=1e7?(v/1e6).toFixed(1)+'M':v>=1e6?(v/1e6).toFixed(2)+'M':v>=1e4?Math.round(v/1e3)+'K':v.toLocaleString('en-US');
export const MS=s=>+new Date((s.length===7?s+'-15':s)+'T12:00');
export const day=(s,o:Intl.DateTimeFormatOptions={day:'numeric',month:'short',year:'numeric'})=>new Date(typeof s==='number'?s:MS(s)).toLocaleDateString('en-GB',o).replace('Sept','Sep');
export const clock=h=>{const m=Math.floor((((h%24)+24)%24)*60+1e-6);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
export const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mixc=(a,b,t)=>a.map((v,i)=>Math.round(mix(v,b[i],t)));
export const lum=c=>{const[r,g,b]=c.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
export const say=(el,t)=>{if(!el||el.dataset.t===t)return;el.dataset.t=t;el.innerHTML=`<span class="sr">${esc(t)}</span><span aria-hidden="true">${[...t].map((c,i)=>`<span class="ch" style="animation-delay:${i*16}ms">${esc(c)}</span>`).join('')}</span>`};
export const join=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0];
export const N=n=>none(n)?'–':n.toLocaleString('en-US');
