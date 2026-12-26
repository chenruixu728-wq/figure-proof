'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const delivery = JSON.parse(byId('payload').textContent);
  let data = delivery;
  const demo = data.trials.length > 0;
  let zh = document.documentElement.lang === 'zh';
  const t = (en, cn) => zh ? cn : en;
  const set = (id, value) => { byId(id).textContent = value; };
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  function button(label, fn, cls) {
    const el = node('button', label, cls);
    el.onclick = fn;
    return el;
  }
  const names = {
    'references-swapped':['Shared labels','共享引用'],
    swapped:['Two swapped','两图对调'], missing:['Missing file','文件缺失'], combined:['Mixed faults','多处错误'],
    renamed:['Renamed','文件改名'], approved:['Approved copy','审核原稿'],
  };
  const captions = [
    '同一条青绿色线路在码头转弯', '白色圆环连通两条线路', '交叉处留白，表示不能换乘',
    '虚线连接两个不同的车站', '橙色线路在北门终止',
  ];
  const stations = ['沿线乘坐','在此换乘','立交不停','站外步行','终点折返'];
  const issues = {
    misplaced: ['Wrong slot','错位'], missing:['Missing','缺失'], changed:['Changed','已变更'],
    link:['Link','链接'], alt:['Caption','说明变更'], spelling:['Spelling','拼写'],
    unexpected:['Extra','多余'], omitted:['Omitted','漏图'], external:['Remote','外链'],
    empty:['Empty','空文件'], size:['Large','过大'], unreadable:['Unreadable','不可读'],
    variant:['Variant','变体'], format:['Format','格式'], path:['Path','路径'],
    'no-figures':['No figures found','没有可检查的插图'],'duplicate-heading':['Repeated heading','标题重复'],
    'html-image':['HTML image outside scope','含未支持的 HTML 图片'],'multiple-figures':['Multiple figures under one heading','同一标题下多张图'],
    'missing-heading':['Missing section heading','缺少二级标题'],'unresolved-markup':['Unresolved image syntax','图片语法未解析'],
  };
  const issue = code => issues[code] ? t(...issues[code]) : code;
  const tagFor = row => row.flags.length ? row.flags.map(issue).join(' · ') : t('Match','一致');
  const plateFor = slot => data.cards.find(p => p.slot === slot);
  const station = key => demo && zh && plateFor(key) ? stations[plateFor(key).index-1] : key || t('Unassigned','未指定');
  const short = digest => digest ? digest.slice(0,10) : '—';
  const pad = n => String(n).padStart(2,'0');
  const title = id => names[id] ? t(...names[id]) : id;
  const bad = row => row.flags.length > 0;
  function picture(digest, alt, small=false) {
    const wrap = node('div', undefined, small ? 'thumb' : 'art');
    const src = data.assets[digest];
    if (src) {
      const image = node('img');
      image.alt = small ? '' : alt;
      image.onerror = () => wrap.replaceChildren(node('span', small ? '—' : t('No preview','无法预览')));
      image.src = src;
      wrap.append(image);
    } else wrap.append(node('span', small ? '—' : t('No local preview','无本地预览')));
    return wrap;
  }
  function plate(label, url, digest, alt) {
    const figure = node('figure'), cap = node('figcaption', label, 'caption');
    cap.append(node('span',short(digest),'mono'));
    figure.append(cap,picture(digest,alt),node('div',url || '—','url'));
    return figure;
  }
  let active, rows, index;
  function select(report) {
    data = delivery;
    active = report;
    rows = [...report.findings];
    for (const problem of report.issues.filter(i => i.issue === 'omitted')) {
      const card = plateFor(problem.slot);
      rows.push({slot:card.slot, flags:['omitted'], expected:card.sha256, belongsTo:[]});
    }
    index = Math.max(0,rows.findIndex(bad));
    render();
  }
  function buttons() {
    const nav = byId('cases');
    nav.replaceChildren();
    nav.hidden = !demo;
    for (const c of data.cases) {
      const btn = button(title(c.id), () => select(c));
      btn.setAttribute('aria-pressed',String(c === active));
      nav.append(btn);
    }
    if (active.order) {
      const btn = button(t('Order ','顺序 ') + active.order, () => matrix());
      btn.setAttribute('aria-pressed','true');
      nav.append(btn);
    }
  }
  function showRow() {
    const f = rows[index], slot = plateFor(f.slot), wrong = bad(f);
    for (const [n,btn] of [...byId('list').children].entries()) {
      btn.setAttribute('aria-pressed', String(index === n));
    }
    set('position',t('Figure ','插图 ') + pad(index+1) + (f.line ? t('   /   Line ','   /   第 ') + f.line + t('',' 行') : ''));
    set('slot',station(f.slot));
    set('flag',tagFor(f)); byId('flag').className='tag'+(wrong?'':' valid');
    const actual = data.cards.find(c => c.sha256 === f.observed);
    byId('pair').replaceChildren(
      plate(t('Approved','审核稿'),slot?.url,f.expected,slot?.alt || ''),
      plate(t('Submitted','待审稿'),f.url,f.observed,actual?.alt || f.alt || ''));
    const desc = demo && zh && slot ? captions[slot.index-1] : slot?.alt || '—';
    let note = t('The bytes and description match this section.','图片内容和说明与该章节的审核记录一致。');
    if (!wrong && f.url !== slot?.url) note = t('The path changed. This is still the exact approved file.','路径已改变，但文件内容仍与审核稿一致。');
    if (wrong) {
      if (f.flags.includes('misplaced')) {
        note = t('The submitted image belongs under “','待审图片原本属于“') +
          f.belongsTo.map(station).join(' / ') + t('”.','”。');
        if (demo && f.slot === 'Change lines' && actual?.slot === 'Cross without changing') {
          note += t(' The bridge has no transfer ring. A rider following this panel would miss the connection.',
            '右图是无法换乘的立交。图虽能打开，读者却会看不到应有的换乘标记。');
        }
      } else if (f.flags.includes('alt')) note = t('The caption changed. Compare the wording with the editor.','图片说明有变化，需人工核对。');
      else if (f.flags.includes('spelling')) note = t('Check letter case and Unicode spelling on disk.','核对磁盘上的文件名大小写与 Unicode 拼写。');
      else if (f.flags.includes('external')) note = t('Remote images stay offline. Include a local copy for review.','没有请求外链。请提供本地副本以供核对。');
      else note = t('This figure needs a manual check. The original stays untouched.','这张图需要人工确认，原稿保持不变。');
    }
    if (data !== delivery && (index === 1 || index === 2)) {
      note = t('Both panels repeat the same mistake. The submitted picture became its own reference.',
        '两边都有同一个错误。这份待审稿被用来生成了它自己的审核记录。');
    }
    set('note',note); byId('note').className = wrong || data !== delivery ? 'bad':'';
    set('detail', t('Expected description · ','审核说明 · ') + desc +
      (f.flags.includes('alt') ? t('  /  Received · ','  /  当前说明 · ') + f.alt : ''));
  }
  function render() {
    const mode = active.decision, pass = mode === 'match', fix = mode === 'relink';
    document.documentElement.lang = zh ? 'zh':'en';
    set('language',t('中文','English')); set('proof',t('Check evidence','核对依据'));
    set('series',demo ? t('Harbour Lines  /  Edition 01','海港电车图例  /  第 01 版') : t('Local review  /  Figureproof','本地审图  /  Figureproof'));
    set('heading',fix ? t('Every image opens. Does it belong?','图片都能打开，位置都对吗？') :
      pass ? t('Every figure is in place.','每一张图都在正确的位置。') : t('This guide needs a closer look.','这份文档需要人工复核。'));
    const count = rows.filter(bad).length;
    const lead = active.readable + '/' + active.seen + t(' readable references',' 个引用可读取');
    set('sub',lead + '   ·   ' + count + t(count === 1 ? ' flagged figure':' flagged figures',' 张图待核对') +
      '   ·   ' + (active.bagMatches ? t('Same file contents across the set','整组图片内容未变') : t('File set differs','图片集合不同')));
    byId('matrix').hidden = !demo; set('matrix',t('Explore 120 orders ↗','查看 120 种排列 ↗'));
    byId('experiments').hidden = !demo;
    byId('baseline').setAttribute('aria-pressed',String(data !== delivery));
    set('baseline',data===delivery?t('Try a bad baseline','试用错误基准'):t('Use reviewed baseline','恢复审核基准'));
    buttons();
    set('sections',t('Figure index','插图清单'));set('count',pad(rows.length));
    byId('list').replaceChildren(...rows.map((row,n) => {
      const btn = button(undefined, () => { index=n;showRow(); }, 'pick');
      const label = node('span');
      const name = station(row.slot);
      btn.setAttribute('aria-label',pad(n+1)+' '+name+' '+tagFor(row));
      label.append(node('strong',name),node('small',tagFor(row),bad(row)?'wrong':''));
      btn.append(picture(row.observed,'',true),label);
      return btn;
    }));
    if (rows.length) showRow();
    const guide = data.guide[mode];
    set('mark',pass?'✓':fix?'⇄':'!'); byId('mark').className='mark '+mode;
    const verdict = fix ? t('Propose '+active.edits.length+' link changes','建议调整 '+active.edits.length+' 处引用') :
      t(guide.title, pass?'可进入人工视觉审核':'需要编辑确认');
    set('verdict',verdict);
    set('reason', fix ? t('Only the destinations change. The revised copy was checked against all approved figures.',
      '仅替换图片路径。修改后的副本已逐张核对，原稿未变。') :
      pass ? t('The selected edition matches. Visual quality and factual accuracy still need a person.',
        '已匹配指定版本，版面质量和事实准确性仍需人工确认。') :
        t('Automatic changes are on hold. Review the marked items before exporting again.',
          '已停止自动修改，请逐一核对标记项后再导出。'));
    if (fix && active.edits.some(e=>e.kind==='label')) {
      set('heading',t('Fix the image, keep the download.','修正配图，保留下载链接'));
      set('reason', t('Change only the image uses. The second read checked every figure, link destination and definition.',
        '只改错位图片的引用。副本已逐张核对，普通链接目标和定义均未改变。'));
    }
    set('action',fix?t('Preview changes →','预览修改 →'):pass?t('View evidence →','查看依据 →'):t('Review issues →','查看问题 →'));
    byId('action').onclick = fix ? changes : pass ? evidence : problems;
    if (data !== delivery) {
      set('series',t('Negative control  /  Same file','对照实验  /  同一份文件'));
      set('heading',t('What if the reference is wrong?','如果审核稿本身就是错的？'));
      set('sub',t('Unchanged input. Both receipts verify. The wrong baseline hides both errors.',
        '待审稿没有变化。两份收据都通过验证，错误的基准却掩盖了两处错图。'));
      set('mark','!');byId('mark').className='mark review';
      set('verdict',t('False confidence','这是一次误判'));
      set('reason',t('Choose an independently reviewed edition before inspecting a release.',
        '请在检查交付件之前，先选定经过独立审核的版本。'));
    }
    set('foot',t('Offline report  ·  Two Knolo lookups verified at export. The page makes no network requests.',
      '离线报告  ·  导出时已验证两次 Knolo 查询，页面不发出网络请求。'));
    set('edition','V5  /  '+short(data.pin.sha256));
    byId('close').setAttribute('aria-label',t('Close','关闭'));
  }
  const dialog=byId('dialog');
  function open(title, ...nodes) {
    set('modal-title',title);
    byId('modal-body').replaceChildren(...nodes);
    dialog.showModal(); dialog.scrollTop=0;
  }
  function evidence() {
    const lines = [node('p',t('The receipts verify which records were retrieved. They cannot decide whether a diagram is correctly placed. The local comparison makes that check.',
      '收据确认检索到了哪些记录。图是否放对由本地比对判断，收据本身不证明排版正确。'))];
    const folder = !demo ? '<pack>' : data===delivery ? 'pack' : 'control/self-approved';
    if (demo) lines.push(node('pre',t('Same input, two references','同一待审稿，两种审核基准')+'\n'+
      delivery.cases[0].sourceSha256+'\n'+short(delivery.pin.sha256)+'  '+delivery.proof.sheet.receiptId+'  RELINK\n'+
      short(delivery.control.pin.sha256)+'  '+delivery.control.proof.sheet.receiptId+'  MATCH'));
    lines.push(node('pre','V5 SHA-256   '+data.pin.sha256+'\nstateRoot    '+data.pin.stateRoot));
    for (const [id,r] of Object.entries(data.proof)) {
      lines.push(node('h3',r.query+' · '+r.count+t(' objects',' 条记录')),
        node('pre',r.receiptId+'\n'+r.bundleSha256+'\n'+
          'node node_modules/@knolo/cli/bin/knolo.mjs receipt verify '+folder+'/evidence/'+id+'.receipt.json --pack '+folder+'/sheet.v5'));
    }
    const card=plateFor(rows[index]?.slot);
    if (card) lines.push(node('h3', t('Selected binding','当前审核记录')),
      node('pre','objectId  '+card.objectId+'\n'+JSON.stringify(card,null,2)));
    lines.push(node('h3',t('Local comparison','本地比对')),node('pre','Markdown SHA-256  '+active.sourceSha256));
    open(t('Which records were checked?','核对了哪些记录？'),...lines);
  }
  function changes() {
    const labels=active.edits.filter(e=>e.kind==='label');
    const diff=active.edits.map(e=>e.kind==='label'
      ? 'L'+e.line+'   ![…]['+e.from+']  →  ![…]['+e.to+']\n'+
        t('Definitions left at lines ','原定义仍在第 ')+e.fromDefinition+' / '+e.toDefinition+t('',' 行')
      : 'L'+e.line+'\n− '+e.from+'\n+ '+e.to).join('\n\n');
    const items=[node('p',t('Review these destinations. The heading, caption and surrounding text are unchanged.',
      '请核对下列路径。章节标题、图片说明和其他内容均未改动。')),node('pre',diff)];
    if (labels.length) {
      const kept=active.preserved;
      const n=labels.reduce((sum,e)=>sum+e.sharedLinks,0);
      items[0]=node('p',t('Only the last bracketed labels in the images change. '+n+
        ' ordinary links also use these definitions.','仅修改图片末尾的引用标签。另有 '+n+' 个普通链接共用这些定义。'));
      if (kept) items.push(node('p',t('Rechecked '+kept.links+' link destinations and '+
        kept.definitions+' definitions. All are unchanged.','重新核对了 '+kept.links+' 个普通链接目标和 '+
        kept.definitions+' 处定义，全部保持原样。')));
    }
    if (active.copy) {
      items.push(node('p',t('Save the copy beside the original so its relative links resolve.','请把副本放在原文档旁边，以便相对路径能正确打开。')),
        button(t('Save proposed Markdown','下载建议稿'),()=>{
          const url=URL.createObjectURL(new Blob([active.copy],{type:'text/markdown;charset=utf-8'}));
          const a=node('a'); a.href=url; a.download='figureproof-proposed.md'; a.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        },'solid'));
    }
    open(t('Proposed changes','修改建议'),...items);
  }
  function problems() {
    const list=rows.filter(bad).map(r=>(r.line?'L'+r.line+'  ':'')+station(r.slot)+'  /  '+tagFor(r));
    for (const i of active.issues.filter(i=>i.issue!=='omitted')) list.push('L'+i.line+'  '+issue(i.issue));
    open(t('Review queue','待核对项目'),node('p',t(data.guide.review.note,
      '缺图、外链、内容改变或无法唯一定位时不代替编辑判断。请取得原件或重新审核。')),node('pre',list.join('\n')));
  }
  function trial(row) {
    const clean = data.cases.find(c=>c.id==='approved');
    const findings = [...row.order].map((digit,i)=>{
      const actual=clean.findings[Number(digit)-1];
      return {...clean.findings[i], url:actual.url, observed:actual.observed, belongsTo:[actual.slot],
        flags:i===Number(digit)-1?[]:['misplaced']};
    });
    dialog.close();
    select({...clean, order:row.order, decision:row.edits.length?'relink':'match',
      findings, sourceSha256:row.digest, edits:row.edits,
      copy:row.edits.length ? data.cases[0].copy : undefined});
  }
  function matrix() {
    const grid=node('div',undefined,'trials');
    for (const r of data.trials) {
      const btn=button(r.order,()=>trial(r),r.edits.length?'':'pass');
      btn.title=r.edits.length+t(' changes',' 处调整');
      if (active.order===r.order) btn.classList.add('active');
      grid.append(btn);
    }
    open(t('All 120 orders','全部 120 种排列'),
      node('p',t('Each digit is the approved figure number at that position. Choose a recorded trial. Only 12345 matched directly. The other 119 proposed copies reproduced the approved Markdown byte for byte.',
        '数字表示每个位置实际出现的原图编号。任选一组实测排列。只有 12345 直接通过，其余 119 份建议稿都逐字还原了审核稿。')),
      node('pre',data.histogram.map((n,i)=>i+t(' changes',' 处调整')+'  × '+n).filter((_,i)=>i!==1).join('   ')),grid);
  }
  byId('language').onclick=()=>{zh=!zh;render();};
  byId('matrix').onclick=matrix;
  byId('baseline').onclick=()=>{
    if(data!==delivery) {select(delivery.cases[0]);return;}
    const c=delivery.control;
    data={...delivery,cards:c.cards,pin:c.pin,proof:c.proof,guide:c.guide};
    active=c.report;rows=active.findings;index=1;render();
  };
  byId('proof').onclick=evidence;
  byId('close').onclick=()=>dialog.close();
  select(data.cases[0]);
})();
