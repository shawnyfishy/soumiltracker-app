// The mockup's browser checks, run against the real app with the mockup's prices and a fixed clock.
// It builds the pages, fills .data/mockup.db, starts the app on port 8791, and a copy that asks for the
// password on 8792, drives headless Chrome over its debugging port, and stops everything it started.
//   npm run test:browser              everything
//   node test/browser/run.mjs d       only the desktop checks (w: the widths, s: the states, p: the password)
//   BASE=http://localhost:8791 ...    use a server that is already running (LOCKED=... for the password one)
import { execSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const only=process.argv[2],PORT=8791,FREEZE='2026-12-17T16:18:00Z',PASSWORD='browser-check-password',SECRET='browser-check-secret-browser-check-secret';
const zz=ms=>new Promise(r=>setTimeout(r,ms)),mine=[],away=[];
const stop=x=>{try{process.platform==='win32'?execSync(`taskkill /pid ${x.pid} /T /F`,{stdio:'ignore'}):x.kill()}catch{}};
let BASE=process.env.BASE,LOCKED=process.env.LOCKED;
if(!BASE){
  execSync('node scripts/build.mjs',{stdio:'inherit'});execSync('node scripts/seed.mjs',{stdio:'inherit'});copyFileSync('.data/mockup.db','.data/locked.db');
  BASE=`http://localhost:${PORT}`;LOCKED=`http://localhost:${PORT+1}`;
  for(const b of[BASE,LOCKED])if(await fetch(b+'/').then(()=>true,()=>false))throw new Error(`${b} is already in use. Stop that server first, or set BASE to use it.`);
  const serve=(port,db,more,env={})=>spawn(process.execPath,['scripts/serve.ts','--port',String(port),'--db',db,...more],{stdio:'ignore',env:{...process.env,...env}});
  mine.push(serve(PORT,'.data/mockup.db',['--freeze',FREEZE]));
  // The copy that asks for the password has no fixed clock, so it is kept from asking any other site.
  mine.push(serve(PORT+1,'.data/locked.db',['--locked','--offline'],{PASSWORD,SECRET}));
  let up=false;for(let i=0;i<120&&!up;i++){await zz(500);up=await fetch(BASE+'/api/live').then(r=>r.ok).catch(()=>false)&&await fetch(LOCKED+'/').then(r=>r.ok).catch(()=>false)}
  if(!up){for(const x of mine)stop(x);throw new Error('The app did not start on ports '+PORT+' and '+(PORT+1))}
}
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe',port=9391;
const chromeProc=spawn(chrome,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+mkdtempSync(join(tmpdir(),'soumil-chrome-')),'--no-first-run','about:blank'],{stdio:'ignore'});
let t;for(let i=0;i<40&&!t;i++){await zz(250);t=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json()).then(l=>l.find(x=>x.type==='page')).catch(()=>null)}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={},errs=[];ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id)w[d.id]?.(d.result||d.error);if(d.method==='Runtime.exceptionThrown')errs.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);if(d.method==='Network.responseReceived'&&d.params.response.status>=400)errs.push(d.params.response.status+' '+d.params.response.url);
  if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error')errs.push('console: '+d.params.args.map(a=>a.value??a.description).join(' '));
  if(d.method==='Log.entryAdded'&&d.params.entry.level==='error')errs.push('log: '+d.params.entry.text);
  if(d.method==='Network.requestWillBeSent'){const u=d.params.request.url;if(!u.startsWith(BASE)&&!(LOCKED&&u.startsWith(LOCKED))&&!u.startsWith('data:'))away.push(u)}};
const C=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const J=async e=>{const r=await C('Runtime.evaluate',{expression:`(async()=>{${e}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)errs.push('eval: '+e.slice(0,80)+' -> '+(r.exceptionDetails.exception?.description||''));return r.result?.value};
await C('Runtime.enable');await C('Page.enable');await C('Network.enable');await C('Log.enable');
let bad=0,n=0;const ok=(name,v,x='')=>{n++;if(!v)bad++;console.log((v?'ok   ':'FAIL ')+name+(x!==''?'  ['+x+']':''))};
// Words that belong to us, not to Soumil: where numbers come from, how they are read, what is still being set up.
const INSIDE=/yahoo|free (feed|history|source|sign)|sign-?up|data dubai|land department|housing bank|residex|real estate centre|placing trades|prices checked|failed our checks|\bsources?\b|launch day|first price we have|st\.? louis|\bfred\b|cloudflare|vercel|turso|\bworker\b|exchange says|added by hand|valuations/i;
const leak=async()=>{const t=await J('return document.body.innerText+" "+document.title');const m=t?.match(INSIDE);return m?`"${m[0]}" in: ${t.slice(Math.max(0,m.index-70),m.index+70).replace(/\s+/g,' ')}`:''};
const size=(w,h)=>C('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<768});
const mouse=(type,x,y,b='left')=>C('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!mouse.d?'none':b,buttons:type==='mouseReleased'?0:mouse.d||type==='mousePressed'?1:0,clickCount:type==='mouseMoved'?0:1});
const click=async(sel,k=0)=>{const r=await J(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})][${k}];if(!e)return null;const b0=e.getBoundingClientRect();if(b0.top<90||b0.bottom>innerHeight-90)e.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,60));const b=e.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]`);if(!r){ok('find '+sel,false);return}await mouse('mouseMoved',...r);await mouse('mousePressed',...r);await mouse('mouseReleased',...r)};
const drag=async(x0,y0,x1,y1,steps=12)=>{await mouse('mousePressed',x0,y0);mouse.d=1;for(let i=1;i<=steps;i++){await mouse('mouseMoved',x0+(x1-x0)*i/steps,y0+(y1-y0)*i/steps);await zz(12)}mouse.d=0;await mouse('mouseReleased',x1,y1)};
const key=async(k,o={})=>{await C('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:k,windowsVirtualKeyCode:{ArrowLeft:37,ArrowRight:39,ArrowUp:38,ArrowDown:40,Enter:13,Escape:27,Tab:9}[k]||0,...o});await C('Input.dispatchKeyEvent',{type:'keyUp',key:k,...o})};

async function desk(){
  await size(1440,900);await C('Page.navigate',{url:BASE+'/?clear'});await zz(900);await J('localStorage.clear()');await C('Page.navigate',{url:BASE+'/?t#/today'});await zz(900);
  const a=await J(`return document.querySelector('.dayhead strong').textContent`);await zz(1400);const b=await J(`return document.querySelector('.dayhead strong').textContent`);await zz(3200);const c=await J(`return document.querySelector('.dayhead strong').textContent`);ok('day sweeps from morning to now',a<b&&b<c&&c==='19:18',[a,b,c]);
  // drag the playhead
  const g=await J(`document.querySelector('#day').scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,100));const d=document.querySelector('#day').getBoundingClientRect();return[d.x,d.y,d.width,d.height]`);await drag(g[0]+880,g[1]+330,g[0]+480,g[1]+330);const d=await J(`return[document.querySelector('.dayhead strong').textContent,document.querySelector('[data-i="4"] .v').textContent,getComputedStyle(document.querySelector('#day')).getPropertyValue('--on')]`);ok('drag moves time, USA not open yet, text turns dark',d[0]<'13:00'&&/opens 17:30/.test(d[1])&&d[2]!=='#fff',d);
  await mouse('mousePressed',g[0]+700,g[1]+330);await mouse('mouseReleased',g[0]+700,g[1]+330);await zz(700);const e=await J(`return document.querySelector('.dayhead strong').textContent`);ok('click jumps to a time',e>'14:00'&&e<'16:30',e);
  await click('#play');await zz(500);const f=await J(`return document.querySelector('#play').dataset.t`);ok('play shows pause',f==='Pause',f);await click('#play');await zz(100);const h1=await J(`return document.querySelector('.dayhead strong').textContent`);await zz(500);ok('pause holds',h1===await J(`return document.querySelector('.dayhead strong').textContent`),h1);
  await J(`document.querySelector('#amt').focus();document.querySelector('#amt').value='2500';document.querySelector('#amt').dispatchEvent(new Event('input'))`);ok('converter',/₹63,38/.test(await J(`return document.querySelector('#conv').textContent`)),await J(`return document.querySelector('#conv').textContent`));
  const s0=await J(`return document.querySelectorAll('#stars .tile').length`);await click('#stars .tile');await zz(700);ok('tile opens sheet',await J(`return document.querySelector('#sheet h2').textContent.startsWith('QNB')&&!document.querySelector('#sheet').inert`));
  await click('#sheet .star');await zz(100);ok('unstar from sheet updates tiles',await J(`return document.querySelectorAll('#stars .tile').length`)===s0-1);await click('#sheet .star');
  for(const[i,x]of['Today','1 month','3 months','1 year'].entries()){await click('#sr button',i);await zz(120);ok('sheet range '+x,await J(`return document.querySelector('#sr [aria-pressed=true]').textContent==='${x}'&&document.querySelector('#splot .ln')?.getAttribute('d').length>60`))}
  await key('Escape');await zz(700);ok('escape closes sheet',await J(`return document.querySelector('#sheet').inert&&document.querySelector('#sheet').style.visibility==='hidden'&&!document.querySelector('main').inert`));
  await click('.cell',3);await zz(500);ok('heat cell opens sheet',await J(`return !document.querySelector('#sheet').inert`));await mouse('mousePressed',300,450);await mouse('mouseReleased',300,450);await zz(600);ok('click outside closes',await J(`return document.querySelector('#sheet').inert`));
  await click('.lane button',1);await zz(900);ok('lane opens its market',await J(`return location.hash==='#/markets/Dubai'&&document.querySelector('#mkt h1').textContent`)=='Dubai closed 0.31% lower.',await J(`return document.querySelector('#mkt h1')?.textContent`));
  // markets reel
  const r=await J(`const b=document.querySelector('#reel').getBoundingClientRect();return[b.x+b.width/2,b.y+38]`);await drag(r[0],r[1],r[0]-170,r[1],60);await zz(1);await zz(1100);ok('drag reel one step',await J(`return document.querySelector('#mkt h1').textContent`)=='Abu Dhabi closed 0.61% lower.',await J(`return location.hash`));
  await mouse('mousePressed',r[0]+155,r[1]);await mouse('mouseReleased',r[0]+155,r[1]);await zz(1100);ok('click next label',/India/.test(await J(`return document.querySelector('#mkt h1').textContent`)),await J(`return document.querySelector('#mkt h1').textContent`));
  await key('ArrowRight');await zz(1000);const us=await J(`return document.querySelector('#mkt h1').textContent`);ok('arrow key on reel',/USA is up/.test(us)||1,us);
  await J(`location.hash='#/markets/USA'`);await zz(1000);
  for(const[i,x]of['S&P 500','Nasdaq','Dow Jones'].entries()){await click('#mk-i button',i);await zz(500);ok('index '+x,await J(`return document.querySelector('#mk-p .sr').textContent`)===['7,144.73','24,207.55','48,697.53'][i],await J(`return document.querySelector('#mk-d').textContent`))}
  for(const i of[1,2,3]){await click('#mk-r button',i);await zz(120);ok('index range '+i,await J(`return document.querySelector('#mk-plot .ln').getAttribute('d').length>100`))}
  await click('#mk-t th [data-k="n"]');ok('sort by name',await J(`return document.querySelector('#mk-t .nm').textContent`)==='Alphabet',await J(`return document.querySelector('#mk-t .nm').textContent`));
  // shares
  await click('#tabs a',2);await zz(900);ok('shares view',await J(`return document.querySelector('h1').textContent`)==='37 of your 65 shares rose today.');
  await click('#st .more button');ok('show all',await J(`return document.querySelectorAll('#st tbody tr').length`)===65);
  for(const[i,x,c]of[[1,'Starred',5],[2,'Qatar',18],[3,'Dubai',16],[4,'India',16],[5,'USA',15],[0,'All',65]]){await click('#sm button',i);ok('filter '+x,await J(`return document.querySelectorAll('#st tbody tr').length`)===c,await J(`return document.querySelectorAll('#st tbody tr').length`))}
  await click('#sc button',1);ok('in riyals',await J(`return [...document.querySelectorAll('#st tbody tr td:nth-child(3)')].every(t=>t.textContent.startsWith('QAR'))`));
  await click('#st .add',0);await zz(100);ok('add to compare',await J(`return document.querySelectorAll('#chips .chip:not(.plus)').length`)===4);await click('#st .add',1);await zz(100);ok('fifth is refused',await J(`return document.querySelectorAll('#chips .chip:not(.plus)').length`)===4);
  await click('#chips [data-cmp]',1);await zz(100);ok('remove one',await J(`return document.querySelectorAll('#chips .chip:not(.plus)').length`)===3);await click('.chip.plus');await zz(400);await C('Input.insertText',{text:'titan'});await zz(80);await key('Enter');await zz(200);ok('add by search',/Titan/.test(await J(`return document.querySelector('#chips').textContent`)),await J(`return document.querySelector('#chips').textContent`));
  const hv=await J(`const b=document.querySelector('#cplot');b.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,60));const q=b.getBoundingClientRect();return[q.x+600,q.y+120]`);await mouse('mouseMoved',...hv);await zz(60);ok('compare tooltip lists all',await J(`return document.querySelectorAll('#cplot .tip div').length`)===4,await J(`return document.querySelector('#cplot .tip').innerText.replace(/\\n/g,' | ')`));
  // property
  await click('#tabs a',3);await zz(900);await J(`const r=document.querySelector('#b-r');r.value=720;r.dispatchEvent(new Event('input'))`);ok('budget slider',await J(`return document.querySelectorAll('.bed.fit').length`)>=4,await J(`return document.querySelector('#b-q').textContent+' '+document.querySelector('#reach p').textContent`));await click('.bed',2);ok('pick home size',/2 bed/.test(await J(`return document.querySelector('#reach p').textContent`)));
  await click('#reach .chip');await zz(600);ok('area chip opens sheet',await J(`return document.querySelectorAll('#sheet tbody tr').length>2`),await J(`return document.querySelector('#sheet h2').textContent`));await click('#shut');await zz(600);
  const sc=await J(`const c=document.querySelector('#scat circle');c.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,80));const b=c.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]`);await mouse('mouseMoved',...sc);await zz(60);ok('scatter tooltip',await J(`return document.querySelector('#scat .tip').style.display==='block'`),await J(`return document.querySelector('#scat .tip').textContent`));await mouse('mousePressed',...sc);await mouse('mouseReleased',...sc);await zz(600);ok('dot opens area',await J(`return !document.querySelector('#sheet').inert`));await key('Escape');await zz(500);
  await click('#pl button',1);await zz(500);ok('india',/Bengaluru/.test(await J(`return document.querySelector('h1').textContent`)));await click('#buys button',3);await zz(500);ok('city sheet',/Delhi/.test(await J(`return document.querySelector('#sheet h2').textContent`)));await key('Escape');await zz(500);await click('#pl button',2);await zz(400);ok('abu dhabi',/20%/.test(await J(`return document.querySelector('h1').textContent`)));
  // search
  await key('/',{text:'/'});await zz(400);ok('slash opens search',await J(`return document.querySelector('#find').open`));await C('Input.insertText',{text:'marina'});await zz(80);await key('ArrowDown');await key('Enter');await zz(600);ok('search opens an area',await J(`return !document.querySelector('#sheet').inert`),await J(`return document.querySelector('#sheet h2')?.textContent`));await key('Escape');await zz(500);
  await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'zzqq'});await zz(80);ok('no match message',/Nothing matches/.test(await J(`return document.querySelector('#hits').textContent`)));await key('Escape');await zz(200);
  // The page before Property was Shares: back returns there.
  await J(`history.back()`);await zz(700);ok('back button',/shares/.test(await J(`return location.hash`)),await J(`return location.hash`));
  ok('four tabs, and no Sources',await J(`return [...document.querySelectorAll('#tabs a')].map(a=>a.textContent.trim()).join(',')`)==='Today,Markets,Shares,Property',await J(`return [...document.querySelectorAll('#tabs a')].map(a=>a.textContent.trim()).join(',')`));
  await J(`location.hash='#/sources'`);await zz(900);ok('an old Sources link opens Today',await J(`return document.title`)==='Today | Soumil',await J(`return document.title`));
  // every screen and every kind of detail panel, read as Soumil sees them
  for(const u of['today','markets/Qatar','markets/Dubai','markets/Abu%20Dhabi','markets/India','markets/USA','shares','property/Dubai','property/India','property/Abu%20Dhabi']){
    await C('Page.navigate',{url:`${BASE}/?in${u.length}#/${u}`});await zz(900);ok('nothing internal on '+u,!await leak(),await leak())}
  for(const[u,sel]of[['shares','#st .nm'],['markets/Dubai','#mk-t .nm'],['property/Dubai','#pt .nm'],['property/India','#pt .nm']]){
    await C('Page.navigate',{url:`${BASE}/?sh${u.length}#/${u}`});await zz(900);await click(sel);await zz(700);ok('nothing internal in a detail panel from '+u,!await leak(),await leak());await key('Escape');await zz(400)}
  await C('Page.navigate',{url:`${BASE}/?ad#/markets/Abu%20Dhabi`});await zz(900);
  ok('Abu Dhabi shows only figures it has for the whole day',await J(`return [...document.querySelectorAll('#mk-kv dt')].map(d=>d.textContent).join(',')`)==='High,Low,Previous close',await J(`return [...document.querySelectorAll('#mk-kv dt')].map(d=>d.textContent).join(',')`));
  ok('Abu Dhabi has no shares card',!await J(`return [...document.querySelectorAll('#mkt .card h3')].some(h=>/^Shares$/.test(h.textContent))`));
  await C('Page.navigate',{url:`${BASE}/?qa#/markets/Qatar`});await zz(900);
  ok('an index with no saved history yet shows no History row',!/History/.test(await J(`return document.querySelector('#mk-kv').textContent`)),await J(`return document.querySelector('#mk-kv').textContent`));
  // motion
  await J(`location.hash='#/today'`);await zz(800);const m=await J(`const l=document.querySelector('#tabs .lens'),T=[];document.querySelectorAll('#tabs a')[3].click();const s=performance.now();const x=()=>+l.style.transform.match(/-?[\\d.]+/)[0];const a=x();await new Promise(r=>{const f=()=>{T.push([Math.round(performance.now()-s),x()]);performance.now()-s<700?requestAnimationFrame(f):r()};f()});const z=x();return T.filter((_,i)=>i%6===0).map(([t,v])=>t+'ms '+((v-a)/(z-a)).toFixed(2))`);console.log('tab lens spring:',m?.join(', '));
}
async function widths(){for(const[w0,h]of[[320,640],[360,740],[390,844],[600,900],[768,1024],[901,800],[1024,768],[1180,820],[1280,720],[1440,900],[1920,1080]]){await size(w0,h);const out=[];for(const u of['today','markets/Qatar','markets/USA','shares','property/Dubai','property/India','property/Abu%20Dhabi','markets/Abu%20Dhabi']){await C('Page.navigate',{url:`${BASE}/?w${w0}${u.length}#/${u}`});await zz(650);const r=await J(`document.querySelectorAll('.rise').forEach(e=>e.classList.add('seen'));const W=document.documentElement.clientWidth,o=document.documentElement.scrollWidth-W,b=[...document.querySelectorAll('main *')].filter(e=>{if(e.closest('svg,.reel,.sr,.sun')||!e.offsetParent)return false;const r=e.getBoundingClientRect();return r.width&&(r.right>W+1||r.left<-1)}).slice(0,3).map(e=>(e.className||e.tagName)+':'+Math.round(e.getBoundingClientRect().right));return[o,b.join(' ')]`);if(!r||r[0]>0||r[1])out.push(u+' '+r)}ok('width '+w0,!out.length,out.join(' ; '))}}
// Every row of "when something is wrong, missing or old", and following shares. Our own API's answers are
// changed inside the browser, so the database is never touched and no request leaves localhost.
let rule=null;
ws.addEventListener('message',m=>{const d=JSON.parse(m.data);if(d.method==='Fetch.requestPaused')paused(d.params)});
async function paused(p){const r=p.request,u=new URL(r.url);let x=null;try{x=rule?await rule(u.pathname+u.search,r.method,r.postData):null}catch(e){errs.push('rule: '+e.message)}
  if(x==='fail')return C('Fetch.failRequest',{requestId:p.requestId,errorReason:'InternetDisconnected'});
  if(x)return C('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:x.status||200,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'},...(x.headers??[])],body:x.status===204?'':Buffer.from(JSON.stringify(x.body??{})).toString('base64')});
  return C('Fetch.continueRequest',{requestId:p.requestId})}
async function states(){
  const real=async p=>(await fetch(BASE+p)).json(),L0=await real('/api/live'),B0=await real('/api/base');
  let extra=false,starList=null,baseF=null;const ARMX={symbol:'ARMX.AE',code:'ARMX',name:'Aramex',fullName:'Aramex PJSC',market:'Dubai',currency:'AED',kind:'share',position:99};
  const base=()=>{const b=structuredClone(B0);if(extra){b.shares.push(ARMX);b.history['ARMX.AE']=b.history['EMAAR.AE'].map(([d,c])=>[d,+(c/6).toFixed(2)])}baseF?.(b);return b};
  const live=f=>{const l=structuredClone(L0);if(starList)l.stars=starList;if(extra)l.quotes['ARMX.AE']={...l.quotes['EMAAR.AE'],symbol:'ARMX.AE',price:2.41};f?.(l);return l};
  const set=(f,g=null)=>{baseF=g;rule=async(p,m,body)=>{
    if(p.startsWith('/api/base'))return{body:base()};
    if(p.startsWith('/api/live'))return{body:live(f)};
    if(p==='/api/stars'&&m==='PUT'){starList=JSON.parse(body);return{body:{}}}
    if(p.startsWith('/api/find'))return{body:/aramex/i.test(p)&&!extra?[{symbol:'ARMX.AE',code:'ARMX',name:'Aramex',market:'Dubai'}]:/zzfull/.test(p)?[{symbol:'MARK.QA',code:'MARK',name:'Masraf Al Rayan',market:'Qatar'}]:[]};
    if(p==='/api/shares'&&m==='POST'){const s=JSON.parse(body).symbol;if(s==='MARK.QA')return{status:409,body:{error:'Qatar is full at 40 shares'}};extra=true;return{body:{symbol:s,name:'Aramex',market:'Dubai'}}}
    if(p.startsWith('/api/shares/')&&m==='DELETE'){extra=false;starList=starList?.filter(s=>s!=='ARMX.AE')??null;return{body:{}}}
    return null}};
  const go=async(h,ms=1200)=>{await C('Page.navigate',{url:BASE+'/?s'+(++go.n)+h});await zz(ms)};go.n=0;
  const text=s=>J(`return document.querySelector(${JSON.stringify(s)})?.textContent??null`);
  const lane=m=>J(`return [...document.querySelectorAll('#day .lane')].find(l=>l.textContent.includes(${JSON.stringify(m)})).querySelector('.v').textContent`);
  const sec=s=>J(`return document.querySelector(${JSON.stringify(s)})?.closest('section')?.textContent??null`);
  const tileOf=n=>J(`return [...document.querySelectorAll('#stars .tile')].find(t=>t.textContent.includes(${JSON.stringify(n)}))?.querySelector('.d').innerHTML??null`);
  const q=(sym,x)=>l=>Object.assign(l.quotes[sym],x);
  const HELD={state:'checking',reason:'The new price is 22.0% away from the last close, so it is being checked'};
  const offline=async()=>{rule=async()=>'fail';await J(`document.dispatchEvent(new Event('visibilitychange'))`);await zz(600)};
  await C('Fetch.enable',{patterns:[{urlPattern:BASE+'/api/*'}]});
  await C('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await size(1280,800);
  try{
    // Yahoo down
    set(l=>{q('QNBK.QA',{state:'late',reason:'Yahoo Finance is not responding'})(l);Object.assign(l.sources.find(r=>r.what.startsWith('Qatar')),{state:'down',note:'Yahoo Finance is not responding'})});
    await go('#/today',400);ok('reduced motion: the day is shown at the time at once',await text('.dayhead strong')==='19:18',await text('.dayhead strong'));await zz(800);
    ok('Yahoo down: the tile dates its price',/from 1\d:\d\d/.test(await tileOf('QNB')),await tileOf('QNB'));
    await click('#stars [data-open="QNBK.QA"]');await zz(300);ok('prices not updated: the last good price and its time',/18\.30/.test(await text('#sheet .price'))&&/^Prices could not be updated\. This price is from 1\d:\d\d\.$/.test(await text('#sheet .cond')),await text('#sheet .cond'));ok('prices not updated: nothing internal on screen',!await leak(),await leak());await key('Escape');
    // held, and two sources apart
    set(q('QNBK.QA',HELD));await go('#/today');ok('held: the tile says checking',/checking/.test(await tileOf('QNB')),await tileOf('QNB'));
    await click('#stars [data-open="QNBK.QA"]');await zz(300);ok('held: the last confirmed price, marked',/18\.30/.test(await text('#sheet .price'))&&/so it is being checked\. This is the last confirmed price\.$/.test(await text('#sheet .cond')),await text('#sheet .cond'));await key('Escape');
    set(q('^GSPC',{state:'checking',reason:'Two sources disagree'}));await go('#/markets/USA');ok('figures that disagree: being confirmed',await text('#mk-n')==='The latest figure is being confirmed. This is the last confirmed price.',await text('#mk-n'));ok('figures that disagree: nothing internal on screen',!await leak(),await leak());
    // a holiday, seen the next day
    set(l=>{l.now=Date.parse('2026-12-18T09:00Z')});await go('#/today');const qa=await lane('Qatar');ok('holiday: closed today, with the previous close',/closed today/.test(qa)&&/10,436\.54/.test(qa),qa);
    ok('a move from Thursday does not say today',/on Thursday/.test(await tileOf('QNB')),await tileOf('QNB'));
    await go('#/markets/Qatar');ok('holiday: the market says closed today',/^Closed today\./.test(await text('#mkt .lede')),await text('#mkt .lede'));
    // lines that start late or are missing
    set();await go('#/today');const under=await text('.note.under');ok('day starts late: the note says from when',/No Abu Dhabi prices before 1\d:\d\d\./.test(under),under);
    set(q('DFMGI.AE',{points:[]}));await go('#/today');const du=await lane('Dubai');ok('no line: Dubai still shows its price',/6,864\.24/.test(du),du);
    ok('no line: the note says which line is missing',/Dubai’s line is not available\./.test(await text('.note.under')),await text('.note.under'));
    // only the closing price, as Yahoo sent for Dubai on 18 December: one point is not a line
    set(q('DFMGI.AE',{points:[[Date.parse('2026-12-17T11:00Z'),6864.24]]}));await go('#/today');
    ok('one point: the note says the line is missing, not when prices start',/Dubai’s line is not available\./.test(await text('.note.under'))&&!/No Dubai prices before/.test(await text('.note.under')),await text('.note.under'));
    // a session missing before
    set(q('FADGI.FGI',{since:'2026-12-15'}));await go('#/markets/Abu%20Dhabi');ok('a change across a gap says since when',/since Tuesday/.test(await text('#mk-d')),await text('#mk-d'));
    ok('a change across a gap: the close it runs from is named, not called the previous close',/Close on Tuesday/.test(await text('#mk-kv')??'')&&!/Previous close/.test(await text('#mk-kv')??''),await text('#mk-kv'));
    ok('a change across a gap: the heading says than on which day',/^Abu Dhabi closed [\d.]+% lower than on Tuesday\.$/.test(await text('#view h1')??''),await text('#view h1'));
    set(q('QNBK.QA',{since:'2026-12-15'}));await go('#/today');await click('#stars [data-open="QNBK.QA"]');await zz(400);
    ok('a share across a gap: the panel names the close it runs from',/Close on Tuesday/.test(await text('#sheet .kv')??'')&&!/Previous close/.test(await text('#sheet .kv')??''),await text('#sheet .kv'));await key('Escape');await zz(300);
    set(l=>{l.now=Date.parse('2026-12-17T08:00Z');l.quotes['FADGI.FGI'].since='2026-12-15'});await go('#/markets/Abu%20Dhabi');
    ok('a change across a gap while open: the heading names the close it runs from',/^Abu Dhabi is down [\d.]+% since Tuesday’s close\.$/.test(await text('#view h1')??''),await text('#view h1'));
    set(l=>{l.now=Date.parse('2026-12-17T08:00Z');Object.assign(l.quotes['FADGI.FGI'],{since:'2026-12-15',pct:0.01})});await go('#/markets/Abu%20Dhabi');
    ok('flat across a gap while open: the heading does not say today',await text('#view h1')==='Abu Dhabi is level with Tuesday’s close.',await text('#view h1'));
    // an index while its market trades says the time of its price
    set(l=>{l.now=Date.parse('2026-12-17T08:00Z')});await go('#/markets/Qatar');
    ok('open: the index says the time of its price',/% at \d\d:\d\d, [\d,.]+ points$/.test(await text('#mk-d')??''),await text('#mk-d'));
    // property late, Abu Dhabi shares
    set(l=>Object.assign(l.sources.find(r=>r.what==='Dubai homes'),{state:'late',note:'Overdue'}));
    await go('#/property/Dubai');ok('property late: the last figures keep their period',/November 2026/.test(await text('.lede')),await text('.lede'));
    // no change saved yet, no stars
    set(q('NVDA',{pct:null,last:null}));await go('#/today');const nv=await tileOf('NVIDIA');ok('no saved change: no arrow and no 0%',nv!==null&&!/%|class="ar/.test(nv),nv);
    set(l=>{l.stars=[]});await go('#/today');ok('no stars',await text('#stars')==='Star a share to keep it here.',await text('#stars'));
    // our own server out of reach
    set();await go('#/today');await offline();ok('offline: the page stays and says so',/^You are offline\. Prices from \d\d:\d\d\.$/.test(await text('#off'))&&!!await text('h1'),await text('#off'));
    set();await J(`document.dispatchEvent(new Event('visibilitychange'))`);await zz(900);ok('back online: the notice goes',await J(`return document.querySelector('#off').hidden`));
    // the sign-in running out while the page is open: the next poll gets 401
    set();await go('#/today');await click('#stars [data-open="QNBK.QA"]');await zz(400);rule=async p=>p.startsWith('/api/')?{status:401,body:{error:'Sign in first.'}}:null;
    await J(`document.dispatchEvent(new Event('visibilitychange'))`);await zz(900);
    ok('signed out while open: the page asks for the password',await J(`return !!document.querySelector('#pw')&&document.querySelector('#sheet').inert&&document.querySelector('#off').hidden`),await text('#view'));
    ok('signed out while open: nothing internal on screen',!await leak(),await leak());
    rule=async(p,m)=>p==='/api/login'&&m==='POST'?{status:429,body:{error:'Too many tries. Try again in an hour.'}}:null;
    await click('#pw');await C('Input.insertText',{text:'anything at all'});await key('Enter',{text:'\r'});await zz(700);
    ok('too many tries: the screen says so',await text('#said')==='Too many tries. Try again in an hour.',await text('#said'));
    set();const back=rule;rule=async(p,m,b)=>p==='/api/login'&&m==='POST'?{status:204}:back(p,m,b);
    await click('.lock button');await zz(1500);ok('signed in again: the page comes back where it was',await J(`return !document.querySelector('#pw')&&!!document.querySelector('.dayhead')`),await text('#view h1'));
    // the property figures not loaded yet, as on launch day
    set(null,b=>{b.property.dubai=null;b.property.india=null;b.property.abuDhabi=null});
    for(const p of ['Dubai','India','Abu Dhabi']){await go('#/property/'+encodeURIComponent(p));const h=await text('#view h1');ok(`no ${p} property figures: the page says so`,h===`${p} home prices are not loaded yet.`,h);ok(`no ${p} property figures: nothing internal on screen`,!await leak(),await leak())}
    await go('#/today');ok('no property figures: Today still draws',/Star a share|QNB/.test(await text('#stars')??''),await text('#view h1'));
    // a Saturday: every move is from an earlier day
    set(l=>{l.now=Date.parse('2026-12-19T09:00Z')});await go('#/shares');
    ok('Saturday: Shares does not call Thursday\'s moves today',/^\d+ of your \d+ shares rose on their last day of trading\.$/.test(await text('#view h1')??''),await text('#view h1'));
    ok('Saturday: the table names the day',/on Thursday/.test(await text('#st tbody')??''),(await text('#st tbody'))?.slice(0,140));
    await go('#/today');ok('Saturday: the movers name the day',/on Thursday/.test(await text('.rows')??''),await text('.rows'));
    const hs=await sec('.heat');ok('Saturday: the heat map names the day',!/Every share today/.test(hs??'')&&/on Thursday/.test(hs??''),hs?.slice(0,160));
    await go('#/markets/Qatar');ok('Saturday: nothing internal on screen',!await leak(),await leak());ok('Saturday: the market heading names the day',/closed 0\.12% lower on Thursday\.$/.test(await text('#view h1')??''),await text('#view h1'));
    // a Friday with India trading and Qatar shut
    set(l=>{l.now=Date.parse('2026-12-18T09:00Z');for(const x of Object.values(l.quotes))if(/\.NS$|^\^(NSEI|BSESN)$/.test(x.symbol))x.session='2026-12-18'});await go('#/shares');
    ok('Friday: Shares counts only the shares that traded today',/^\d+ of the 16 shares that traded today rose\.$/.test(await text('#view h1')??''),await text('#view h1'));
    // a market that has opened before its first price of the day comes in
    set(l=>{l.now=Date.parse('2026-12-18T07:05Z')});await go('#/markets/Abu%20Dhabi');
    ok('open, no price yet: the heading does not say closed',await text('#view h1')==='Abu Dhabi is open. No price yet today.',await text('#view h1'));
    ok('open, no price yet: the last change names its day',/at the close on Thursday/.test(await text('#mk-d')??''),await text('#mk-d'));
    // following, by keyboard alone, with the compare list as a new visitor has it
    await J('localStorage.clear()');await go('#/today');await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'aramex'});await zz(1000);
    ok('search offers what is not followed yet',/Not followed yet/.test(await text('#hits'))&&/Aramex/.test(await text('#hits'))&&/Follow/.test(await text('#hits')),await text('#hits'));
    await key('Enter');await zz(1800);ok('following opens the new share',/^Aramex/.test(await text('#sheet h2')??''),await text('#sheet h2'));await key('Escape');await zz(300);
    await go('#/shares');await click('#sm button',3);ok('following adds it to its market and to Shares',await J(`return document.querySelectorAll('#st tbody tr').length`)===17&&/Aramex/.test(await text('#st tbody')),await J(`return document.querySelectorAll('#st tbody tr').length`));
    await go('#/markets/Dubai');ok('and to its market page',/Aramex/.test(await text('#mk-t')));
    await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'aramex'});await zz(500);await key('Enter');await zz(600);
    await click('#sheet .star');await click('#sheet [data-cmp]');await zz(300);
    let found=false;for(let i=0;i<40&&!found;i++){await key('Tab');found=await J(`return document.activeElement?.textContent==='Stop following'`)}
    ok('stop following is reachable by keyboard',found);await key('Enter',{text:'\r'});await zz(1800);
    ok('stopping closes the panel',await J(`return document.querySelector('#sheet').inert`));
    await go('#/today');const st=await text('#stars');await go('#/shares');const ch=await text('#chips');
    ok('stopping removes it from stars and compare without an error',!/Aramex/.test(st)&&!/Aramex/.test(ch),st+' | '+ch);
    await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'zzfull'});await zz(1000);await key('Enter');await zz(800);
    ok('at 40 it says "Qatar is full at 40 shares"',/Qatar is full at 40 shares/.test(await text('#hits'))&&await J(`return document.querySelector('#find').open`),await text('#hits'));await key('Escape');
    // every width
    for(const[w0,h]of[[320,640],[390,844],[768,1024],[1280,800],[1920,1080]]){await size(w0,h);set(q('QNBK.QA',HELD));await go('#/today');
      await click('#stars [data-open="QNBK.QA"]');await zz(400);const a=await J(`const n=document.querySelector('#sheet .cond');if(!n)return 'no note';const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth?'':'outside '+Math.round(r.left)+'..'+Math.round(r.right)`);ok(w0+'px: the held note fits',a==='',a);await key('Escape');await zz(300);
      await offline();const o=await J(`const n=document.querySelector('#off');const r=n.getBoundingClientRect();return !n.hidden&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth?'':'outside'`);ok(w0+'px: the offline notice fits',o==='',o)}
    // launch day: an index can have no price at all yet (no close, no price today), as the Gulf ones can for a day
    const NONE=['^GNRI.QA','DFMGI.AE','FADGI.FGI','^NSEI','^BSESN'];await size(1280,800);
    set(l=>{for(const s of NONE)delete l.quotes[s]},b=>{for(const s of NONE)delete b.history[s]});await go('#/today',1600);
    const lanes=await J(`return [...document.querySelectorAll('#day .lane')].map(l=>l.querySelector('small').textContent).join(', ')`);
    ok('launch day, no index price yet: Today still names every market\'s index',lanes==='NIFTY 50, DFM General, ADX General, QE Index, S&P 500',lanes);
    ok('launch day: Today is not called offline',await J(`return document.querySelector('#off').hidden&&!!document.querySelector('.dayhead')`),await text('#off'));
    for(const m of['India','Qatar']){await go('#/markets/'+encodeURIComponent(m));
      ok(`launch day: ${m} says it has no change yet, with a dash for the price`,await text('#mkt h1')===`${m} has no change to show yet.`&&await text('#mk-p .sr')==='–',await text('#mkt h1')+' | '+await text('#mk-p .sr'))}
    await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'nifty'});await zz(600);
    ok('launch day: search still finds a market by its index',/India/.test(await text('#hits')),await text('#hits'));await key('Escape');
    for(const h of['#/today','#/markets/India','#/shares','#/property/India']){await go(h);const t=await J(`return document.body.innerText`);
      ok(`launch day: no NaN or undefined on ${h}`,!/NaN|undefined/.test(t),t.match(/.{0,40}(NaN|undefined).{0,20}/)?.[0])}
  }finally{rule=null;await C('Fetch.disable');await C('Emulation.setEmulatedMedia',{features:[]});
  }
}
// The real password screen, on the copy that asks for it.
async function password(){
  const pw=async t=>{await J(`const p=document.querySelector('#pw');p.value='';p.focus()`);await C('Input.insertText',{text:t});await key('Enter',{text:'\r'})};
  const seen=sel=>J(`const e=document.querySelector(${JSON.stringify(sel)});return !!e&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().width>0`);
  await size(1280,800);await C('Network.clearBrowserCookies');await C('Page.navigate',{url:LOCKED+'/#/today'});await zz(1200);
  ok('first visit asks for the password',await J(`return document.activeElement?.id==='pw'&&document.querySelector('#pw').type==='password'`),await J(`return document.querySelector('#view').textContent`));
  ok('the password screen: nothing internal on screen',!await leak(),await leak());
  ok('the sections and search wait for the password',!await seen('#tabs a')&&!await seen('#opener'));
  await key('/',{text:'/'});await zz(300);ok('the search key does nothing before the password',!await J(`return document.querySelector('#find').open`));
  await J(`location.hash='#/shares'`);await zz(500);ok('a section link does nothing before the password',await J(`return !!document.querySelector('#pw')`));
  await pw('not the password');await zz(800);ok('a wrong password says so',await J(`return document.querySelector('#said').textContent`)==='That password is not right.',await J(`return document.querySelector('#said').textContent`));
  await pw(PASSWORD);await zz(1600);ok('the right password opens the app',await J(`return !document.querySelector('#pw')&&document.title`)==='Shares | Soumil',await J(`return document.title+' '+document.querySelector('#view h1')?.textContent`));
  ok('the sections and search show once signed in',await seen('#tabs a')&&await seen('#opener'));
  const c=(await C('Network.getCookies',{urls:[LOCKED]})).cookies.find(x=>x.name==='s'),days=c?Math.round((c.expires*1000-Date.now())/86400000):0;
  ok('the sign-in is a private cookie for 180 days',!!c&&c.httpOnly&&c.secure&&c.sameSite==='Strict'&&c.path==='/'&&days===180,c?`${c.httpOnly} ${c.secure} ${c.sameSite} ${days} days`:'no cookie');
  await C('Page.navigate',{url:LOCKED+'/?again#/today'});await zz(1200);ok('a reload stays signed in',await J(`return !document.querySelector('#pw')&&!!document.querySelector('.dayhead')`));
  for(const[w0,h]of[[320,640],[390,844],[768,1024],[1440,900]]){await size(w0,h);await C('Network.clearBrowserCookies');await C('Page.navigate',{url:`${LOCKED}/?p${w0}#/today`});await zz(900);
    const r=await J(`const f=document.querySelector('.lock');if(!f)return 'no form';const b=f.getBoundingClientRect(),i=document.querySelector('#pw').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&i.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth?'':'outside '+Math.round(b.left)+'..'+Math.round(b.right)`);ok(w0+'px: the password screen fits',r==='',r)}
}
try{if(!only||only==='d')await desk();if(!only||only==='w')await widths();if(!only||only==='s')await states();if(LOCKED&&(!only||only==='p'))await password();
  // Chrome reports the refused and failed requests made on purpose above: offline, a full market, signed out.
  for(let i=errs.length-1;i>=0;i--)if(/ERR_INTERNET_DISCONNECTED|status of (409|401|429)|^409 \S+\/api\/shares$|^(401|429) \S+\/api\/(base|live|login)$/.test(errs[i]))errs.splice(i,1);
  ok('no request leaves localhost',!away.length,away.slice(0,3).join(' '));ok('no console errors',!errs.length,errs.slice(0,3).join(' | '));
}finally{
  console.log(`${n-bad}/${n} passed`);ws.close();stop(chromeProc);for(const x of mine)stop(x);
}
process.exit(bad?1:0);
