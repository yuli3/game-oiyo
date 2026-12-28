import {createRequire} from 'module';import http from 'http';import fs from 'fs';
const {chromium}=createRequire('/')('playwright');
const mt={html:'text/html',js:'text/javascript',mp3:'audio/mpeg',glb:'model/gltf-binary',woff2:'font/woff2'};
http.createServer((q,r)=>{const f='public'+(q.url.split('?')[0]==='/'?'/index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':mt[f.split('.').pop()]||''});r.end(d)})}).listen(8123);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const w=+(process.argv[3]||1280),h=+(process.argv[4]||720);const p=await b.newPage({viewport:{width:w,height:h}});
p.on('console',m=>['error','warning'].includes(m.type())&&console.log(m.text().slice(0,600)));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:8123/?manual&seed=7&lang=${process.argv[5]||'en'}`);await p.waitForFunction(()=>window.G,{timeout:60000});
const steps=JSON.parse(fs.readFileSync(process.argv[2]));for(const s of steps){const t0=Date.now();await p.evaluate(s.js);if(s.wait)await p.waitForTimeout(s.wait);if(s.name){await p.evaluate(()=>G.frame(1/60));await p.screenshot({path:`/tmp/kfn/${s.name}.jpg`,type:'jpeg',quality:88});}console.log(s.name||'-',Date.now()-t0)}
await b.close();process.exit()
