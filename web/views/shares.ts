// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from '../lib/format.ts';
import { FLAG, flag, path, thin, dot, spark, teeth, STAR, PLUS, CROSS, seg, wire, face, plot } from '../lib/pieces.ts';
import { chart, dateTicks, hourTicks } from '../lib/chart.ts';
import { spring, springs } from '../lib/spring.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from '../state.ts';
import { star, add, mover, tile, flip, heat, split, table, shareCols, ui, reveal, beat } from '../parts.ts';

/* ================= SHARES ================= */
let smarket='All',srange='1Y';
export const Shares={
  html(){
    // Only a share that traded today has a move from today. Before the open, at weekends and on holidays, say so.
    const T=SH.filter(s=>s.session===TODAY&&!s.since&&s.d!=null),all=T.length===SH.length,r=(all||!T.length?SH:T).filter(s=>dir(s.d)==='up').length;
    return`<h1 class="bi">${all?`${r} of your ${SH.length} shares rose today.`:T.length?`${r} of the ${T.length} shares that traded today rose.`:`${r} of your ${SH.length} shares rose on their last day of trading.`}</h1><p class="lede bi" style="--i:1">Put up to four side by side, or open any share for its full history.</p>
    <section class="card bi" style="--i:2;margin-top:40px"><div class="k2"><div><h3>Side by side</h3><p class="sub">Change since the start of the period, so different currencies can share one chart</p></div>${seg('cr',[['1M','1 month'],['3M','3 months'],['1Y','1 year']],srange)}</div><div class="chips" id="chips"></div>${plot('cplot','Shares compared.')}</section>
    <section class="block"><div class="bar2 rise"><h2>All shares</h2><div class="tools">${seg('sm',[['All'],['Starred'],['Qatar'],['Dubai'],['India'],['USA']],smarket,'scroll wide')}${seg('sc',[['own','Own currency'],['QAR','In riyals']],ui.riyals?'QAR':'own')}</div></div><div id="st"></div></section>`},
  mount(){wire('cr',r=>{srange=r;this.cmp()});wire('sc',c=>{ui.riyals=c==='QAR';this.t.body()});wire('sm',m=>{smarket=m;this.t.rows(this.rows())});
    this.t=table($('#st'),{rows:this.rows(),cols:shareCols(),sort:'d',limit:25,empty:'No starred shares yet. Tap a star to add one.'});this.cmp()},
  rows(){return SH.filter(s=>smarket==='All'||(smarket==='Starred'?stars.has(s.id):s.m===smarket))},
  cmp(){
    const el=$('#cplot');if(!el)return;const a=back({'1M':1,'3M':3,'1Y':12}[srange]),L=cmp.map(([id,k])=>[share(id),CMP[k]]);
    const days=[...new Set(L.flatMap(([s])=>V.cal[s.m]))].filter(d=>d>=a).sort(),lines=L.map(([s,color])=>{const c=V.cal[s.m],b=s.h[since(c,s.h,{'1M':1,'3M':3,'1Y':12}[srange])],at=new Map(c.map((d,i)=>[d,s.h[i]]));let q=b;return{name:s.n,color,v:days.map(d=>{q=at.get(d)??q;return pct(q,b)})}});
    $('#chips').innerHTML=L.map(([s,c],i)=>`<span class="chip"><i style="background:${c}"></i>${esc(s.n)} ${col(lines[i].v.at(-1),1)}<button type="button" data-cmp="${esc(s.id)}" aria-label="Remove ${esc(s.n)}">${CROSS}</button></span>`).join('')+(L.length<4?`<button type="button" class="chip plus" data-find="cmp">${PLUS}Add a share</button>`:'<span class="note">Four is the most. Remove one to add another.</span>');
    if(!L.length){$('svg',el).innerHTML='';return}
    const X=days.map(MS),sg=v=>(v>0?'+':'')+num(v,1)+'%';chart(el,{x:X,lines,base:0,fy:sg,fa:v=>(v>0?'+':'')+Math.round(v*10)/10+'%',fx:t=>day(t),ticks:dateTicks(X)});
  },
  size(){this.cmp()}
};
