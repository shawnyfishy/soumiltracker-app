// Moved from the approved mockup (design/mockup). Typed loosely: see web/tsconfig.json.
import { CALM } from './format.ts';

/* springs tuned to the reference: half way at 90ms, settled by 400ms with a hair of overshoot */
export const springs=new Set<any>();let raf=0,last=0;
export function tick(t){const dt=Math.min(.032,(t-last)/1e3||.016);last=t;for(const s of springs){let rest=true;const n=Math.max(1,Math.round(dt/.004)),h=dt/n;for(const k in s.to){for(let i=0;i<n;i++){s.v[k]+=(-s.k*(s.at[k]-s.to[k])-s.c*s.v[k])*h;s.at[k]+=s.v[k]*h}if(Math.abs(s.v[k])>.02||Math.abs(s.at[k]-s.to[k])>.002)rest=false;else{s.at[k]=s.to[k];s.v[k]=0}}s.draw(s.at);if(rest){springs.delete(s);s.done?.()}}raf=springs.size?requestAnimationFrame(tick):0}
export const spring=(at,draw,k=360,c=32)=>{const s:any={at:{...at},to:{...at},v:Object.fromEntries(Object.keys(at).map(x=>[x,0])),draw,k,c,go(to,now){Object.assign(s.to,to);if(CALM||now){Object.assign(s.at,s.to);for(const q in s.v)s.v[q]=0;draw(s.at);s.done?.();return}springs.add(s);if(!raf){last=performance.now();raf=requestAnimationFrame(tick)}}};draw(s.at);return s};
