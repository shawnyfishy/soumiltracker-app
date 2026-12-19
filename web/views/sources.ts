// Moved from the approved mockup (design/mockup/app.js). Typed loosely: see web/tsconfig.json.
import { $, $$, esc, num, pct, dir, chg, col, SYM, RATE, money, whole, big, MS, day, clock, clamp, mix, hex, mixc, lum, say, join, N, CALM } from '../lib/format.ts';
import { V, TODAY, SAY, IX, MAIN, SH, DXB, IND, C0, C12, CITYY, ORDER, LANES, CITY, WEEK, key, now, nowMs, hh, shift, open, live, when, hoursOf, hoursNext, dayname, monthYear, quarter, half, nextHalf, back, since, share, home, load, save, stars, cmp, CMP, hooks } from '../state.ts';

/* ================= SOURCES ================= */
/** The latest figure of one source: a date and minute for prices, the period for homes, or why there is none. */
const latest=r=>{if(!r.latest)return r.note;const t=r.what==='Dubai homes'?monthYear(r.latest):r.what==='India homes'?quarter(r.latest):r.what==='Abu Dhabi homes'?half(r.latest):(r.asOf?day(r.asOf,{day:'numeric',month:'short',timeZone:'Asia/Qatar'})+', '+clock(hh(r.asOf)):day(r.latest,{day:'numeric',month:'short'}));return r.state==='ok'?t:`${t}. ${r.note}`};
export const Sources={
  html(){const R=[
    ...V.sources.map(r=>[r.what,r.source,r.check,latest(r),r.state==='ok'])];
    return`<h1 class="bi">Where every number comes from.</h1><p class="lede bi" style="--i:1">Ten sets of numbers, with the date of the latest figure in each. The app never makes up or fills in a price.</p>
    <section class="srcs bi" style="--i:2"><div class="tw"><table><thead><tr><th scope="col">What</th><th scope="col">Source</th><th scope="col">Checked against</th><th scope="col">Latest figure</th></tr></thead><tbody>${R.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td><span class="ok${r[4]?'':' wait'}">${esc(r[3])}</span></td></tr>`).join('')}</tbody></table></div></section>
    <section class="block three rules">${[['One month can mislead','Dubai sales keep being registered long after the month ends. Yearly changes compare two full 12-month periods, never one month with another.'],['Our own daily change','Yahoo’s “previous close” was wrong for all 8 Qatar shares we tested. The app works out each change from the last two closing prices instead.'],['Strange jumps wait','A move past the normal limit is held as “checking” until a second reading agrees.'],['Gaps stay gaps','The free history has no Friday prices for Dubai and no past values for the Gulf indexes. The app saves its own from launch day.'],['Old numbers say so','If a source stops answering, you see the last good price, its date and the name of the source that failed.'],['Homes measured differently','Dubai counts registered area, India counts carpet area. Compare areas inside one country, not across the two.']].map(([a,b])=>`<div class="card rise"><h3>${a}</h3><p>${b}</p></div>`).join('')}</section>
    <p class="note mid" style="margin-top:40px">Dubai home figures: Data Dubai, under the CC BY 4.0 licence.</p>`},
  mount(){}
};
