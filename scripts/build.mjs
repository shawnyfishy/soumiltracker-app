// Builds the pages into dist/site: one script, the approved stylesheet, and the two typefaces served
// from this app, so the browser never asks Google Fonts or any other site for anything.
// Then writes .vercel/output, which Vercel deploys as it is: the pages, one function, its routes and the
// ten timed jobs. scripts/serve.ts serves the same folder on this PC.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { SCHEDULE } from '../src/schedule.ts';
import { parseAbuDhabi, parseIndia } from '../src/property/manual.ts';

// A home-figures file the app could not read stops the build here, so the deploy before it stays live.
parseIndia(readFileSync('data/india.csv', 'utf8'));
parseAbuDhabi(readFileSync('data/abu-dhabi.csv', 'utf8'));

const OUT = 'dist/site';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT + '/fonts', { recursive: true });

await build({ entryPoints: ['web/main.ts'], bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', outfile: OUT + '/app.js', logLevel: 'warning' });
for (const f of ['index.html', 'style.css']) cpSync('web/' + f, `${OUT}/${f}`);

// Latin and Latin Extended only. The family names match the stylesheet.
const FACES = [['literata', 'opsz', 'Literata'], ['schibsted-grotesk', 'wght', 'Schibsted Grotesk']];
let css = '';
for (const [pkg, file, family] of FACES) {
  const dir = `node_modules/@fontsource-variable/${pkg}/`;
  for (const block of readFileSync(dir + file + '.css', 'utf8').split('/*').slice(1)) {
    const name = block.slice(0, block.indexOf('*/')).trim();
    if (!/-latin(-ext)?-/.test(name) || name.includes('italic')) continue;
    const font = block.match(/url\(\.\/files\/([^)]+)\)/)[1];
    cpSync(dir + 'files/' + font, `${OUT}/fonts/${font}`);
    css += '/*' + block.replace(/font-family: '[^']+'/, `font-family: '${family}'`).replace('./files/', 'fonts/');
  }
}
if (!css.includes("'Literata'") || !css.includes("'Schibsted Grotesk'")) throw new Error('A typeface is missing from the build');
writeFileSync(OUT + '/fonts.css', css);
console.log('Built', OUT);

// Sent with every page and answer. The page loads only its own files, cannot be framed, and is kept out of search.
export const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
};
// The prices, the password and the jobs go to the function, with the path kept in __path in case Vercel hands
// the function the rewritten address. Everything else is a file.
export const API = '^/(api(?:/.*)?|proof)$';

const VERCEL = '.vercel/output', FN = VERCEL + '/functions/api.func';
rmSync(VERCEL, { recursive: true, force: true });
mkdirSync(FN, { recursive: true });
cpSync(OUT, VERCEL + '/static', { recursive: true });
await build({
  entryPoints: ['src/vercel.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: FN + '/index.js',
  loader: { '.csv': 'text' }, legalComments: 'none', logLevel: 'warning',
  // Some packages still call require(); this gives the module one.
  banner: { js: "import { createRequire as __req } from 'node:module'; const require = __req(import.meta.url);" },
});
writeFileSync(FN + '/package.json', JSON.stringify({ type: 'module' }));
// 60 s is allowed on Hobby with or without Fluid compute; the daily job's history load on launch day needs about 20.
writeFileSync(FN + '/.vc-config.json', JSON.stringify({ runtime: 'nodejs24.x', handler: 'index.js', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: false, maxDuration: 60 }, null, 2));
writeFileSync(VERCEL + '/config.json', JSON.stringify({
  version: 3,
  routes: [
    { src: '/(.*)', headers: HEADERS, continue: true },
    { src: API, dest: '/api?__path=/$1' },
    { handle: 'filesystem' },
  ],
  crons: SCHEDULE.map(({ path, schedule }) => ({ path, schedule })),
}, null, 2));
console.log('Built', VERCEL);
