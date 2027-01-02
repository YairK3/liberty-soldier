// Run from the unpacked folder. Uses the packaged Python launcher and the
// real-time loop, checking all HTTP responses and rejecting external requests.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const port=process.env.TEST_PORT||'17865';
const server=spawn(process.env.PYTHON||'python3',['play.py','--no-browser','--port',port],{
  cwd:fileURLToPath(new URL('..',import.meta.url)),stdio:['ignore','pipe','inherit']});
let browser;
try {
  const lines=createInterface({input:server.stdout});
  const [ready]=await Promise.race([once(lines,'line'),once(server,'exit').then(()=>{throw Error('Could not start play.py');})]);
  const origin='http://127.0.0.1:'+port;
  assert(ready.includes(origin));
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000); // the first drop bakes a whole planet, slow without a graphics card
  const mistakes=[], assets=new Set();
  page.on('pageerror',e=>mistakes.push(e.message));
  page.on('response',r=>{if(r.status()>=400)mistakes.push([r.status(),r.url()]);else assets.add(r.url());});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin || ['data:','blob:'].includes(url.protocol))return route.continue();
    mistakes.push('External request '+url.href);
    return route.abort();
  });
  await page.goto(origin+'/');
  await page.waitForFunction(()=>!document.getElementById('loading'),null,{timeout:90000});
  // a first launch asks for a difficulty; one click on it drops into the training
  const leave=async()=>{ await page.keyboard.press('Escape'); await page.click('#quitBtn'); if(await page.evaluate(()=>G.state!=='menu')) await page.click('#quitBtn'); };
  const t0=Date.now();
  await page.click('#diffPick [data-dd="1"]');
  await page.waitForFunction(()=>G.state==='play'&&!!G.tut);
  console.log('first drop after',Date.now()-t0,'ms');
  assert.equal(await page.evaluate(()=>SAVE.diffSet&&SAVE.difficulty),1);
  await leave();
  await page.waitForFunction(()=>G.state==='menu');
  await page.evaluate(() => openOperations());
  assert(await page.evaluate(async()=>{await document.fonts.load('bold 19px "Barlow Condensed"');return document.fonts.check('bold 19px "Barlow Condensed"');}));
  await page.click('#ops-defense');
  await page.waitForFunction(()=>G.state==='play'&&G.arcade.prep<11);
  await leave();
  await page.waitForFunction(()=>G.state==='menu'&&!G.arcade);
  await page.setViewportSize({width:840,height:510});
  await page.evaluate(() => openOperations());
  await page.click('#ops-range');
  await page.waitForFunction(()=>!!G.range);
  await page.click('#rangeExit');
  await page.waitForFunction(()=>G.state==='menu'&&!G.range);
  await page.evaluate(()=>setBriefTab('settings'));
  await page.setInputFiles('#svFile',{name:'veteran.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({level:3,best:4,wins:3,tutDone:true,samples:{c:5,r:1}}))});
  await page.waitForFunction(()=>SAVE.wins===3);
  assert.equal(await page.evaluate(()=>tutDue()),false); // a veteran's save gets no training
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(SAVE_KEY)).samples.c),5);
  const version=await page.evaluate(()=>window.__VER);
  await page.waitForTimeout(250);
  assert.deepEqual(mistakes,[]);
  console.log('Launch, local assets, first drop, live solo clock, pause, exit, small range, return and veteran import OK.',version,assets.size,'resource URLs.',browser.version());
}finally{
  await browser?.close();
  server.kill();
}
