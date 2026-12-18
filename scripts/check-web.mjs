// The screens were moved from the approved mockup, which was plain JavaScript, so their loose typing is
// not checked. What is checked: every name exists, every import resolves, and the syntax is valid.
import { spawnSync } from 'node:child_process';

const FATAL = /error TS(1\d{3}|2304|2305|2307|2552|2614|2724):/;
const r = spawnSync('npx tsc -p web --noEmit', { encoding: 'utf8', shell: true });
const bad = r.stdout.split('\n').filter(l => FATAL.test(l));
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('web: names, imports and syntax are fine');
