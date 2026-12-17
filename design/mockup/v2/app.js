'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],D=window.D;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const num=(n,d=2)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(a,b)=>(a/b-1)*100,dir=c=>Math.abs(c)<.005?'flat':c>0?'up':'down';
const chg=(c,d=2)=>{const k=dir(c);return k==='flat'?'0%':`<i class="ar${k==='down'?' dn':''}"></i><span class="sr">${k} </span>${Math.abs(c).toFixed(d)}%`};
const SYM={QAR:'QAR ',AED:'AED ',INR:'₹',USD:'$'},QAR={QAR:1,AED:D.fx.AED,INR:D.fx.INR,USD:3.64};
const money=(v,c)=>SYM[c]+num(v,v<10&&(c==='QAR'||c==='AED')?3:2);
const whole=(v,c)=>SYM[c]+Math.round(v).toLocaleString(c==='INR'?'en-IN':'en-US');
const day=(s,o={day:'numeric',month:'short',year:'numeric'})=>new Date(s+'T12:00').toLocaleDateString('en-GB',o).replace('Sept','Sep');
const clock=h=>{const m=Math.floor(((h%24)+24)%24*60+1e-6);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};

/* ---------- facts about each market, all in Doha hours ---------- */
const M=D.days.map(d=>({...d,c:pct(d.price,d.prev),key:d.m.split(' ')[0]})),by=Object.fromEntries(M.map(m=>[m.m,m]));
const ORDER=['Qatar','Dubai','Abu Dhabi','India','USA'],CITY={Qatar:['Doha',0],Dubai:['Dubai',1],'Abu Dhabi':['Abu Dhabi',1],India:['Mumbai',2.5],USA:['New York',-8]};
const NEXTDAY={India:1,Dubai:1,'Abu Dhabi':1,Qatar:3,USA:1};            // 17 Dec is a Thursday: Qatar reopens Sunday
const ALL=Object.entries(D.shares).flatMap(([m,l])=>l.map(s=>({...s,m,kind:'shares',id:s.s,d:pct(s.p,s.v)})));
const HOMES=[...D.india.map(x=>({...x,m:'India',cur:'INR'})),...D.dubai.map(x=>({...x,m:'Dubai',cur:'AED'}))].map(x=>({...x,kind:'property',id:x.m+x.n}));
const t0=performance.now(),now=()=>D.now+(performance.now()-t0)/36e5;

/* ---------- the sentence ---------- */
(()=>{
  const w=x=>Math.abs(x)<.05?'flat':x>0?'closed higher':'closed lower',c=m=>w(by[m].c),g={};
  const P=[['Qatar',c('Qatar')],...(c('Dubai')===c('Abu Dhabi')?[['the UAE',c('Dubai')]]:[['Dubai',c('Dubai')],['Abu Dhabi',c('Abu Dhabi')]]),['India',c('India')]];
  for(const[n,v]of P)(g[v]??=[]).push(n);
  const s=Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([v,n])=>(n.length>1?n.slice(0,-1).join(', ')+' and '+n.at(-1):n[0])+' '+(v==='flat'?(n.length>1?'were flat':'was flat'):v)).join(', ');
  const u=by.USA;$('#say').textContent=s[0].toUpperCase()+s.slice(1);
  $('#next').textContent=`The USA is open and ${u.c>0?'up':'down'} ${Math.abs(u.c).toFixed(1)}%. Wall Street closes at midnight, and India opens next at ${clock(by.India.open)}.`;
})();

/* ---------- small drawings ---------- */
const spark=h=>{const v=h.slice(-64).filter((_,i,a)=>i%4===0||i===a.length-1).map(p=>p[1]),a=Math.min(...v),b=Math.max(...v);return`<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M${v.map((q,i)=>(i/(v.length-1)*24).toFixed(1)+' '+(15-(q-a)/(b-a||1)*14).toFixed(1)).join('L')}" fill="none" stroke="#191919" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`};
const line=(m,x0,x1,mid,amp)=>{const p=m.pts,a=p[0][0],b=p.at(-1)[0],lim=Math.max(...p.map(q=>Math.abs(pct(q[1],m.prev))));return{d:'M'+p.map(q=>(x0+(q[0]-a)/(b-a)*(x1-x0)).toFixed(1)+' '+(mid-pct(q[1],m.prev)/lim*amp).toFixed(1)).join('L'),ex:x1,ey:mid-pct(p.at(-1)[1],m.prev)/lim*amp}};
const tooth=(w,h,n=9)=>{let d='M0 0',s=h/n;for(let i=0;i<n;i++)d+=`L${w} ${(i+.5)*s}L0 ${(i+1)*s}`;return d+'Z'};
function art(m,W,H,mid,amp){
  const l=line(m,m.m==='Qatar'?W*.2:W*.1,W*.9,mid,amp),ink=/India|Dubai/.test(m.m)?'#2a1330':'#fff',pad=m.m==='Qatar'?W*.2:W*.1;
  const x=m.m==='Qatar'?`<path d="${tooth(W*.085,H)}" fill="#fff"/>`
   :m.m==='India'?`<circle cx="${W*.78}" cy="${mid+amp*.2}" r="${H*.3}" fill="#fff" opacity=".3"/>`
   :m.m==='Dubai'?`<g fill="#fff"><path opacity=".2" d="M0 ${H*.62}C${W*.25} ${H*.4} ${W*.42} ${H*.8} ${W*.66} ${H*.62}S${W*.92} ${H*.5} ${W} ${H*.56}V${H}H0Z"/><path opacity=".26" d="M0 ${H*.86}C${W*.2} ${H*.92} ${W*.45} ${H*.6} ${W*.7} ${H*.8}S${W*.94} ${H*.84} ${W} ${H*.76}V${H}H0Z"/></g>`
   :m.m==='Abu Dhabi'?`<g fill="none" stroke="#fff" opacity=".17" stroke-width="1.4">${[0,1,2,3].map(i=>`<path d="M0 ${H*(.5+i*.13)}q${W/8} ${-H*.06} ${W/4} 0t${W/4} 0t${W/4} 0t${W/4} 0"/>`).join('')}</g>`
   :`<g fill="#fff" opacity=".13">${[...Array(6)].map((_,i)=>`<rect y="${H*(.08+i*.165)}" width="${W}" height="${H*.075}"/>`).join('')}</g>`;
  return`<svg class="art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${x}<path d="M${pad} ${mid}H${W*.9}" stroke="${ink}" stroke-opacity=".45" stroke-dasharray="2 3"/><path d="${l.d}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${l.ex}" cy="${l.ey}" r="3.400" fill="${ink}"/></svg>`;
}
const dial=()=>{const R=[17,24,31,38,45],P=(r,h)=>{const a=h/24*2*Math.PI;return`${(62+Math.sin(a)*r).toFixed(2)} ${(54-Math.cos(a)*r).toFixed(2)}`};
  return`<svg class="art" viewBox="0 0 124 124" aria-hidden="true">${ORDER.map((n,i)=>{const m=by[n],r=R[i],e=Math.min(m.close,23.99);return`<circle cx="62" cy="54" r="${r}" fill="none" stroke="#191919" stroke-width="2.600"/><path d="M${P(r,m.open)}A${r} ${r} 0 0 1 ${P(r,e)}" fill="none" stroke="#fdfdfc" stroke-width="4"/><path d="M${P(r,m.open)}A${r} ${r} 0 0 1 ${P(r,e)}" fill="none" stroke="#f4581c" stroke-width="3.400"/>`}).join('')}<path d="M62 54L${P(48,D.now)}" stroke="#191919" stroke-width="1.500"/><circle cx="62" cy="54" r="2.600" fill="#191919"/></svg>`};
const logo=`<span class="logo"><svg><use href="#mark"/></svg>soumil</span>`,bar=`<div class="bar">${logo}<span class="ava">S</span></div>`;
const tile=n=>{const m=by[n],o=now()<m.close&&now()>=m.open;return`<button type="button" class="tile t-${m.key}" data-market="${esc(n)}" aria-label="${esc(n)}, ${m.n} ${num(m.price)}, ${dir(m.c)} ${Math.abs(m.c).toFixed(2)}%">${art(m,150,138,74,26)}<span class="a">${esc(n)}<i>${o?'open':'closed'}</i></span><span class="b"><b>${num(m.price,0)}</b><span>${chg(m.c)}</span></span></button>`};
const row=(s,right=s.m)=>`<button type="button" class="row" data-pick="${esc(s.id)}"><span class="o">${spark(s.h)}</span><span><b>${esc(s.n)}</b><span>${dir(s.d)==='flat'?'Unchanged at ':s.d>0?'Rose ':'Fell '}${dir(s.d)==='flat'?'':Math.abs(s.d).toFixed(2)+'% to '}${money(s.p,s.c)}</span></span><em>${esc(right)}</em></button>`;
const movers=(f,n)=>ALL.filter(f).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,n);
const skyline=(L,W,H,fill)=>{const v=L.map(x=>x.p),b=Math.max(...v),w=W/L.length;return`<svg class="art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><g fill="${fill}">${v.map((q,i)=>`<rect x="${(i*w).toFixed(2)}" y="${(H-q/b*H*.5).toFixed(1)}" width="${(w*.82).toFixed(2)}" height="${(q/b*H*.5).toFixed(1)}"/>`).join('')}</g></svg>`};

/* ---------- springs: same stiffness the reference measured at (45% at 90ms, settled by 400ms) ---------- */
const springs=new Set;let raf=0;
function tick(t){const dt=Math.min(.032,(t-tick.l)/1e3||.016);tick.l=t;for(const s of springs){let rest=true;const n=Math.max(1,Math.round(dt/.004)),h=dt/n;for(const k in s.to){for(let i=0;i<n;i++){const a=-s.k*(s.at[k]-s.to[k])-s.c*s.v[k];s.v[k]+=a*h;s.at[k]+=s.v[k]*h}if(Math.abs(s.v[k])>.01||Math.abs(s.at[k]-s.to[k])>.001)rest=false;else{s.at[k]=s.to[k];s.v[k]=0}}s.draw(s.at);if(rest)springs.delete(s)}raf=springs.size?requestAnimationFrame(tick):0}
const spring=(at,draw,k=360,c=32)=>{const s={at:{...at},to:{...at},v:Object.fromEntries(Object.keys(at).map(x=>[x,0])),draw,k,c,go(to){Object.assign(s.to,to);if(CALM){Object.assign(s.at,s.to);draw(s.at);return}springs.add(s);if(!raf){tick.l=performance.now();raf=requestAnimationFrame(tick)}}};draw(s.at);return s};

/* ---------- phone decks ---------- */
const SLOT={0:{x:0,s:1,r:0,b:0,o:1},'-1':{x:-30,s:.88,r:-4.5,b:4,o:.96},1:{x:30,s:.88,r:4.5,b:4,o:.92},'-2':{x:-34,s:.78,r:-7,b:8,o:0},2:{x:34,s:.78,r:7,b:8,o:0}};
function deck(host,screens,slots,onFront){
  host.innerHTML=screens.map((s,i)=>`<div class="ph" data-i="${i}"><div class="isl"></div><div class="scr"><div class="in">${s.html}</div></div><button class="front" type="button" aria-label="Show ${esc(s.name)}"></button></div>`).join('');
  const el=[...host.children],sp=el.map((e,i)=>spring(SLOT[slots[i]],a=>{e.style.transform=`translate3d(${a.x}%,0,0) scale(${a.s}) rotate(${a.r}deg)`;e.style.filter=a.b>.05?`blur(${a.b.toFixed(2)}px)`:'none';e.style.opacity=Math.max(0,a.o);e.style.visibility=a.o<.02?'hidden':'visible'}));
  const set=()=>el.forEach((e,i)=>{const n=slots[i];e.classList.toggle('on',!n);e.querySelector('.scr').inert=!!n;e.style.zIndex=3-Math.abs(n)+(n<0?.5:0)|0;e.style.zIndex=n===0?4:n===-1?3:n===1?2:1;sp[i].go(SLOT[n])});set();
  const api={slots,set,front:i=>onFront(i,api)};
  let x0=null,moved=0;
  host.addEventListener('pointerdown',e=>{x0=e.clientX;moved=0});
  host.addEventListener('pointermove',e=>{if(x0===null)return;moved=e.clientX-x0;if(Math.abs(moved)>6){const i=slots.indexOf(0);sp[i].go({x:moved/host.firstElementChild.offsetWidth*55,r:moved/60})}});
  const up=()=>{if(x0===null)return;const m=moved;x0=null;if(Math.abs(m)>48){const i=slots.indexOf(m<0?1:-1);if(i>-1)return onFront(i,api)}set()};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);
  host.addEventListener('click',e=>{if(Math.abs(moved)>8){e.stopPropagation();e.preventDefault();return}const f=e.target.closest('.front');if(f)onFront(+f.parentNode.dataset.i,api)},true);
  return api;
}
const starred=new Set(['QNBK','EMAAR','RELIANCE','AAPL']),top0=ALL.find(s=>s.id==='QNBK');
const yline=(h,W,H,top,ink)=>{const v=h.map(p=>p[1]),a=Math.min(...v),b=Math.max(...v),p=v.map((q,i)=>(i/(v.length-1)*W).toFixed(1)+' '+(H-14-(q-a)/(b-a)*(H-top-14)).toFixed(1)).join('L');return`<svg class="art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="M${p}L${W} ${H}L0 ${H}Z" fill="${ink}" opacity=".12"/><path d="M${p}" fill="none" stroke="${ink}" stroke-width="2.200" stroke-linejoin="round"/></svg>`};
const screens=[
  {name:'starred shares',html:bar+`<div class="card t-${by[top0.m].key}">${yline(top0.h,314,206,104,'#fff')}<div class="k"><span>${top0.n}</span><span>1 year</span></div><div class="n">${money(top0.p,top0.c)}</div><div class="m">${chg(top0.d)} today</div></div><div class="lab">Starred<span>4 shares</span></div><div class="rows" style="margin:0">${ALL.filter(s=>starred.has(s.id)).map(s=>row(s)).join('')}</div><div class="lab">Also moving</div>${movers(s=>!starred.has(s.id),3).map(s=>row(s)).join('')}`},
  {name:'today',html:bar+`<div class="tiles">${tile('Qatar')}<div class="tile t-dial">${dial()}<small>Trading hours, 24h Doha</small></div>${['Dubai','Abu Dhabi','India','USA'].map(tile).join('')}</div><div class="rows">${movers(()=>true,4).map(s=>row(s)).join('')}</div>`},
  {name:'property',html:bar+`<div class="card" style="background:linear-gradient(170deg,#b9a3d4,#ebb4c0 55%,#ffd2ad);color:#2a1330">${skyline(D.dubai.slice(0,44),314,206,'#6b4a86aa')}<div class="k"><span>Dubai</span><span>November 2026</span></div><div class="n">AED 1,685</div><div class="m">middle price per sq ft</div></div><div class="lab">Busiest areas<span>per sq ft</span></div>${HOMES.filter(x=>x.m==='Dubai').slice(0,4).map(hrow).join('')}<div class="lab">India<span>per sq ft</span></div>${HOMES.filter(x=>x.m==='India').slice(0,3).map(hrow).join('')}`}];
function hrow(x){return`<button type="button" class="row" data-pick="${esc(x.id)}"><span class="o">${spark(x.h)}</span><span><b>${esc(x.n)}</b><span>${x.y==null?'No figure for a year ago':(x.y>0?'Up ':'Down ')+Math.abs(x.y)+'% in a year'}</span></span><em>${whole(x.p,x.cur)}</em></button>`}
deck($('#deck'),screens,[-1,0,1],(i,a)=>{const f=a.slots.indexOf(0);[a.slots[f],a.slots[i]]=[a.slots[i],0];a.set()});

/* ---------- section 2: one phone per market ---------- */
const face=(city,off,key)=>{const h=(((now()+off)%24)+24)%24,dk=h<6||h>=18,i=dk?'#f5f5f5':'#222',f=dk?['#2d2d2d','#151515']:['#ffffff','#ececea'];
  return`<div class="${dk?'dk':''}"><svg viewBox="0 0 140 118" aria-hidden="true"><defs><linearGradient id="f${key}" x2="0" y2="1"><stop stop-color="${f[0]}"/><stop offset="1" stop-color="${f[1]}"/></linearGradient></defs><circle cx="70" cy="59" r="50" fill="url(#f${key})" stroke="${dk?'#777':'#d6d6d4'}"/>${[...Array(60)].map((_,k)=>`<path d="M70 ${k%5?13:13}v${k%5?2.5:6}" stroke="${i}" stroke-width="${k%5?.6:1.500}" opacity="${k%5?.5:1}" transform="rotate(${k*6} 70 59)"/>`).join('')}${[[12,70,32],[3,101,63],[6,70,95],[9,39,63]].map(([n,x,y])=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="11" fill="${i}" font-family="Schibsted Grotesk">${n}</text>`).join('')}<g class="hh" data-off="${off}"><path d="M70 64V35" stroke="${i}" stroke-width="3.200" stroke-linecap="round"/><path d="M70 66V21" stroke="${i}" stroke-width="2.200" stroke-linecap="round"/><path d="M70 69V18" stroke="#c99b3a" stroke-width="1.100"/><circle cx="70" cy="59" r="2.600" fill="#c99b3a"/></g></svg>${esc(city)}<b data-time="${off}"></b></div>`};
const mscreen=n=>{const m=by[n],pair=n==='Qatar'?[CITY.Qatar,CITY.USA]:[CITY[n],CITY.Qatar],S=movers(s=>s.m===n,3);
  return{name:n,html:`<div class="card t-${m.key}${n==='Qatar'?' tee':''}">${art(m,314,206,132,30)}<div class="k"><span>${esc(n)}</span><span>${m.n}</span></div><div class="n">${num(m.price)}</div><div class="m">${chg(m.c)} ${now()<m.close&&now()>=m.open?'so far today':'at the close'}</div></div><div class="flip"><p>${now()<m.close&&now()>=m.open?'Closes in':'Opens in'}</p><div data-flip="${esc(n)}">${['days','hrs','min','sec'].map(u=>`<span><b>00</b>${u}</span>`).join('')}</div></div><div class="lab">Local time<span>Doha ${n==='Qatar'?'and New York':pair[0][1]?(pair[0][1]>0?'is '+(pair[0][1]===1?'1 hour':'2½ hours')+' behind':'is 8 hours ahead'):''}</span></div><div class="clocks">${pair.map((c,i)=>face(c[0],c[1],m.key+i)).join('')}</div><div class="lab">Biggest moves</div>${S.length?S.map(s=>row(s,s.s)).join(''):'<p class="nothing" style="padding:0">Abu Dhabi shares appear once the exchange approves the free sign-up.</p>'}`}};
const wrap=i=>{let k=((i%5)+5)%5;return k>2?k-5:k};
let mi=0;
const md=deck($('#mdeck'),ORDER.map(mscreen),ORDER.map((_,i)=>wrap(i)),i=>reelTo(pos+wrap(i-mi)));
function showMarket(i){i=((i%5)+5)%5;if(i===mi)return;mi=i;ORDER.forEach((_,k)=>md.slots[k]=wrap(k-mi));md.set();size()}

/* the reel: labels on the front of a drum you can spin */
const reel=$('#reel'),lens=reel.querySelector('.pill'),N=15,R=()=>Math.min(innerWidth*.9,1120)/2.05;let pos=0,drag=null;
const FLAG={Qatar:`<path fill="#fff" d="M0 0h25v25H0z"/><path fill="#8a1538" d="M25 0H8l3 1.400-3 2.800 3 2.700-3 2.800 3 2.800-3 2.800 3 2.700-3 2.800 3 2.800-3 1.400h17z"/>`,UAE:`<path fill="#00732f" d="M0 0h25v8.300H0z"/><path fill="#fff" d="M0 8.300h25v8.400H0z"/><path d="M0 16.700h25V25H0z"/><path fill="#e4002b" d="M0 0h8v25H0z"/>`,India:`<path fill="#ff9933" d="M0 0h25v8.300H0z"/><path fill="#fff" d="M0 8.300h25v8.400H0z"/><path fill="#128807" d="M0 16.700h25V25H0z"/><circle cx="12.500" cy="12.500" r="3" fill="none" stroke="#000080" stroke-width="1"/>`,USA:`<path fill="#fff" d="M0 0h25v25H0z"/><path stroke="#b22234" stroke-width="1.930" d="M0 1h25M0 4.850h25M0 8.700h25M0 12.500h25M0 16.400h25M0 20.200h25M0 24h25"/><path fill="#3c3b6e" d="M0 0h13v13.400H0z"/><path stroke="#fff" stroke-width="1" stroke-dasharray="1 2" d="M2 3h10M3.500 5.500h8M2 8h10M3.500 10.500h8"/>`};
const items=[...Array(N)].map((_,k)=>{const n=ORDER[k%5],b=document.createElement('button');b.type='button';b.innerHTML=`<svg viewBox="0 0 25 25" aria-hidden="true">${FLAG[n]||FLAG.UAE}</svg>${esc(n)}`;b.dataset.k=k;reel.append(b);return b});
let W=[];const size=()=>{W=items.map(b=>b.offsetWidth);lens2.go({w:W[((Math.round(pos)%N)+N)%N]+62})};
const lens2=spring({w:180},a=>lens.style.width=a.w.toFixed(1)+'px',300,28);
function drawReel(){
  const r=R(),base=Math.round(pos),gap=44,arc={};let a=0;
  // walk outwards from the label in the lens, so spacing follows each label's real width
  const w=k=>W[((k%N)+N)%N]||120,f=pos-base,shift=f>=0?f*(w(base)/2+w(base+1)/2+gap):f*(w(base)/2+w(base-1)/2+gap);
  arc[base]=0;for(let k=1;k<=7;k++){arc[base+k]=arc[base+k-1]+w(base+k-1)/2+w(base+k)/2+gap;arc[base-k]=arc[base-k+1]-w(base-k+1)/2-w(base-k)/2-gap}
  for(let k=base-7;k<=base+7;k++){const b=items[((k%N)+N)%N],t=(arc[k]-shift)/r,hid=Math.abs(t)>1.45;b.style.visibility=hid?'hidden':'visible';if(hid)continue;const c=Math.cos(t);b.style.transform=`translate(-50%,0) translateX(${(Math.sin(t)*r).toFixed(1)}px) perspective(900px) rotateY(${(t*57.3).toFixed(2)}deg) scale(${(.72+.28*c).toFixed(3)})`;b.style.opacity=Math.max(0,Math.min(1,(c-.12)*1.25)*(k===base?1:.82)).toFixed(2);b.tabIndex=k===base?0:-1;b.setAttribute('aria-pressed',k===base)}
}
const reelS=spring({p:0},a=>{pos=a.p;drawReel()},170,24);
function reelTo(p){p=Math.round(p);reelS.go({p});showMarket(p);lens2.go({w:W[((p%N)+N)%N]+62})}
reel.addEventListener('pointerdown',e=>{drag={x:e.clientX,p:reelS.at.p,last:e.clientX,t:e.timeStamp,v:0,far:0};springs.delete(reelS);reelS.v.p=0;reel.setPointerCapture(e.pointerId)});
reel.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;drag.far=Math.max(drag.far,Math.abs(dx));const dt=Math.max(1,e.timeStamp-drag.t);drag.v=.6*drag.v+.4*(e.clientX-drag.last)/dt;drag.last=e.clientX;drag.t=e.timeStamp;pos=reelS.at.p=reelS.to.p=drag.p-dx/165;drawReel();const b=Math.round(pos);if(((b%5)+5)%5!==mi){showMarket(b);lens2.go({w:W[((b%N)+N)%N]+62})}});
const drop=e=>{if(!drag)return;const g=drag;drag=null;if(g.far<6){const hit=document.elementsFromPoint(e.clientX,e.clientY).find(x=>x.dataset?.k);if(hit){let d=(+hit.dataset.k-Math.round(pos))%N;if(d>N/2)d-=N;if(d<-N/2)d+=N;return reelTo(pos+d)}return reelTo(pos)}reelTo(pos-g.v*1.1)};
reel.addEventListener('pointerup',drop);reel.addEventListener('pointercancel',()=>{drag=null;reelTo(pos)});
reel.addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k){e.preventDefault();reelTo(Math.round(reelS.to.p)+k);items[((Math.round(reelS.to.p)%N)+N)%N].focus({preventScroll:true})}});

/* clocks and countdowns */
function beat(){
  const t=now();
  $$('.hh').forEach(g=>{const h=(((t+ +g.dataset.off)%24)+24)%24,p=g.children,s=h*3600%60;p[0].setAttribute('transform',`rotate(${h%12*30} 70 59)`);p[1].setAttribute('transform',`rotate(${h%1*360} 70 59)`);p[2].setAttribute('transform',`rotate(${Math.floor(s+.01)*6} 70 59)`)});
  $$('[data-time]').forEach(b=>b.textContent=clock(t+ +b.dataset.time));
  $$('[data-flip]').forEach(f=>{const m=by[f.dataset.flip],open=t<m.close&&t>=m.open,left=Math.max(0,Math.round(((open?m.close:m.open+24*NEXTDAY[m.m])-t)*3600)),v=[left/86400,left/3600%24,left/60%60,left%60];[...f.querySelectorAll('b')].forEach((b,i)=>{const x=String(Math.floor(v[i])).padStart(2,'0');if(b.textContent!==x)b.innerHTML=`<span class="ch">${x}</span>`})});
}
beat();setInterval(beat,1000);

/* ---------- section 3: the window ---------- */
const S={kind:'shares',r:12,q:'',cur:{shares:top0,property:HOMES.find(x=>x.n==='Mumbai')}};
const say=(el,t)=>{if(el.dataset.t===t)return;el.dataset.t=t;el.innerHTML=`<span class="sr">${esc(t)}</span><span aria-hidden="true">${[...t].map((c,i)=>`<span class="ch" style="animation-delay:${i*16}ms">${esc(c)}</span>`).join('')}</span>`};
const item=x=>{const sh=x.kind==='shares',d=sh?x.d:x.y;return`<button type="button" class="it" data-pick="${esc(x.id)}" aria-current="false"><span class="o">${spark(x.h)}</span><span><b>${esc(x.n)}</b>${sh?`<small>${esc(x.s)}</small>`:''}</span><span class="r">${sh?money(x.p,x.c):whole(x.p,x.cur)}<small class="${d==null?'flat':dir(d)}">${d==null?'new':chg(d,sh?2:1)}</small></span></button>`};
function list(){
  const q=S.q.trim().toLowerCase(),hit=x=>!q||(x.n+' '+(x.s||'')+' '+x.m).toLowerCase().includes(q);let h='';
  const g=(t,L,note='')=>{L=L.filter(hit);if(L.length)h+=`<h3 data-g="${esc(t)}">${esc(t)}<span>${note}</span></h3>${L.map(item).join('')}`};
  if(S.kind==='shares'){if(!q)g('Starred',ALL.filter(s=>starred.has(s.id)));g('Qatar',ALL.filter(s=>s.m==='Qatar'));g('Dubai',ALL.filter(s=>s.m==='Dubai'));if(!q)h+='<h3 data-g="Abu Dhabi">Abu Dhabi</h3><p class="nothing">These shares appear once the exchange approves the free sign-up. The index is already tracked.</p>';g('India',ALL.filter(s=>s.m==='India'));g('USA',ALL.filter(s=>s.m==='USA'))}
  else{g('India',HOMES.filter(x=>x.m==='India'),'per sq ft');if(!q)h+='<h3 data-g="Abu Dhabi">Abu Dhabi<span>change in a year</span></h3>'+[['Apartment sale prices',20],['Villa sale prices',12],['New apartment rents',17],['New villa rents',9]].map(([a,b])=>`<div class="fact"><span>${a}</span><span class="up">${chg(b,0)}</span></div>`).join('')+'<p class="nothing">First half of 2026. No free price per sq ft is published.</p>';g('Dubai, busiest first',HOMES.filter(x=>x.m==='Dubai'),'per sq ft')}
  $('#list').innerHTML=h||`<p class="nothing">Nothing matches “${esc(S.q)}”. Try a company name, its short code, or a Dubai area.</p>`;mark();
}
const mark=b=>{$$('#list .it').forEach(x=>x.setAttribute('aria-current','false'));(b||$$('#list .it').find(x=>x.dataset.pick===S.cur[S.kind].id))?.setAttribute('aria-current','true')};
const span=(h,m)=>{if(m>=12)return h;const a=new Date(h.at(-1)[0]+'T12:00');a.setMonth(a.getMonth()-m);return h.filter(p=>new Date(p[0]+'T12:00')>=a)};
function detail(){
  const x=S.cur[S.kind],sh=S.kind==='shares',c=sh?x.c:x.cur,d=sh?x.d:x.y,f=sh?v=>money(v,c):v=>whole(v,c),h=sh?span(x.h,S.r):x.h,move=m=>pct(x.p,span(x.h,m)[0][1]);
  $('#name').textContent=x.n;say($('#price'),f(x.p));$('#chg').className='c '+(d==null?'flat':dir(d));$('#chg').innerHTML=sh?chg(d)+' today':'per sq ft'+(d==null?'':', '+chg(d,1)+' in a year');
  $('#star').style.display=sh?'':'none';if(sh){$('#star').setAttribute('aria-pressed',starred.has(x.id));$('#star').setAttribute('aria-label',(starred.has(x.id)?'Remove star from ':'Star ')+x.n)}
  $('#range').style.display=sh?'':'none';$('#plot').setAttribute('aria-label',`${x.n} price history, from ${f(h[0][1])} to ${f(h.at(-1)[1])}. Use the arrow keys to read values.`);
  const at={Qatar:'Closing price, 17 December 13:15',Dubai:'Closing price, 17 December 14:00',India:'Closing price, 17 December 13:00',USA:'Price at 18:51, market open'}[x.m];
  $('#src').textContent=sh?`${at} Doha time. Yahoo Finance.${x.m==='Dubai'?' Fridays are missing from the free history, so the app saves its own from launch day.':''}`:x.m==='Dubai'?`Middle price of ${x.k.toLocaleString('en-US')} registered sales, December 2025 to November 2026. The line shows each month. Data Dubai, from Dubai Land Department records. Registered area, so not comparable with India.`:`Based on ${x.k.toLocaleString('en-US')} home loan valuations, quarter to September 2026. National Housing Bank. Carpet area, so not comparable with Dubai.`;
  const v=x.h.map(p=>p[1]).concat(x.p),sg=n=>`<span class="${dir(n)}">${chg(n,1)}</span>`;
  $('#hand').innerHTML=`<div class="card t-${by[x.m].key}">${yline(x.h,314,232,130,/India|Dubai/.test(x.m)?'#2a1330':'#fff')}<div class="k"><span>${esc(sh?x.s:x.m)}</span></div><div class="n">${f(x.p)}</div><div class="m">${d==null?'':chg(d,sh?2:1)} ${sh?'today':d==null?'':'in a year'}</div></div><dl class="kv"><div><dt>In riyals</dt><dd>${sh?money(x.p*QAR[c],'QAR'):whole(x.p*QAR[c],'QAR')}</dd></div><div><dt>Highest</dt><dd>${f(Math.max(...v))}</dd></div><div><dt>Lowest</dt><dd>${f(Math.min(...v))}</dd></div>${sh?`<div><dt>1 month</dt><dd>${sg(move(1))}</dd></div><div><dt>3 months</dt><dd>${sg(move(3))}</dd></div><div><dt>1 year</dt><dd>${sg(move(12))}</dd></div>`:`<div><dt>${x.m==='Dubai'?'Homes sold':'Valuations'}</dt><dd>${x.k.toLocaleString('en-US')}</dd></div>`}</dl>`;
  chart($('#plot'),h,f);
}
const seg=(el,i)=>{el.style.setProperty('--i',i);[...el.querySelectorAll('button')].forEach((b,k)=>b.setAttribute('aria-pressed',k===i))};
function kind(k){S.kind=k;seg($('#kind'),k==='shares'?0:1);list();$('#list').scrollTop=0;detail()}
function pick(id,scroll,btn){const x=ALL.find(s=>s.id===id)||HOMES.find(h=>h.id===id);if(!x)return;const k=S.kind!==x.kind;S.cur[x.kind]=x;if(scroll){S.q=$('#find').value=''}if(k||scroll)kind(x.kind);else{mark(btn);detail()}
  if(scroll){const L=$('#list'),b=[...L.querySelectorAll('.it')].filter(b=>b.dataset.pick===id).at(-1);if(b){mark(b);L.scrollTop=b.offsetTop-60}goto('.stage')}else if(innerWidth<=1000)goto('#main')}
const goto=s=>{const e=$(s),y=e.getBoundingClientRect().top+scrollY-(innerWidth<=1000?84:Math.max(100,(innerHeight-e.offsetHeight)/2));scrollTo({top:y,behavior:CALM?'auto':'smooth'})};

function chart(el,H,fmt){
  const svg=el.querySelector('svg'),tip=el.querySelector('.tip'),Wd=el.clientWidth,hg=el.clientHeight,T=H.map(p=>+new Date(p[0]+'T12:00')),V=H.map(p=>p[1]);if(!Wd)return;
  let lo=Math.min(...V),hi=Math.max(...V);const raw=(hi-lo||hi*.02)/3,m=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(k=>k*m).find(k=>k>=raw);lo=Math.floor(lo/st)*st;hi=Math.ceil(hi/st)*st;
  const fv=v=>st<1?v.toFixed(st<.1?2:1):Math.round(v).toLocaleString('en-US'),l=Math.max(fv(hi).length,fv(lo).length)*7.2+12,b=26,x=t=>l+(t-T[0])/(T.at(-1)-T[0]||1)*(Wd-l-8),y=v=>10+(hi-v)/(hi-lo)*(hg-b-10);let o='<defs><linearGradient id="ag" x2="0" y2="1"><stop stop-color="#191919" stop-opacity=".1"/><stop offset="1" stop-color="#191919" stop-opacity="0"/></linearGradient></defs>';
  for(let v=lo;v<=hi+st/9;v+=st)o+=`<path d="M${l} ${y(v)}H${Wd}" stroke="#1919190f"/><text x="${l-10}" y="${y(v)+4}" text-anchor="end">${fv(v)}</text>`;
  const n=Wd<460?3:4;for(let i=0;i<n;i++){const t=T[0]+(T.at(-1)-T[0])*i/(n-1);o+=`<text x="${x(t)}" y="${hg-4}" text-anchor="${i?i===n-1?'end':'middle':'start'}">${new Date(t).toLocaleDateString('en-GB',T.at(-1)-T[0]<1e10?{day:'numeric',month:'short'}:{month:'short',year:'numeric'}).replace('Sept','Sep')}</text>`}
  const P=H.map((_,i)=>x(T[i]).toFixed(1)+' '+y(V[i]).toFixed(1)).join('L');
  o+=`<path class="ar2" d="M${P}L${x(T.at(-1))} ${hg-b}L${l} ${hg-b}Z" fill="url(#ag)"/><path class="ln" pathLength="1" d="M${P}" fill="none" stroke="#191919" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(T.at(-1))}" cy="${y(V.at(-1))}" r="4.500" fill="#191919" stroke="#fff" stroke-width="2"/><g class="h" visibility="hidden"><path stroke="#19191933"/><circle r="5" fill="#191919" stroke="#fff" stroke-width="2"/></g>`;
  svg.setAttribute('viewBox',`0 0 ${Wd} ${hg}`);svg.innerHTML=o;const g=svg.querySelector('.h');let at=H.length-1;
  const show=i=>{at=Math.max(0,Math.min(H.length-1,i));const X=x(T[at]);g.setAttribute('visibility','visible');g.firstChild.setAttribute('d',`M${X} 10V${hg-b}`);g.lastChild.setAttribute('cx',X);g.lastChild.setAttribute('cy',y(V[at]));tip.innerHTML=`<b>${fmt(V[at])}</b>${day(H[at][0],S.kind==='shares'?undefined:{month:'long',year:'numeric'})}`;tip.style.display='block';const w=tip.offsetWidth/2;tip.style.left=Math.max(l+w,Math.min(Wd-w,X))+'px';tip.style.top=Math.max(-14,y(V[at])-66)+'px'};
  const hide=()=>{g.setAttribute('visibility','hidden');tip.style.display='none'};hide();
  el.onpointermove=e=>{const t=e.clientX-el.getBoundingClientRect().left;let k=0,m=1e9;T.forEach((q,i)=>{const d=Math.abs(x(q)-t);if(d<m){m=d;k=i}});show(k)};
  el.onpointerleave=hide;el.onblur=hide;el.onfocus=()=>el.matches(':focus-visible')&&show(at);el.onkeydown=e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k){e.preventDefault();show(at+k)}};
}

/* ---------- wiring ---------- */
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(d.market){const i=ORDER.indexOf(d.market);reelTo(Math.round(reelS.to.p)+wrap(i-mi));goto('#markets')}
  else if(d.pick)pick(d.pick,!t.classList.contains('it'),t);
  else if(d.step)reelTo(Math.round(reelS.to.p)+ +d.step);
  else if(d.kind)kind(d.kind);
  else if(d.r){S.r=+d.r;seg($('#range'),[1,3,12].indexOf(S.r));detail()}
  else if(d.go){if(d.go!=='find')kind(d.go);goto(innerWidth<=1000&&d.go==='find'?'.side':'.stage');if(d.go==='find')$('#find').focus({preventScroll:true})}
  else if(t.id==='star'){const id=S.cur.shares.id;starred.has(id)?starred.delete(id):starred.add(id);const L=$('#list'),y=L.scrollTop;list();L.scrollTop=y;$('#star').setAttribute('aria-pressed',starred.has(id))}
});
$('#find').addEventListener('input',e=>{S.q=e.target.value;const q=S.q.trim().toLowerCase(),has=A=>A.some(x=>(x.n+' '+(x.s||'')+' '+x.m).toLowerCase().includes(q));if(q&&!has(S.kind==='shares'?ALL:HOMES)&&has(S.kind==='shares'?HOMES:ALL)){S.kind=S.kind==='shares'?'property':'shares';seg($('#kind'),S.kind==='shares'?0:1);detail()}list()});

/* the panel's sky goes from noon to sunset as it scrolls past */
const KEY=[['#ffffff','#e2f0fb','#bcdcf4','#a9d0ef'],['#ffffff','#d5e3f5','#c8d6ee','#c9cfe9'],['#fbf9fd','#cdc4e6','#d8bfde','#eec3cf'],['#efe9f5','#c9abd3','#e4b0c4','#ffd9b8']].map(r=>r.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))));
const sky=$('#prices');function paint(){const b=sky.getBoundingClientRect(),p=Math.max(0,Math.min(1,(innerHeight*.55-b.top)/(b.height*.92)))*(KEY.length-1),i=Math.min(KEY.length-2,Math.floor(p)),f=p-i;KEY[i].forEach((c,k)=>sky.style.setProperty('--s'+k,`rgb(${c.map((v,j)=>Math.round(v+(KEY[i+1][k][j]-v)*f))})`));const w=$('.win').getBoundingClientRect(),l=$('.head .logo').getBoundingClientRect();document.body.classList.toggle('past',scrollY>90);document.body.classList.toggle('under',w.left<l.right+8&&w.top<l.bottom+8&&w.bottom>l.top-8)}
let due=false;addEventListener('scroll',()=>{if(!due){due=true;requestAnimationFrame(()=>{due=false;paint()})}},{passive:true});paint();
const io=new IntersectionObserver(E=>E.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');io.unobserve(e.target)}}),{rootMargin:'0px 0px -12% 0px'});$$('.rise').forEach(e=>io.observe(e));
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{size();drawReel();detail();paint()},120)});
seg($('#range'),2);kind('shares');size();drawReel();document.fonts?.ready.then(()=>{size();drawReel()});
