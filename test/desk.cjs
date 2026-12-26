// Optional real-browser test. Requires local Chrome and playwright-core.
// No network access, server, credentials or model required.
const {chromium}=require('playwright-core');
const {readFileSync,mkdirSync}=require('node:fs');
const {basename,join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=resolve(__dirname,'..');
const fromRoot=name=>join(root,name);
const screenshots=fromRoot('runs/screens');
const read=name=>readFileSync(fromRoot(name));
const items=[
  {edition:'tram',source:'sample/references-swapped.md',proposed:'sample/references-approved.md',
    json:'handoff/tram.json',images:['exchange','viaduct','quay','arcade','terminal'].map(name=>'sample/art/'+name+'.svg')},
  {edition:'manual',source:'docs/submission.md',proposed:'docs/proposed.md',json:'handoff/review.json',
    images:['docs/shared-labels.png','docs/control.png','docs/orders.png','docs/review.png']}
];
const verdict={
  draft:/still fits|仍适用/,fixed:/is the proposed|与建议稿一致/,
  other:/Two downloads|两个下载链接/,text:/text changed|文档已/,swap:/undo a fix|把已放对/,changed:/image files changed|图片文件发生/
};
const widths=[320,390,540,768,900,1050,1280,1440];
mkdirSync(screenshots,{recursive:true});

(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true,
    args:['--disable-background-networking','--disable-sync','--no-first-run']});
  try{
    const ctx=await b.newContext({offline:true,locale:'en-US',acceptDownloads:true});
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>errors.push(e.message));
    ctx.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    const loc=selector=>page.locator(selector);
    const click=selector=>loc(selector).click();
    const go=path=>page.goto(pathToFileURL(path).href);
    const snap=id=>page.screenshot({path:join(screenshots,'desk-'+id+'.png'),fullPage:true});
    const expect=async key=>{
      await loc('#result').filter({hasText:verdict[key]}).waitFor();
      assert.equal(await loc('#download').isEnabled(),key==='draft');
      assert.equal(await loc('#checks .check').count(),3);
      if(key==='swap')assert.match(await loc('#detail').innerText(),/L15, L21/);
    };
    const geometry=async label=>{
      const state=await page.evaluate(async()=>{
        await Promise.all([...document.images].map(img=>img.decode()));
        const over=[...document.querySelectorAll('main,.panel,#pair,aside,.topline,dialog[open],pre,input')].filter(
          el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2 && el.tagName!=='INPUT');
        return {width:document.documentElement.scrollWidth,viewport:innerWidth,
          overflow:over.map(n=>n.id||n.tagName),missing:[...document.images].filter(i=>!i.naturalWidth).length,
          early:document.querySelector('#verdict').getBoundingClientRect().top<
            document.querySelector('#pair').getBoundingClientRect().top};
      });
      assert.equal(state.width,state.viewport,label+' viewport');
      assert.equal(state.missing,0,label+' image');
      assert.equal(state.early,state.width<=880,label+' verdict position');
      assert.deepEqual(state.overflow,[],label+' overlap');
    };
    const download=async(selector,file)=>{
      const [d]=await Promise.all([page.waitForEvent('download'),click(selector)]);
      assert.equal(Buffer.compare(readFileSync(await d.path()),read(file)),0,file+' bytes');
      await d.delete();
    };
    for(const width of widths){
      await page.setViewportSize({width,height:940});
      await go(fromRoot('handoff.html'));
      await expect('draft');
      for(const lang of ['en','zh']){
        if(lang==='zh')await click('#language');
        for(const item of items){
          await click('[data-edition='+item.edition+']');
          for(const key of ['draft','fixed','text','swap']){
            await click('[data-mode='+key+']');
            await expect(key);
            const label=[item.edition,key,lang,width].join('-');
            await geometry(label);
            if((width===1440&&lang==='en')||(width===390&&lang==='zh'))await snap(label);
          }
          await click('[data-mode=draft]');await expect('draft');
          await loc('#counter button').nth(1).click();
          assert.match(await loc('#actionName').innerText(),/L21/);
          await loc('#pair button').last().click();await geometry('enlarge');
          assert.equal(await loc('#body img').count(),1);await page.keyboard.press('Escape');
          await click('#compare');await geometry('definitions');
          assert.equal(await loc('#body td.issue').count(),2);
          assert.equal(await loc('#body tbody tr').count(),item.images.length);
          if((lang==='en'&&width===1440)||(lang==='zh'&&width===390)){
            await page.screenshot({path:join(screenshots,'downloads-'+item.edition+'-'+lang+'.png')});
          }
          await click('#close');
          await click('#evidence');await geometry('trace');
          const evidence=await loc('#body').innerText();
          const ids=await loc('#ids').textContent();
          for(const id of ids.match(/qr_\w+/g))assert.ok(evidence.includes(id));
          assert.match(evidence,/objectId/);assert.match(evidence,/--digest/);
          if([390,1440].includes(width)){
            await download('#body button.primary',item.json);
            await click('#close');await download('#download',item.proposed);
          }else await click('#close');
        }
      }
      console.log('Offline checks',width);
    }

    // Real file pickers. Same names with different bytes must be held,
    // even when the files themselves still appear in the approved collection.
    await go(fromRoot('handoff.html'));await expect('draft');
    for(const item of items){
      await click('[data-edition='+item.edition+']');
      await click('#choose');await click('#body button.primary');
      assert.match(await loc('.warning').innerText(),/\.md/);
      await loc('#markdown').setInputFiles(fromRoot(item.source));
      const paths=item.images.map(fromRoot);
      for(const bad of [paths.slice(1),[paths[0],...paths.slice(0,-1)]]){
        await loc('#images').setInputFiles(bad);await click('#body button.primary');
        assert.match(await loc('.warning').innerText(),/exactly/);
      }
      await loc('#images').setInputFiles([...paths].reverse());await click('#body button.primary');
      await expect('draft');await download('#download',item.proposed);
      const test=async(md,images,key)=>{
        await click('#choose');await loc('#markdown').setInputFiles(md);
        await loc('#images').setInputFiles(images);await click('#body button.primary');
        await expect(key);assert.equal(await loc('#choose').getAttribute('aria-pressed'),'true');
      };
      const file=(name,buffer)=>({name:basename(name),mimeType:name.endsWith('.md')?'text/markdown':
        name.endsWith('.svg')?'image/svg+xml':'image/png',buffer});
      const pics=item.images.map((name,i)=>file(name,read(item.images[i===0?1:i===1?0:i])));
      await test(fromRoot(item.source),pics,'swap');
      const changed=item.images.map((name,i)=>file(name,i===0?Buffer.from('changed'):read(name)));
      await test(fromRoot(item.source),changed,'changed');
      await test(file(item.source,Buffer.concat([read(item.source),Buffer.from('\nEdited.\n')])),paths,'text');
      await test(fromRoot(item.proposed.replace(/[^/]+$/,'definitions-edited.md')),paths,'other');
      await test(fromRoot(item.proposed),paths,'fixed');
      await page.evaluate(()=>{
        document.querySelector('#choose').click();
        document.querySelector('#close').click();
        document.querySelector('#inspect').click();
      });
      await loc('#body pre').first().waitFor();await click('#close');
      await page.evaluate(()=>{
        for(const mode of ['text','fixed','draft','swap']){
          document.querySelector('[data-mode='+mode+']').click();
        }
      });
      await expect('swap');
    }
    if(process.argv[2]){
      await go(resolve(process.argv[2]));await expect('draft');
      assert.equal(await loc('#editions').isVisible(),false);
      assert.equal(await loc('#compare').isVisible(),false);
      await click('[data-mode=swap]');await expect('swap');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 128 states, image previews, real file names and contents, exact downloads, no remote requests.');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
