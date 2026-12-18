// Builds the pages into dist/site: one script, the approved stylesheet, and the two typefaces served
// from this app, so the browser never asks Google Fonts or any other site for anything.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const OUT = 'dist/site';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT + '/fonts', { recursive: true });

await build({ entryPoints: ['web/main.ts'], bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', outfile: OUT + '/app.js', logLevel: 'warning' });
for (const f of ['index.html', 'style.css', '_headers']) cpSync('web/' + f, `${OUT}/${f}`);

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
