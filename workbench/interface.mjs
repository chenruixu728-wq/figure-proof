import { assess, collect, localSheet, openSelected, pinnedSheet, readGuide } from './engine.mjs';
import { digest, need } from './bridge.mjs';

const $=id=>document.getElementById(id);
const put=(id,s)=>{$(id).textContent=s;};
function el(tag, text, cls) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function detail(title) {
  const d=el('details'); d.append(el('summary',title)); return d;
}
function info(parent,label,value) {
  const p=el('p',label+' · ');p.append(el('code',value));parent.append(p);
}
function download(data, name, type) {
  const a=el('a');
  const url=URL.createObjectURL(new Blob([data],{type}));
  a.download=name; a.href=url; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const sample=JSON.parse($('snapshot').textContent);
const assets=new Map(Object.entries(sample.art).map(([url,base64])=>
  [url,new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))])]));
const intro=$('intro').textContent;
const preset={
  approved:sample.approved, swapped:sample.swapped, wrong:sample.wrong,
  missing:sample.approved.replace('][bridge]','](art/unpacked.svg)')
};
const printable={ misplaced:'Illustration belongs elsewhere', alt:'Alt text changed', changed:'Unrecognized bytes',
  path:'Invalid local path', variant:'Query or fragment', external:'External image', spelling:'File name differs in case or spelling',
  missing:'File not included', format:'Unknown image format', size:'File exceeds 16 MiB', empty:'Empty file',
  unexpected:'Unmatched position', omitted:'Reference position not found',
  'check-position':'Check this position in the revised gallery', 'gallery-caption':'Give each picture under this heading distinct alt text',
  'gallery-line':'Put each picture on its own line', 'reserved-heading':'Remove the reserved figure number suffix',
  'duplicate-heading':'Repeated heading', 'missing-heading':'Missing level-two heading', 'unresolved-markup':'Unresolved image markup',
  'no-figures':'No Markdown images', 'html-image':'HTML image needs review' };
const describe=k=>printable[k]??k.replaceAll('-',' ');
const count=(n,unit)=>n+' '+unit+(n===1?'':'s');
const sets=[];
let version=0, proofVersion=0, own=false, output, presetName='swapped';
function resetResult(label, message='') {
  version++;output=null;
  for(const id of ['pictures','stats','findings','more']) $(id).replaceChildren();
  $('pictures').hidden=$('filesOut').hidden=true;
  $('verdict').className='verdict';
  put('error','');put('decision',label);put('reason',message);
  put('method',own?'02 · Local reference':'02 · Pinned sample');
  return version;
}
function markChanged(){
  resetResult(own?'Choose both copies':'Draft edited',own?
    'Use a separate, trusted guide as the reference. No receipt will be issued.':
    'Run the check again before saving a proposal.');
}
function selectGuide(title) {
  const card=el('div',undefined,'box'), caption=el('h3',title);
  const picks=el('div',undefined,'row'), note=el('small','No files selected.');
  const menu=el('select');
  menu.setAttribute('aria-label',title+' Markdown file');menu.hidden=true;
  const item={menu,selection:null};
  const controls=[];
  function clear(){
    controls.forEach(input=>{input.value='';});
    menu.replaceChildren();menu.hidden=true;item.selection=null;
    note.textContent='No files selected.';
  }
  function picker(text, folder) {
    const label=el('label',undefined,'picker'),input=el('input');
    input.type='file'; input.multiple=true;
    input.setAttribute('aria-label',title+' · '+text);
    if (folder) input.setAttribute('webkitdirectory','');
    else input.accept='.md,.markdown,.svg,.png,.avif,.webp,.jpg,.jpeg,.gif';
    controls.push(input);
    input.onchange=()=>{
      markChanged();
      const list=Array.from(input.files);
      clear();
      if (!list.length) return;
      try {
        item.selection=collect(list);
        const {entries,guides}=item.selection;
        if(guides.length>1) menu.append(new Option('Choose a Markdown file',''));
        for (const name of guides) menu.append(new Option(name,name));
        menu.hidden=false;
        note.textContent=count(guides.length,'guide')+' · '+count(entries.size-guides.length,'image')+' available';
      } catch(err){put('error',err.message);}
    };
    label.append(el('span',text),input);picks.append(label);
  }
  if ('webkitdirectory' in el('input')) picker('Choose folder',true);
  picker('Choose files',false);
  menu.onchange=markChanged;
  card.append(caption,picks,note,menu);$('inputs').append(card);
  sets.push({clear,read:()=>openSelected(item.selection,menu.value)});
}
selectGuide('Reference');selectGuide('Draft');
function renderSample(row) {
  const target=sample.plates.find(p=>p.sha256===row.expected);
  const actual=sample.plates.find(p=>p.sha256===row.observed);
  if (!target || !actual) return;
  $('pictures').hidden=false;
  for (const [text,p] of [['Draft',actual],['Expected',target]]) {
    const figure=el('figure'), img=el('img');
    img.alt=p.alt;
    // Only the bundled art is ever rendered. Local selections are compared as bytes.
    img.src='data:image/svg+xml;base64,'+sample.art[p.url];
    figure.append(el('figcaption',text+' · '+p.slot),img);
    $('pictures').append(figure);
  }
}
function difference(title, from, to, explanation) {
  const block=el('div',undefined,'diff');
  block.append(el('h3',title));
  if(from || to) {
    const row=el('div',undefined,'row');
    if(from!==undefined)row.append(el('code',from,'from'));
    if(to!==undefined)row.append(el('span','→'),el('code',to,'to'));
    block.append(row);
  }
  if(explanation)block.append(el('p',explanation,'help'));
  $('findings').append(block);
}
function render(result,ref,draft) {
  const {report:r,links,decision,stable}=result;
  const edits=r.edits, moved=links?.filter(x=>x.moved)??[];
  const misplaced=r.findings.filter(x=>x.flags.includes('misplaced'));
  $('verdict').className='verdict'+(decision==='match'?' good':decision==='review'?' warn':'');
  put('method',own?'02 · Local reference · No receipt':'02 · Knolo reference · Build verified');
  if(decision==='match') {
    put('decision','Figures and links agree.');
    put('reason',result.before===result.after?'Both Markdown files are byte-identical. Make sure the chosen reference is trustworthy.':'Every heading has its expected illustration and alt text. The compared text links still resolve to the same targets.');
  } else if(!stable) {
    put('decision',moved.length?count(moved.length,'download target')+' changed.':'Check the text links.');
    if(own && moved.length)put('decision',count(moved.length,'link target')+' changed.');
    put('reason',(r.decision==='match'?'The pictures match. ':'')+
      (moved.length?'The links below lead somewhere else. Review the shared definitions.':'The link labels, order, titles or destinations differ. Check them before changing any pictures.'));
  } else if(decision==='relink') {
    put('decision','Change '+count(edits.length,'image reference')+'.');
    put('reason','Every image is present. The proposal restores each picture to its heading and leaves the text links and definitions alone.');
  } else if(r.galleries?.length) {
    const gaps=r.galleries.reduce((n,g)=>n+g.missing.length,0);
    put('decision',gaps===1?'One image reference is missing.':gaps+' image references are missing.');
    put('reason','In each gallery identified below, the remaining captions and pictures still match in order. Check whether the omissions were intentional.');
  } else if(r.issues.some(i=>i.issue==='gallery-size')) {
    put('decision','The number of pictures changed.');
    put('reason','The two lists cannot be lined up with confidence. Check the captions, order and files before making any edits.');
  } else {
    put('decision','Review before editing.');
    put('reason','There is no unambiguous swap to offer. Check the items below. No proposal was made.');
  }
  $('stats').append(el('span',r.readable+' / '+r.seen+' readable','token'),
    el('span',r.bagMatches?'Same set of image bytes':'Image set differs','token'),
    el('span',stable?count(links.length,'link')+' unchanged':'Check links','token'));
  if (!own && misplaced.length) renderSample(misplaced[0]);
  for (const link of moved) difference('L'+link.line+' · '+link.name,link.before,link.after,'Reference → draft');
  for (const g of r.galleries??[]) difference(g.heading+' · '+g.retained+' of '+g.approved+' retained',
    undefined,undefined,'Caption, exact image bytes and relative order agree.');
  for (const issue of r.issues) {
    if(issue.issue==='gallery-size') {
      difference(issue.slot+' · Check the group',undefined,undefined,
        'The reference has '+count(issue.approved,'picture')+' and the draft has '+issue.submitted+'. Check the group before assigning positions.');
    } else if(issue.issue==='omitted' && issue.alt) {
      difference('Omitted · '+issue.alt,issue.url,undefined,'Approved position · '+issue.slot);
    } else difference((issue.line?'L'+issue.line:issue.slot)+' · '+describe(issue.issue));
  }
  let editIndex=0;
  for (const row of r.findings) {
    if (!row.flags.length) continue;
    const title='L'+row.line+' · '+(row.slot||'Missing heading');
    const edit=decision==='relink'?edits[editIndex++]:null;
    if (edit) difference(title,edit.from,edit.to,edit.kind==='label'?
      'Edit the image label here. Keep the definition on line '+edit.fromDefinition+'.':
      'Only this image destination changes.');
    else difference(title,row.url,undefined,row.flags.map(describe).join(' · '));
  }
  if(decision==='relink') $('findings').append(el('p','The proposed copy passed a second comparison. Read it before publishing.','help'));
  if (!stable) $('findings').append(el('p','No automatic edit. Compare the reference with the draft.','help'));
  $('filesOut').hidden=false;
  $('apply').hidden=own||!result.proposal;
  $('download').hidden=!result.proposal;
  if(result.proposal) {
    const section=detail('Read the proposed Markdown');
    const pre=el('pre',result.proposal);pre.tabIndex=0;section.append(pre);$('more').append(section);
  }
  const figures=detail('Inspect all figure checks');
  for(const row of r.findings) {
    const p=ref.plates.find(s=>s.slot===row.slot);
    figures.append(el('h4','L'+row.line+' · '+row.slot));
    if(row.draftSlot) info(figures,'Draft position',row.draftSlot);
    info(figures,'Draft file',row.url);
    info(figures,'Observed SHA-256',row.observed||'unavailable');
    info(figures,'Expected SHA-256',row.expected||'no reference');
    if(p?.objectId) info(figures,'Knolo object',p.objectId);
    if(row.flags.includes('alt')){info(figures,'Expected alt',p.alt);info(figures,'Draft alt',row.alt);}
    if (row.belongsTo.length) figures.append(el('p','Known under · '+row.belongsTo.join(' / ')));
    figures.append(el('p',row.flags.map(describe).join(' · ')||'Match',row.flags.length?'warnText':'ok'));
  }
  const checks=detail('Compare ordinary links');
  for(const [label,g] of [['Reference',ref.guide],['Draft',draft.guide]]) {
    checks.append(el('h4',label));
    if(!g.linksInOrder.length)checks.append(el('p','No ordinary Markdown links.'));
    g.linksInOrder.forEach((item,i)=>info(checks,'L'+item.line+' · '+item.text,
      item.url+(g.destinations[i][3]?' · '+g.destinations[i][3]:'')));
  }
  const ids=detail('Document fingerprints');
  info(ids,'Reference SHA-256',result.before);
  info(ids,'Draft SHA-256',result.after);
  if (result.finalHash)info(ids,'Proposed SHA-256',result.finalHash);
  $('more').append(figures,checks,ids);
  output=result;
}
async function run(scroll=false) {
  const id=resetResult('Checking both copies…');
  const local=own;
  try {
    const [ref,draft]=local?await Promise.all([sets[0].read().then(localSheet),sets[1].read()]):
      await Promise.all([readGuide(sample.approved,assets).then(g=>pinnedSheet(g,sample.plates)),
        readGuide($('editor').value,assets)]);
    if(id!==version) return;
    const checked=await assess(ref,draft);
    if(id!==version) return;
    render(checked,ref,draft);
    if(scroll && matchMedia('(max-width:900px)').matches) $('verdict').focus();
  } catch(err) {
    if(id!==version) return;
    resetResult('Comparison stopped.','Check your selection or source, then retry.');
    put('error',err.message||'Could not read the selected files.');
  }
}
function reset(name,scroll=false) {
  presetName=name;
  $('editor').value=preset[name];
  for(const btn of $('presets').children)btn.setAttribute('aria-pressed',String(btn.dataset.preset===name));
  const line=name==='wrong'?52:name==='missing'?19:12;
  $('editor').scrollTop=line*parseFloat(getComputedStyle($('editor')).lineHeight);
  return run(scroll);
}
function mode(local) {
  if(own===local)return;
  own=local;
  $('tram').setAttribute('aria-pressed',String(!own));$('mine').setAttribute('aria-pressed',String(own));
  $('sample').hidden=own;$('private').hidden=!own;
  put('intro',own?'Pick a trusted guide and a draft. Images are compared byte for byte. Only the supplied copies are used.':intro);
  if (own)markChanged();
  else {for(const item of sets)item.clear();run();}
}
$('tram').onclick=()=>mode(false);
$('mine').onclick=()=>mode(true);
$('clear').onclick=()=>{for(const s of sets)s.clear();markChanged();};
$('run').onclick=$('compare').onclick=()=>run(true);
$('reset').onclick=()=>reset(presetName);
for(const btn of $('presets').children) btn.onclick=()=>reset(btn.dataset.preset,true);
$('editor').oninput=()=>{
  for (const b of $('presets').children)b.setAttribute('aria-pressed','false');
  markChanged();
};
$('download').onclick=()=>{
  if(output?.proposal) download(output.proposal,'proposed.md','text/markdown;charset=utf-8');
};
$('json').onclick=()=>{
  if(!output)return;
  const {proposal,...data}=output;
  if(!own)data.samplePin=sample.pin;
  download(JSON.stringify(data,null,2)+'\n','comparison.json','application/json');
};
$('apply').onclick=()=>{
  if(!own && output?.proposal) {
    $('editor').value=output.proposal;
    for (const b of $('presets').children)b.setAttribute('aria-pressed','false');
    run(true);
  }
};
$('proofLink').onclick=()=>{$('evidence').open=true;};
info($('pin'),'V5 SHA-256',sample.pin.sha256);
info($('pin'),'State root',sample.pin.stateRoot);
for(const [key,p] of Object.entries(sample.proof))info($('pin'),key+' · '+p.count+' objects · allow',p.receiptId);
$('proofFiles').onchange=async()=>{
  const id=++proofVersion;
  const list=Array.from($('proofFiles').files);
  $('digestResult').replaceChildren();
  if(list.length>6){put('digestResult','Choose at most six files at a time.');return;}
  for(const file of list) {
    try{
      need(file.size<=1024*1024,'The example artifacts are all under 1 MiB.');
      const sum=await digest(await file.arrayBuffer());
      if(id!==proofVersion)return;
      const exact=sample.evidence.find(s=>s.digest===sum);
      $('digestResult').append(el('p',file.name+(exact?' matches '+exact.name+'.':' differs from all three recorded files.'),exact?'ok':'warnText'));
      info($('digestResult'),'SHA-256',sum);
    }catch(err){if(id===proofVersion)$('digestResult').append(el('p',err.message,'warnText'));}
  }
};
reset('swapped');
