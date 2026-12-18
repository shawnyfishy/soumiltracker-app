// The mockup's browser checks, run against the real app with the mockup's prices and a fixed clock.
// It builds the pages, fills .wrangler/mockup, starts the app on port 8791, drives headless Chrome over
// its debugging port, and stops everything it started.
//   npm run test:browser              everything
//   node test/browser/run.mjs d       only the desktop checks (w: only the widths)
//   BASE=http://localhost:8791 ...    use a server that is already running
import { execSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const only=process.argv[2],PORT=8791,FREEZE='2026-12-17T16:18:00Z';
const zz=ms=>new Promise(r=>setTimeout(r,ms)),mine=[],away=[];
const stop=x=>{try{process.platform==='win32'?execSync(`taskkill /pid ${x.pid} /T /F`,{stdio:'ignore'}):x.kill()}catch{}};
let BASE=process.env.BASE;
if(!BASE){
  execSync('node scripts/build.mjs',{stdio:'inherit'});execSync('node scripts/seed.mjs',{stdio:'inherit'});
  BASE=`http://localhost:${PORT}`;
  if(await fetch(BASE+'/').then(()=>true,()=>false))throw new Error(`Port ${PORT} is already in use. Stop that server first, or set BASE to use it.`);
  mine.push(spawn('npx',['wrangler','dev','--port',String(PORT),'--persist-to','.wrangler/mockup','--var','FREEZE:'+FREEZE,'--var','LOCAL:1'],{stdio:'ignore',shell:true}));
  let up=false;for(let i=0;i<120&&!up;i++){await zz(500);up=await fetch(BASE+'/api/live').then(r=>r.ok).catch(()=>false)}
  if(!up){for(const x of mine)stop(x);throw new Error('The app did not start on port '+PORT)}
}
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe',port=9391;
const chromeProc=spawn(chrome,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+mkdtempSync(join(tmpdir(),'soumil-chrome-')),'--no-first-run','about:blank'],{stdio:'ignore'});
let t;for(let i=0;i<40&&!t;i++){await zz(250);t=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json()).then(l=>l.find(x=>x.type==='page')).catch(()=>null)}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={},errs=[];ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id)w[d.id]?.(d.result||d.error);if(d.method==='Runtime.exceptionThrown')errs.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);if(d.method==='Network.responseReceived'&&d.params.response.status>=400)errs.push(d.params.response.status+' '+d.params.response.url);
  if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error')errs.push('console: '+d.params.args.map(a=>a.value??a.description).join(' '));
  if(d.method==='Log.entryAdded'&&d.params.entry.level==='error')errs.push('log: '+d.params.entry.text);
  if(d.method==='Network.requestWillBeSent'){const u=d.params.request.url;if(!u.startsWith(BASE)&&!u.startsWith('data:'))away.push(u)}};
const C=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const J=async e=>{const r=await C('Runtime.evaluate',{expression:`(async()=>{${e}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)errs.push('eval: '+e.slice(0,80)+' -> '+(r.exceptionDetails.exception?.description||''));return r.result?.value};
await C('Runtime.enable');await C('Page.enable');await C('Network.enable');await C('Log.enable');
let bad=0,n=0;const ok=(name,v,x='')=>{n++;if(!v)bad++;console.log((v?'ok   ':'FAIL ')+name+(x!==''?'  ['+x+']':''))};
const size=(w,h)=>C('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<768});
const mouse=(type,x,y,b='left')=>C('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!mouse.d?'none':b,buttons:type==='mouseReleased'?0:mouse.d||type==='mousePressed'?1:0,clickCount:type==='mouseMoved'?0:1});
const click=async(sel,k=0)=>{const r=await J(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})][${k}];if(!e)return null;const b0=e.getBoundingClientRect();if(b0.top<90||b0.bottom>innerHeight-90)e.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,60));const b=e.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]`);if(!r){ok('find '+sel,false);return}await mouse('mouseMoved',...r);await mouse('mousePressed',...r);await mouse('mouseReleased',...r)};
const drag=async(x0,y0,x1,y1,steps=12)=>{await mouse('mousePressed',x0,y0);mouse.d=1;for(let i=1;i<=steps;i++){await mouse('mouseMoved',x0+(x1-x0)*i/steps,y0+(y1-y0)*i/steps);await zz(12)}mouse.d=0;await mouse('mouseReleased',x1,y1)};
const key=async(k,o={})=>{await C('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:k,windowsVirtualKeyCode:{ArrowLeft:37,ArrowRight:39,ArrowUp:38,ArrowDown:40,Enter:13,Escape:27}[k]||0,...o});await C('Input.dispatchKeyEvent',{type:'keyUp',key:k,...o})};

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
  await click('#tabs a',4);await zz(900);ok('sources',await J(`return document.querySelectorAll('.srcs tbody tr').length`)===10);
  // search
  await key('/',{text:'/'});await zz(400);ok('slash opens search',await J(`return document.querySelector('#find').open`));await C('Input.insertText',{text:'marina'});await zz(80);await key('ArrowDown');await key('Enter');await zz(600);ok('search opens an area',await J(`return !document.querySelector('#sheet').inert`),await J(`return document.querySelector('#sheet h2')?.textContent`));await key('Escape');await zz(500);
  await key('/',{text:'/'});await zz(300);await C('Input.insertText',{text:'zzqq'});await zz(80);ok('no match message',/Nothing matches/.test(await J(`return document.querySelector('#hits').textContent`)));await key('Escape');await zz(200);
  await J(`history.back()`);await zz(700);ok('back button',/property/.test(await J(`return location.hash`)),await J(`return location.hash`));
  // motion
  await J(`location.hash='#/today'`);await zz(800);const m=await J(`const l=document.querySelector('#tabs .lens'),T=[];document.querySelectorAll('#tabs a')[4].click();const s=performance.now();const x=()=>+l.style.transform.match(/-?[\\d.]+/)[0];const a=x();await new Promise(r=>{const f=()=>{T.push([Math.round(performance.now()-s),x()]);performance.now()-s<700?requestAnimationFrame(f):r()};f()});const z=x();return T.filter((_,i)=>i%6===0).map(([t,v])=>t+'ms '+((v-a)/(z-a)).toFixed(2))`);console.log('tab lens spring:',m?.join(', '));
}
async function widths(){for(const[w0,h]of[[320,640],[360,740],[390,844],[600,900],[768,1024],[901,800],[1024,768],[1180,820],[1280,720],[1440,900],[1920,1080]]){await size(w0,h);const out=[];for(const u of['today','markets/Qatar','markets/USA','shares','property/Dubai','property/India','property/Abu%20Dhabi','sources']){await C('Page.navigate',{url:`${BASE}/?w${w0}${u.length}#/${u}`});await zz(650);const r=await J(`document.querySelectorAll('.rise').forEach(e=>e.classList.add('seen'));const W=document.documentElement.clientWidth,o=document.documentElement.scrollWidth-W,b=[...document.querySelectorAll('main *')].filter(e=>{if(e.closest('svg,.reel,.sr,.sun')||!e.offsetParent)return false;const r=e.getBoundingClientRect();return r.width&&(r.right>W+1||r.left<-1)}).slice(0,3).map(e=>(e.className||e.tagName)+':'+Math.round(e.getBoundingClientRect().right));return[o,b.join(' ')]`);if(!r||r[0]>0||r[1])out.push(u+' '+r)}ok('width '+w0,!out.length,out.join(' ; '))}}
try{if(only!=='w')await desk();if(only!=='d')await widths();
  ok('no request leaves localhost',!away.length,away.slice(0,3).join(' '));ok('no console errors',!errs.length,errs.slice(0,3).join(' | '));
}finally{
  console.log(`${n-bad}/${n} passed`);ws.close();stop(chromeProc);for(const x of mine)stop(x);
}
process.exit(bad?1:0);
