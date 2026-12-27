'use strict';
const get = id=>document.getElementById(id);
const write = (id,s)=>{get(id).textContent=s;};
const tag = (name, text='', style='')=>{
  const e=document.createElement(name);
  if (text) e.textContent=text;
  if (style) e.className=style;
  return e;
};
const sample=JSON.parse(get('record').textContent);
const { rows, sheet, verified, packet, omissions }=sample;
const review=JSON.parse(packet);
const changes=review.comparison.changes;
const basename=file=>file.split('/').pop();
const num = file => basename(file).match(/(\d+)\.png$/)[1];
const label = n=>'screenshot'+n+'.png';
const captions = [], targets = [];
const normalHint=get('hint').textContent;
let focus=location.hash==='#omit'?1:0, mode=location.hash==='#omit'?'omit':'before';
const settings={
  before:['3 misplaced','Every file is present.', 'Each caption points to a different screenshot than the reference. Applying the repair changes three URLs and keeps all five text links.'],
  fixed:['3 in place','Exact match with the published fix.', 'The proposal matches all 17,070 bytes of the later README. File names, captions and prose stay intact.'],
  stale:['Repair withheld','The receipt still verifies. The image changed.', 'In this test, screenshot1.png contains a copy of screenshot2.png. With one unique file missing, Figureproof refuses the old edit.']
};
for (const [i,r] of rows.entries()) {
  const left=tag('button','','node');
  left.append(tag('span',r.alt),tag('small','LINE '+r.line),tag('span','','sr'));
  left.onclick=()=>{focus=i;show();};
  get('captions').append(left);
  captions.push(left);
  const right=tag('div','','node');
  get('targets').append(right);
  targets.push(right);
}
const routes = get('routes');
function connect(start,end,cls) {
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');
  const y=i=>40+i*80;
  p.setAttribute('d','M0 '+y(start)+' C112 '+y(start)+' 128 '+y(end)+' 240 '+y(end));
  p.setAttribute('class',cls);
  routes.append(p);
}
function show() {
  document.body.dataset.state=mode;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const omit=mode==='omit';
  write('hint',omit?'Select a caption to take its line out of the repaired copy. All three PNG files stay on disk.':normalHint);
  const fixed=mode==='fixed'||omit;
  const stale=mode==='stale';
  const map=rows.map(r=>rows.findIndex(x=>x.to===(fixed?r.to:r.from)));
  const gap=omissions[focus];
  const [count,outcome,summary]=omit ? [
    '1 line missing',gap.caption+' is missing.',
    'Simulated deletion. The '+gap.retained+' remaining captions still match their images in order. Check with the editor before restoring this line.'
  ] : settings[mode];
  write('count',count);write('outcome',outcome);write('summary',summary);
  routes.replaceChildren();
  for (const [i,row] of rows.entries()) {
    captions[i].setAttribute('aria-pressed',String(focus===i));
    const absent=omit && focus===i;
    captions[i].querySelector('small').textContent=absent?'LINE '+row.line+' OUT':'LINE '+row.line;
    const dest=rows[map[i]];
    const changed=stale && num(row.to)==='1';
    const target=targets[i];
    target.className='node'+(i===map[focus]?' sel':'')+(fixed&&!absent?' good':'')+(changed||absent?' replaced':'');
    target.replaceChildren(tag('span',label(num(row.to))),tag('small',absent?'UNUSED':changed?'BYTES CHANGED':row.expected.slice(0,12)+'…'));
    captions[i].lastElementChild.textContent=absent?'Reference removed. File still present.':'Points to '+basename(dest.to)+
      (stale&&num(dest.to)==='1'?', file changed':'');
    if (i!==focus) connect(i,map[i],'plain');
  }
  if (omit) {
    write('where','Original line '+rows[focus].line+' · '+gap.decision+' required');
    write('diff',basename(gap.path)+' is unreferenced');
    return;
  }
  connect(focus,map[focus],'under');connect(focus,map[focus],'accent');
  const picked=rows[focus];
  write('where','Line '+picked.line+' · '+(stale?'No edit allowed':fixed?'Applied edit':'Suggested edit'));
  write('diff',stale ? basename(picked.from)+' · review required' : basename(picked.from)+' → '+basename(picked.to));
}
for(const b of document.querySelectorAll('[data-mode]')) b.onclick=()=>{
  mode=b.dataset.mode;
  if (mode==='omit') focus=1;
  if (mode==='stale') focus=rows.findIndex(r=>num(r.from)==='1');
  show();
};
const note=(name,value)=>{
  const p=tag('p',name+' ');
  p.append(tag('code',value));get('evidence').append(p);
};
note('Approved V5',sheet.pin.sha256);
note('State root',sheet.pin.stateRoot);
for (const proof of Object.values(sheet.proof)) note(proof.query+' · '+proof.count+' objects',proof.receiptId);
note('Review SHA-256',sheet.digest);
note('Earlier README',verified.source);
note('Reconstructed README',verified.proposalSha256);
function download(name,bytes,type) {
  const a=tag('a'), url=URL.createObjectURL(new Blob([bytes],{type}));
  a.download=name;a.href=url;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
get('packet').onclick=()=>download('review.json',packet,'application/json');

const wanted = new Map([['README.md',verified.source],...rows.map(r=>[basename(r.from),r.observed])]);
const accepted = new Map();
let out=null, version=0;
const hex = async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
  .map(x=>x.toString(16).padStart(2,'0')).join('');
function display(message) {
  const list=get('checks');
  list.replaceChildren();
  for(const name of wanted.keys()) list.append(tag('li',name+(accepted.has(name)?' · matched':' · waiting')));
  write('checked',message);
  get('save').disabled=!out;
}
function clear(message) {
  version++;out=null;accepted.clear();get('files').value='';display(message);
}
get('files').onchange=async()=>{
  const selected=Array.from(get('files').files);
  if(!selected.length)return;
  const token=++version;
  get('files').value='';out=null;
  display('Checking this selection…');
  try {
    if(!globalThis.crypto?.subtle)throw Error('Web Crypto is unavailable here. Use the offline command above.');
    const batch=new Map();
    if (selected.length>4)throw Error('Select only the four requested files.');
    for(const f of selected){
      if(!wanted.has(f.name)||batch.has(f.name)||f.size>1024*1024) throw Error('Unexpected file, duplicate name or size. Select the originals.');
      const bytes=await f.arrayBuffer();
      if(await hex(bytes)!==wanted.get(f.name)) throw Error(f.name+' differs from this revision. No copy was produced.');
      batch.set(f.name,f.name==='README.md'?bytes:true);
    }
    if(token!==version)return;
    for(const [k,v] of batch)accepted.set(k,v);
    if(accepted.size<wanted.size){display('Add the remaining originals.');return;}
    let md=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(accepted.get('README.md'));
    for(let i=changes.length-1;i>=0;i--) {
      const {start,end}=changes[i], r=rows[i];
      if(md.slice(start,end)!==r.from)throw Error('A recorded edit no longer fits.');
      md=md.slice(0,start)+r.to+md.slice(end);
    }
    const proposal=new TextEncoder().encode(md);
    if(await hex(proposal)!==verified.proposalSha256)throw Error('The result differs from the published correction.');
    if(token!==version)return;
    out=proposal;
    display('Four originals verified. All '+proposal.length.toLocaleString('en-US')+' bytes match the corrected README.');
  }catch(e){if(token===version)clear(e.message||'Could not verify the selected files.');}
};
get('clear').onclick=()=>clear('Selection cleared.');
get('save').onclick=()=>{if(out)download('README.corrected.md',out,'text/markdown;charset=utf-8');};
display('Waiting for the original files.');
show();
