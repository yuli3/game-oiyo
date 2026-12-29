// node tools/bake.cjs — every weapon look as one small picture (needs http server on 4401 in prototypes/bell-warden)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const root = path.join(__dirname, '..'), out = path.join(root, '../../public/games/bell-warden/arms');
  execFileSync(path.join(root, '../../node_modules/.bin/esbuild'), [path.join(root, 'src/bake.ts'), '--bundle', '--format=iife', `--outfile=${path.join(root, 'out/bake.js')}`, '--log-level=error']); fs.writeFileSync(path.join(root, 'out/bake.html'), '<!doctype html><script src=bake.js></script>');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log(e.message));
  await p.goto('http://127.0.0.1:4401/out/bake.html'); await p.waitForFunction('window.ok', null, { timeout: 30000 }); const all = await p.evaluate('bake()'); let n = 0;
  for (const [k, u] of all) { const d = Buffer.from(u.split(',')[1], 'base64'); n += d.length; fs.writeFileSync(path.join(k === 'lantern' ? path.dirname(out) : out, `${k}.webp`), d); } console.log(all.length, n); await b.close();
})();
