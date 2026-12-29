// Common Playwright fixture. Run from the repository root. The optional frozen
// loop allows deterministic simulation in page.evaluate while preserving UI RAFs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ogg':'audio/ogg','.webp':'image/webp','.json':'application/json','.wav':'audio/wav','.woff2':'font/woff2'};
export async function game({root = fileURLToPath(new URL('../',import.meta.url)), freeze=false, viewport={width:1280,height:720}, seed=2804, init, missing=null}={}) {
  const dir = resolve(root);
  const server = createServer(async (req,res)=>{
    try {
      const url = new URL(req.url,'http://localhost');
      const file = resolve(dir,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if (!file.startsWith(dir+sep)) throw Error();
      const data = await readFile(file);
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  const errors=[];
  let browser;
  const close=async()=>{await browser?.close();server.close();assert.deepEqual(errors,[]);};
  try {
    browser=await chromium.launch();
    const context=await browser.newContext({viewport});
    await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await context.addInitScript(({freeze,seed})=>{
      if(seed!==null){
        let n=seed|0;
        Math.random=()=>{let v=n=(Math.imul(n,1664525)+1013904223)|0;return (v>>>0)/4294967296;};
      }
      if(freeze){
        const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=fn=>fn.name==='frame'||fn.name==='capped'||(typeof nextFrame!=='undefined' && fn===nextFrame) ? 0 : raf(fn);
      }
    },{freeze,seed});
    if(init) await context.addInitScript(init);
    // Top-down unless the test names a view: the default view of the game may change, what a test means must not.
    // VIEW=25d node tests/<name>.mjs runs a top-down test in the tilted view, to look for trouble there.
    const open=async (suffix='')=>{
      if(!/[?&]view=/.test(suffix)) suffix+=(suffix?'&':'?')+'view='+(process.env.VIEW||'top');
      const page=await context.newPage();
      page.on('response',r=>{if(r.status()>=400&&!(missing&&missing.test(r.url())))errors.push(r.status()+" "+r.url());}); // a file the game asks for is missing (`missing`: ones the test takes away on purpose)
      page.on('pageerror',e=>{errors.push(e.stack||e.message); console.error(e);});
      await page.goto(url+suffix);
      await page.waitForFunction(()=>!document.getElementById('loading')||document.getElementById('loading').textContent.includes('Something went wrong'),null,{timeout:90000});
      assert.equal(await page.locator('#loading').count(),0,errors.join('\n'));
      return page;
    };
    return {page:await open(), open, browser, context, url, errors, close};
  }catch(err){await browser?.close(); server.close();throw err;}
}
