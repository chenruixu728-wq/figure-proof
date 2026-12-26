const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const path=require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const output = path.join(root,'runs','screens');
fs.mkdirSync(output,{recursive:true});
(async () => {
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run']});
 try {
 const ctx=await browser.newContext({locale:'en-US',offline:true,acceptDownloads:true});
 const page=await ctx.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url())});
 page.setDefaultTimeout(4500);
 for (const [w,h] of [[1280,930],[960,900],[768,1024],[540,940],[390,844],[320,650],[1536,900]]) {
  await page.setViewportSize({width:w,height:h});
  await page.goto(pathToFileURL(path.join(root,'proof.html')).href,{waitUntil:'load'});
  const loc = selector=>page.locator(selector), click=sel=>loc(sel).click();
  await loc('.pick').first().waitFor();
  const check=async stage=>{
   const o=await page.evaluate(()=>[document.documentElement.scrollWidth, window.innerWidth,
    document.querySelector('.sheet').scrollWidth,document.querySelector('.sheet').clientWidth,
    Array.from(document.querySelectorAll('img')).filter(x=>x.complete&&!x.naturalWidth).length]);
   if(o[0]>o[1]+1||o[2]>o[3]+1||o[4]) errors.push([w,stage,o]);
  };
  for (const lang of ['en','zh']) {
   if(lang==='zh') await click('#language');
   for (let j=0;j<6;j++){
    await loc('#cases button').nth(j).click();
    await check('case '+lang+'/'+j);
    if (j===0) {
     if([1280,390,768].includes(w))await page.screenshot({path:path.join(output,lang+w+'.png'),fullPage:true});
     if(w===1280&&lang==='en'){
      await click('#action');
      assert.match(await loc('#modal-body').innerText(),/viaduct/);
      const [download] = await Promise.all([page.waitForEvent('download'),click('#modal-body button')]);
      const actual=fs.readFileSync(await download.path());
      assert.deepEqual(actual,fs.readFileSync(path.join(root,'sample','approved.md')));
      await click('#close');
     }
    }
    if (j===5) {
     if(w===1280&&lang==='en')await page.screenshot({path:path.join(output,'references.png'),fullPage:true});
     await click('#action');
     assert.match(await loc('#modal-body').innerText(),/bridge/);
     assert.match(await loc('#modal-body').innerText(),/5 link destinations|5 个普通链接/);
     if(w===1280&&lang==='en')await page.screenshot({path:path.join(output,'reference-changes.png')});
     const [d]=await Promise.all([page.waitForEvent('download'),click('#modal-body button')]);
     assert.deepEqual(fs.readFileSync(await d.path()),fs.readFileSync(path.join(root,'sample','references-approved.md')));
     await click('#close');
    }
    await click('#action'); await check('action '+lang+'/'+j); await page.keyboard.press('Escape');
   }
   await click('#baseline');
   await check('control');
   assert.equal(await loc('.pick .wrong').count(),0);
   assert.match(await loc('#heading').innerText(),/reference is wrong|本身就是错/);
   assert.equal(await loc('#pair img').first().getAttribute('src'),await loc('#pair img').last().getAttribute('src'));
   if(w===1280&&lang==='en')await page.screenshot({path:path.join(output,'control.png'),fullPage:true});
   await click('#proof');assert.match(await loc('#modal-body').innerText(),/control\/self-approved/);await click('#close');
   await click('#baseline');
   assert.equal(await loc('.pick .wrong').count(),2);
   await click('#matrix');
   if(w===1280&&lang==='en')await page.screenshot({path:path.join(output,'matrix.png')});
   assert.equal(await loc('.trials button').count(),120);await check('grid');
   await loc('.trials button').nth(119).click();assert.equal(await loc('.pick .wrong').count(),4);
   await click('#proof');await check('proof');await click('#close');
   await loc('.pick').nth(3).click();
   assert.match(await loc('#slot').innerText(),/Walk|步行/);
   await loc('#cases button').nth(0).click();
  }
  console.log('tested',w);
 }
 if (process.argv[2]){
 await page.goto(pathToFileURL(path.resolve(process.argv[2])).href);
 assert.equal(await page.locator('#matrix').isVisible(),false);
 assert.equal(await page.locator('.pick').count(),5);
 await page.click('#action');assert.match(await page.locator('#modal-body').innerText(),/L15/);
 }
 assert.deepEqual(errors,[]);console.log('PASS no remote fetch, no overflow, correct downloads');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
