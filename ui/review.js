'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const set=(id,value)=>{$(id).textContent=value};
  const el=(tag,value,cls)=>{
    const n=document.createElement(tag);
    if(value!=null)n.textContent=value;
    if(cls)n.className=cls;
    return n;
  };
  const btn=(title,run,cls)=>{
    const b=el('button',title,cls);b.onclick=run;return b;
  };
  const saved=JSON.parse($('entries').textContent);
  let data=saved[0],lang='en',focus=0,mode='draft',report=null,turn=0;
  const t=(en,cn)=>lang==='en'?en:cn;
  const cut=(s,n=10)=>s.slice(0,n);
  const unpack=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
  const encode=s=>new TextEncoder().encode(s);
  const digest=async bytes=>Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const fromData=s=>unpack(s.slice(s.indexOf(',')+1));
  const image=sha=>data.assets.find(x=>x.sha256===sha);
  const scenario=key=>({
    draft:t('Submitted','收到的原稿'),fixed:t('Proposed','建议稿'),
    text:t('Add one line','多加一行字'),swap:t('Swap two files','只换图的内容'),mine:t('My files','我的文件')
  })[key];
  const edition=key=>({
    tram:t('Tram guide','电车图例'),manual:t('User manual','使用手册'),local:t('My review','我的复核')
  })[key];
  const localNames={
    'Change lines':'在此换乘','Cross without changing':'立交不停',
    'Check the approval source':'检查审核基准','Protect the download links':'保护下载链接'
  };
  function actionLabel(e){
    return e.kind==='label'?['['+e.from+']','['+e.to+']']:[e.from,e.to];
  }
  function lineText(e){
    const line=data.source.replace(/\r\n?/g,'\n').split('\n')[e.line-1];
    const corrected=data.copy.replace(/\r\n?/g,'\n').split('\n')[e.line-1];
    return 'L'+e.line+'\n− '+line+'\n+ '+corrected;
  }
  function showDialog(title,items,large=false){
    set('modalTitle',title);
    $('body').replaceChildren(...items);
    $('modal').classList.toggle('large',large);
    $('modal').showModal();$('modal').scrollTop=0;
  }
  function save(name,content,mime){
    const url=URL.createObjectURL(new Blob([content],{type:mime}));
    const a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  function labels(){
    document.documentElement.lang=lang==='en'?'en':'zh-CN';
    set('language',t('中文','English'));
    $('language').lang=lang==='en'?'zh-CN':'en';
    set('label',t('Release review','发布前复核'));
    set('inspect',t('Open evidence','查看依据'));
    set('title',t('Can I still use this correction?','这份修改建议现在还能用吗？'));
    set('lede',t('Try a later text edit or swap the files behind two names. Watch which check changes.',
      '试着给文档补一句话，或只对调两张图的内容。看看哪一项检查发生变化。'));
    set('stamp',t('Knolo V5 · ','Knolo V5 · ')+cut(data.pin.sha256,12));
    set('choose',t('Check my files…','核对本地文件…'));
    $('compare').hidden=!data.alternatives;
    set('compare',t('What if I edit the definitions? →','直接改定义会怎样？→'));
    $('choose').setAttribute('aria-pressed',String(mode==='mine'));
    const editions=$('editions');
    editions.hidden=saved.length===1;
    editions.replaceChildren(...saved.map(entry=>{
      const b=btn(edition(entry.name),()=>{if(data!==entry){data=entry;focus=0;run('draft')}});
      b.dataset.edition=entry.name;
      b.setAttribute('aria-pressed',String(entry===data));return b;
    }));
    $('modes').replaceChildren(...['draft','fixed','text','swap'].map(key=>{
      const b=btn(scenario(key),()=>run(key));b.dataset.mode=key;
      b.setAttribute('aria-pressed',String(mode===key));return b;
    }));
    $('close').setAttribute('aria-label',t('Close','关闭'));
    set('checksHead',mode==='mine'?t('Selected files','所选文件'):data.name==='local'?t('Snapshot checks','导出文件检查'):t('Sample checks','示例检查'));
    set('proofTitle',t('Recorded Knolo receipts','导出时的 Knolo 回执'));
    set('ids',data.proof.sheet.receiptId+'  ·  '+data.proof.desk.receiptId);
    set('evidence',t('Trace the selected figure →','追溯这张图的依据 →'));
    set('privacy',t('Local byte checks only. This page never uploads files, resolves paths or runs the Knolo CLI. Verify placement with the command in Evidence.',
      '本页只在本机核对文件内容，不上传文件、不解析目录，也不运行 Knolo。实际位置请用「查看依据」中的命令复核。'));
  }

  function evidence(){
    const d=data.decisions[focus],p=data.proof;
    const file=data.name==='tram'?'handoff/tram.json':data.name==='manual'?'handoff/review.json':'REVIEW.json';
    const src=data.name==='tram'?'sample/references-swapped.md':data.name==='manual'?'docs/submission.md':'SUBMITTED.md';
    const cmd='node handoff.mjs verify '+src+' --review '+file+' --pin '+data.pin.sha256+' --digest '+data.digest;
    const stack=[
      el('p',t('The Knolo CLI verified two lookups when the report was exported. This page compares bytes with that recorded review. A maintainer still chooses which edition to trust.',
        '导出时已通过 Knolo CLI 核验两次查询。本页把文件与那次复核记录作比较。应信任哪个版本仍由审核人决定。')),
      el('h3',t('1. Approved edition','1. 审核基准')),
      el('pre','V5 SHA-256  '+data.pin.sha256+'\nstateRoot  '+data.pin.stateRoot),
      el('h3',t('2. The card behind this figure','2. 这张图对应的记录')),
      el('pre',d.slot+'\n'+d.description+'\nobjectId   '+d.objectId+'\nasset      '+d.expected+'\n'+
        p.sheet.query+'   ·   '+p.sheet.receiptId+'\n'+p.sheet.bundleSha256),
      el('h3',t('3. Editorial guidance and exact edits','3. 操作说明和具体修改')),
      el('pre',p.desk.query+'   ·   '+p.desk.receiptId+'\nobjectId   '+data.advice+'\n'+p.desk.bundleSha256),
      el('pre',data.decisions.map(lineText).join('\n\n')),
      el('h3',t('4. Reproduce with independent pins','4. 使用独立核实的摘要复查')),
      el('p',t('For your own review, obtain the V5 pin from the editor and the file digest from its sender. Run from the repository root after installing the locked dependencies.',
        '使用自己的文件时，请从编辑处获取审核版本摘要，向交接人核实复核文件摘要。安装锁定的依赖后，在项目根目录运行。')),
      el('pre',cmd),
      el('pre','Markdown     '+data.submitted+'\nProposal     '+data.proposed+'\nReview       '+data.digest),
      btn(t('Save portable review JSON','保存交接文件 JSON'),()=>save(
        data.name==='tram'?'tram.json':'review.json',unpack(data.bundle),'application/json'),'primary')
    ];
    showDialog(t('What did Knolo verify?','Knolo 验证了什么？'),stack);
  }
  function compareFixes(){
    const info=data.alternatives;
    if(!info)return;
    const count=info.links.filter(x=>x.moved).length;
    const lineNumbers=info.lines.map(i=>'L'+i).join(', ');
    const both=el('div',null,'both');
    const card=(tone,title,outcome)=>{
      const c=el('article',null,tone);
      c.append(el('h3',title),el('strong',info.figures+' / '+info.figures+t(' figures match',' 张图均匹配')),el('span',outcome));
      both.append(c);
    };
    card('pass',t('Change the image labels','改图片标签'),t('All '+info.links.length+' links preserved',info.links.length+' 个链接全部保留'));
    card('issue',t('Change the definitions','改共享定义'),t(count+' links now lead elsewhere',count+' 个链接改指别处'));
    const table=el('table',null,'link-table'),head=el('thead'),body=el('tbody');
    const tr=el('tr');
    for(const s of [t('Download link','下载链接'),t('Original & proposed','原稿与建议稿'),t('Edited definitions','改定义的版本')]){
      const th=el('th',s);th.scope='col';tr.append(th);
    }
    head.append(tr);table.append(head,body);
    for(const row of info.links){
      const r=el('tr'),name=el('th',row.name);
      name.scope='row';name.append(el('small','L'+row.line));
      const after=el('td',row.after,row.moved?'issue':'');
      if(row.moved)after.append(el('small',t('Changed at L','改动位置 L')+row.definition));
      r.append(name,el('td',row.before,row.moved?'pass':''),after);body.append(r);
    }
    const lead=el('p',t('Both edits make every illustration look right. Follow the text links at the end of the submitted document.',
      '两种改法都能把插图放对。再看看文末供读者下载的文字链接。'));
    const note=el('p',t('Editing '+lineNumbers+' also redirects the two highlighted downloads. Figureproof changes only the labels at the image sites and rechecks the other links.',
      '改动 '+lineNumbers+' 的定义会同时改变两处高亮下载链接。建议稿只改图片引用的标签，改完再逐一核对其余链接。'),'verdictNote');
    showDialog(t('Same figures. Different downloads.','图片放对了，下载链接呢？'),[lead,both,table,note]);
  }
  function plate(title,asset,color,desc) {
    const f=el('figure'),tag=el('figcaption',null,color);
    tag.append(el('span',title),el('code',cut(asset.sha256)));
    const frame=el('div',null,'picture');
    const view=btn('',()=>{
      const image=el('img');image.src=asset.uri;image.alt=desc;
      showDialog(title+' · '+asset.name,[image],true);
    });
    const im=el('img');im.src=asset.uri;im.alt=desc;
    view.setAttribute('aria-label',title+' · '+t('Enlarge','放大'));
    view.append(im);frame.append(view);
    f.append(tag,frame,el('div',asset.name,'path'));
    return f;
  }
  function showFigure() {
    const d=data.decisions[focus],a=image(d.observed),z=image(d.expected);
    const display=lang==='zh'&&data.name!=='local'&&Object.hasOwn(localNames,d.slot)?localNames[d.slot]:d.slot;
    set('slot',display);
    set('figureLabel',t('Recorded change ','存档修改 ')+(focus+1)+' / '+data.decisions.length);
    $('counter').replaceChildren(...data.decisions.map((e,i)=>{
      const b=btn(t('Line ','第 ')+e.line+t('',' 行'),()=>{
        focus=i;showFigure();$('counter').children[i].focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(i===focus));return b;
    }));
    $('pair').replaceChildren(
      plate(t('At submission','提交时的图片'),a,'issue',t('Original file ','原文件 ')+a.name),
      plate(t('Approved for this section','本节审核图'),z,'pass',d.description));
    let meaning=d.description;
    if (data.name==='tram')meaning=d.slot==='Change lines'
      ?t('A crossing is not a transfer. Look for the white ring where both services stop.',
        '线路相交不一定能换乘。两条线都停靠的位置要有白色圆环。')
      :t('There is no transfer here. The gap shows that one service crosses above the other.',
        '这里没有换乘站。断开的留白表示上下两条线路分层交叉。');
    if(data.name==='manual')meaning=d.slot==='Check the approval source'
      ?t('The baseline section needs the screenshot of a mistaken approval. Select either screenshot to enlarge it.',
        '审核基准这一节应展示错用审核稿的后果。点击任一截图可放大查看。')
      :t('The instructions describe two label edits. A screenshot of the wrong baseline cannot show those steps.',
        '本节讲的是两处标签修改，需要配上对应的修改预览图。');
    set('meaning',meaning);
    const [from,to]=actionLabel(d);
    $('diff').replaceChildren(el('del',from),document.createTextNode(' → '),el('ins',to));
    set('actionName',(d.kind==='label'?t('Image label','图片标签'):t('Image path','图片路径'))+' · L'+d.line);
    const kept=data.preserved;
    set('links',kept?t(kept.links+' link destinations and '+kept.definitions+' definitions unchanged',
      kept.links+' 个链接目标和 '+kept.definitions+' 处定义均保留'):t('Only image URLs change.','只修改图片路径。'));
  }
  function check(tone,title,content) {
    const card=el('div',null,'check '+tone),body=el('div');
    body.append(el('h3',title),el('p',content));
    card.append(el('span',tone==='pass'?'✓':tone==='issue'?'!':'i','checkIcon'),body);
    return card;
  }
  function result(tone,heading,desc,permit=false){
    $('verdict').className='panel result '+tone;
    set('resultLabel',mode==='mine'?t('Local selection','本地选择'):(data.name==='local'?t('Snapshot · ','导出时 · '):t('Sample · ','演示 · '))+scenario(mode));
    set('result',heading);set('detail',desc);
    $('download').disabled=!permit;
    set('download',permit?t('Save proposed Markdown','下载建议稿'):tone==='pass'?t('Already revised','已是建议稿'):t('Proposal on hold','暂缓下载建议稿'));
  }
  function paint(){
    labels();showFigure();$('checks').replaceChildren();
    if(!report){
      set('checkStatus',t('Checking…','核对中…'));
      $('checkStatus').className='tag record';
      result('record',t('Checking local bytes…','核对本地文件中…'),'');
      return;
    }
    if(report.error){
      set('checkStatus',t('Unavailable','不可用'));
      $('checkStatus').className='tag issue';
      result('issue',t('Use the command-line verifier','请使用命令行核验'),
        t('Local checks need Web Crypto and an intact export. The recorded evidence remains available.','需要支持 Web Crypto 的浏览器和完整的报告才能进行本地检查。仍然可以查看导出时的依据。'));
      return;
    }
    const {doc,valid,changed,kind}=report;
    const exact=!changed.length&&(kind==='draft'||kind==='fixed');
    set('checkStatus',exact?t('Same files','同一版文件'):t('Hold','暂缓'));
    $('checkStatus').className='tag '+(exact?'pass':'issue');
    $('checks').replaceChildren(
      check('record',t('2 Knolo receipts','2 份 Knolo 查询回执'),
        t('Verified at export. '+data.proof.sheet.count+' binding records and '+data.proof.desk.count+' guidance records.',
          '导出时已核验。共 '+data.proof.sheet.count+' 条插图记录及 '+data.proof.desk.count+' 条操作说明。')),
      check(kind==='unknown'||kind==='other'?'issue':'pass',t('Markdown','文档内容'),
        (kind==='draft'?t('Submitted copy','匹配原稿'):kind==='fixed'?t('Proposed copy','匹配建议稿'):kind==='other'?t('Edited definitions','修改过共享定义'):t('Unknown version','未知版本'))+' · '+cut(doc,12)),
      check(changed.length?'issue':'pass',valid+' / '+data.assets.length+t(' files unchanged',' 个图片文件未变'),
        changed.length?t('Check ','请检查 ')+changed.slice(0,4).join(', ')+(changed.length>4?'…':''):
          t('Each recorded filename has the expected bytes.','逐一按文件名核对，图片内容一致。'))
    );
    if(kind==='other')result('issue',t('Two downloads lead elsewhere.','两个下载链接指向了别处。'),
      t('This is the example that edits shared definitions. Compare the two fixes under the recorded images.',
        '这份文档改了共享定义。点击存档图片下的「直接改定义会怎样」查看两种结果。'));
    else if(kind==='unknown')result('issue',t('This text changed after review.','文档已在复核后变化。'),
      t('The recorded edits use precise positions. Request another review before applying them.','修改依据的是原稿中的具体位置。请重新审图，再应用新的修改建议。'));
    else if(report.regressions.length){
      const lines=report.regressions.map(n=>'L'+n).join(', ');
      result('issue',t('The old edit would undo a fix.','旧建议会把已放对的图改错。'),
        t('At '+lines+' the original references now point to the approved images. The proposed replacements would break those matches. Run a fresh check.',
          lines+' 的原引用现在指向了正确图片。应用上次建议，反而会使这几处与审核图不符。请重新审图。'));
    }
    else if(changed.length)result('issue',t('The image files changed.','图片文件发生了变化。'),
      t('The receipts still describe the approved edition. Run another check against the current images.','查询回执仍对应原审核版。请用现在的图片重新审图。'));
    else if(kind==='fixed')result('pass',t('This is the proposed copy.','这份文件与建议稿一致。'),
      t('The text and image contents match the reviewed change. Confirm relative paths and meaning before publishing.',
        '文档和图片内容匹配建议稿。发布前仍需核实相对路径和图意。'));
    else result('record',t('The saved correction still fits these files.','这份修改建议仍适用于当前文件。'),
      t('Review '+data.decisions.length+' edits. Save the proposal beside the original and check the relative paths.',
        '请核对 '+data.decisions.length+' 处修改，将建议稿保存到原稿旁边，确认相对路径。'),true);
  }
  async function run(key,files) {
    const seq=++turn,snapshot=data;
    mode=key;report=null;paint();
    try {
      const hashes=await Promise.all([digest(unpack(snapshot.bundle)),digest(encode(snapshot.source)),digest(encode(snapshot.copy))]);
      if(hashes[0]!==snapshot.digest||hashes[1]!==snapshot.submitted||hashes[2]!==snapshot.proposed)
        throw Error('Damaged snapshot');
      let doc;
      const images=new Map();
      if(files) {
        doc=await digest(await files.md.arrayBuffer());
        for(const [name,f] of files.pictures)images.set(name,await digest(await f.arrayBuffer()));
      } else {
        const content=key==='text'?snapshot.source+'\nOne more line.\n':key==='fixed'?snapshot.copy:snapshot.source;
        doc=await digest(encode(content));
        for(const item of snapshot.assets) {
          const got=await digest(fromData(item.uri));
          if(got!==item.sha256)throw Error('Image changed');
          images.set(item.name,got);
        }
        if(key==='swap'){
          const edit=snapshot.decisions[0];
          const first=snapshot.assets.find(a=>a.sha256===edit.observed);
          const second=snapshot.assets.find(a=>a.sha256===edit.expected);
          images.set(first.name,second.sha256);images.set(second.name,first.sha256);
        }
      }
      const changed=snapshot.assets.filter(x=>images.get(x.name)!==x.sha256).map(x=>x.name);
      if(seq!==turn)return;
      const kind=doc===snapshot.submitted?'draft':doc===snapshot.proposed?'fixed':
        doc===snapshot.alternatives?.alternative?'other':'unknown';
      // Only infer the effect of a patch on the exact reviewed source.
      // The picker checks basenames and bytes, never folder placement.
      const regressions=[];
      if(kind==='draft'&&changed.length){
        const names=new Map(snapshot.assets.map(x=>[x.sha256,x.name]));
        for(const edit of snapshot.decisions){
          if(images.get(names.get(edit.observed))===edit.expected &&
             images.get(names.get(edit.expected))!==edit.expected) regressions.push(edit.line);
        }
      }
      report={doc,valid:snapshot.assets.length-changed.length,changed,kind,regressions};
    } catch(e){
      if(seq!==turn)return;
      report={error:true};
    }
    paint();
  }
  function choose(){
    const input=(id,accept,many)=>{
      const n=el('input');n.id=id;n.type='file';n.accept=accept;n.multiple=many;return n;
    };
    const md=input('markdown','.md,text/markdown',false);
    const pics=input('images','.svg,.png,.jpg,.jpeg,.avif,.webp,.gif',true);
    const error=el('p','','warning');error.setAttribute('role','alert');
    const mdLabel=el('label',t('1. One submitted or proposed Markdown file','1. 原稿或建议稿 Markdown 文件'));
    mdLabel.htmlFor=md.id;
    const imgLabel=el('label',t('2. Select the corresponding images together','2. 同时选择下列图片'));
    imgLabel.htmlFor=pics.id;
    const required=new Set(data.assets.map(i=>i.name));
    const go=btn(t('Compare selected files','核对所选文件'),()=>{
      const doc=md.files[0],picked=[...pics.files];
      const fail=s=>{error.textContent=s};
      if(!doc||!doc.name.toLowerCase().endsWith('.md')||doc.size>2*1024*1024)
        return fail(t('Choose one .md file up to 2 MiB.','请选择一个不超过 2 MiB 的 .md 文件。'));
      if(picked.length!==required.size||new Set(picked.map(f=>f.name)).size!==required.size ||
        picked.some(f=>!required.has(f.name)))
        return fail(t('Select exactly the named files. Names must match, including case.','请一次选齐列出的图片，文件名须完全一致，注意大小写。'));
      if(picked.some(f=>f.size>16*1024*1024))
        return fail(t('Each image must be 16 MiB or smaller.','每张图片不能超过 16 MiB。'));
      const list=new Map(picked.map(f=>[f.name,f]));
      $('modal').close();run('mine',{md:doc,pictures:list});
    },'primary');
    showDialog(t('Check a copy of this edition','核对这个版本的本地副本'),[
      el('p',t('Only selected files are read. Nothing leaves this browser. Check the exact file contents here. Directory structure and Markdown semantics require the local CLI.',
        '仅在浏览器中读取所选文件，不会上传。这里比较文件内容，目录结构和实际引用关系请用本地命令复查。')),
      el('pre',data.sourceName+'\n'+[...required].join('\n')),mdLabel,md,imgLabel,pics,go,error
    ]);
  }
  $('language').onclick=()=>{lang=lang==='en'?'zh':'en';paint()};
  $('inspect').onclick=$('evidence').onclick=evidence;
  $('choose').onclick=choose;
  $('compare').onclick=compareFixes;
  $('download').onclick=()=>{
    if(report?.kind==='draft'&&!report.changed.length)
      save('figureproof-proposed.md',encode(data.copy),'text/markdown;charset=utf-8');
  };
  $('close').onclick=()=>$('modal').close();
  $('modal').addEventListener('close',()=>{if(!$('modal').open)$('body').replaceChildren()});
  run('draft');
})();
