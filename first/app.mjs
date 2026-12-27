import { collect } from '../workbench/engine.mjs';
import { digest, withText, need } from '../workbench/bridge.mjs';
import { practice, own, current, release } from './files.mjs';
import { issue, reconcile } from './core.mjs';
import { review } from './picks.mjs';

const $ = id => document.getElementById(id);
const sample = JSON.parse($('sample').textContent);
const encoder = new TextEncoder();
const letter = i => String.fromCharCode(65+i);
const text = (id, value) => { $(id).textContent = value; };
const click = (id, fn) => { $(id).onclick = fn; };
const pressed = (el, value) => el.setAttribute('aria-pressed', String(value));
const aria = (el, value) => el.setAttribute('aria-label', value);
function node(tag, value='', cls='') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = value;
  return el;
}
function button(label, cls, fn) {
  const el = node('button','',cls);
  if (label) aria(el,label);
  el.onclick = fn;
  return el;
}
function picture(p, alt) {
  const img = node('img','','picture');
  img.alt = p.label || alt;
  img.src = p.src;
  return img;
}

let session, picks, selection, record, copy, revision=0;
function clearReport() {
  copy = null;
  $('accept').checked = false;
  $('saveDraft').disabled = true;
  $('deliver').hidden = $('details').hidden = true;
  $('details').open = false;
  $('changes').replaceChildren();
  text('copy',''); text('fingerprint',''); text('pin','');
}
function page(id) {
  for (const name of ['board','choose','exchange','report']) $(name).hidden = name !== id;
  $('lead').hidden = ['exchange','report'].includes(id);
  $('watch').hidden = id !== 'board' || !session?.example;
  $('notice').hidden = true;
  text('status','');
  if (id !== 'report') clearReport();
}
function reset(local) {
  revision++;
  release(session);
  session = picks = selection = record = undefined;
  for (const name of ['guide','tiles','captions']) $(name).replaceChildren();
  for (const name of ['name','alt','active','notice']) text(name,'');
  $('pickGuide').hidden = true;
  for (const name of ['files','folder','other']) $(name).value = '';
  pressed($('practice'),!local); pressed($('local'),local);
  text('title',local ? 'Review a first draft' : 'Which map belongs here?');
  text('intro',local ? 'Choose the pictures before you see the current placements. No approved edition needed.'
    : 'Pick a map for each caption. Compare your choices with a prepared review.');
  page(local ? 'choose' : null);
}

// A late read must never restore a previous selection or its download.
async function run(fn) {
  const id = ++revision, valid = ()=>id === revision;
  $('notice').hidden = true;
  try { await fn(valid); }
  catch (error) {
    if (!valid()) return;
    clearReport();
    text('notice', error?.message || 'Unable to read this selection. Please try again.');
    $('notice').hidden = false;
  }
}
async function recheck(valid) {
  try { await current(session); }
  catch {
    if (valid()) {
      release(session); session = undefined;
      record = picks = selection = undefined;
      $('tiles').replaceChildren(); $('captions').replaceChildren();
      $('guide').replaceChildren(); $('pickGuide').hidden = true;
      page('choose');
    }
    throw Error('The files changed or became unreadable. Select the folder again and redo both reviews.');
  }
  return valid();
}
function start(s) {
  session=s;
  // A second export or edit in this review is still the same session.
  if (!s.id) s.id=crypto.randomUUID();
  picks=review(s.pictures.map(p=>p.key));
  text('name', s.example ? 'Harbour Lines' : 'Your draft');
  $('tiles').classList.toggle('many',s.pictures.length>6);
  $('tiles').scrollTop=0;
  text('pool', s.example ? 'Map sheet' : s.pictures.length+' screenshot'+(s.pictures.length===1?'':'s'));
  text('finish', s.example ? 'Compare choices' : 'Finish my review');
  if (!s.example) {
    text('title','Match the screenshots');
    text('intro','Choose one picture for each caption, then save your review.');
  }
  draw();
}
function loadExample(scenario) {
  reset(false);
  run(async valid=>{
    const s = await practice(sample);
    if (!valid()) return;
    start(s);
    if (scenario) scripted(scenario);
  });
}
click('practice',()=>loadExample());
click('local',()=>reset(true));
function open(name) {
  run(async valid=>{
    const s = await own(selection,name,valid);
    if (valid()) start(s); else release(s);
  });
}
for (const id of ['files','folder']) {
  click(id+'Button',()=>{ $(id).value=''; $(id).click(); });
  $(id).onchange = ()=>{
    const files = [...$(id).files];
    if (!files.length) return;
    reset(true);
    run(async()=>{
      selection = collect(files);
      if (selection.guides.length === 1) return open(selection.guides[0]);
      for (const path of selection.guides) $('guide').add(new Option(path,path));
      $('pickGuide').hidden = false;
      $('guide').focus();
    });
  };
}
$('folderButton').hidden = !('webkitdirectory' in $('folder'));
click('start',()=>open($('guide').value));

function inspect(p, title, choose) {
  text('largeTitle',title);
  $('full').src = p.src;
  $('full').alt = p.label || title;
  $('full').className = '';
  text('zoom','Actual size');
  $('use').hidden = !choose;
  click('use',()=>{ $('viewer').close(); choose?.(); });
  $('viewer').showModal();
}
click('close',()=>$('viewer').close());
click('zoom',()=>text('zoom',$('full').classList.toggle('actual')?'Fit picture':'Actual size'));
$('viewer').onclose=()=>{ $('full').removeAttribute('src'); click('use',null); };
function zoom(p,label,choose) {
  const btn=button('Enlarge '+label,'enlarge',()=>inspect(p,label,choose));
  btn.title = 'Enlarge';
  btn.append(node('span','⤢'));
  return btn;
}
function caption(row,i) {
  const selected = i===picks.cursor, key = picks.choices[i];
  const mark = key ? letter(session.pictures.findIndex(p=>p.key === key)) : '';
  const btn = button(null,'caption',()=>{ picks.visit(i); draw('#caption'+i); });
  btn.id='caption'+i;
  pressed(btn,selected);
  btn.append(node('i',i+1),node('span',' '+row.slot+' ','caption-title'));
  if (key) btn.append(node('span',mark,'tick'));
  return btn;
}
function tile(p,i) {
  const mark = letter(i), index = picks.choices.indexOf(p.key);
  const label = 'Picture '+mark;
  const state = index < 0 ? 'Pick' : 'In '+(index+1);
  const choose = ()=>{
    picks.set(p.key);
    draw(picks.count === session.pictures.length ? '#finish' : '#choice'+i);
  };
  const box=node('div','','tile');
  const btn=button(null, 'select'+(index>=0?' assigned':''), choose);
  pressed(btn,picks.choices[picks.cursor] === p.key);
  btn.id = 'choice'+i;
  const strip=node('span','','text');
  strip.append(node('span',mark,'tick'),node('span',' '+state));
  btn.append(picture(p,label), strip);
  if (index>=0) btn.append(node('span',', choose to move this picture','sr'));
  box.append(btn,zoom(p,label,choose));
  return box;
}
function draw(focus) {
  revision++;
  record = null;
  page('board');
  const {rows}=session.context, row=rows[picks.cursor];
  const done = picks.count === rows.length;
  text('count',picks.count+' / '+rows.length+' matched');
  $('track').style.setProperty('--progress',100*picks.count/rows.length+'%');
  $('captions').replaceChildren(...rows.map(caption));
  text('active',(picks.cursor+1)+' · '+row.slot);
  text('alt',row.alt);
  const scroll = $('tiles').scrollTop;
  $('tiles').replaceChildren(...session.pictures.map(tile));
  $('tiles').scrollTop = scroll;
  $('finish').disabled = !done;
  $('undo').disabled = !picks.canUndo;
  $('clear').disabled = !picks.choices[picks.cursor];
  text('hint',done ? 'All captions filled. Review your choices or continue.'
    : picks.count ? 'Unsure? Leave it blank and select another caption.' : 'Use the arrows on each picture to enlarge it.');
  text('status', $('count').textContent+'. '+(done?'Ready to compare. ': '')+$('active').textContent+'. '+row.alt);
  if (focus) document.querySelector(focus)?.focus({preventScroll:true});
  if (focus && !done && $('prompt').getBoundingClientRect().top < 0 && matchMedia('(max-width:740px)').matches) {
    $('prompt').scrollIntoView({block:'start'});
  }
  const selected = $('captions').children[picks.cursor], box = $('captions');
  if (selected.offsetParent && (box.scrollWidth > box.clientWidth || box.scrollHeight > box.clientHeight)) {
    const a = selected.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollLeft += a.left + a.width/2 - b.left - b.width/2;
    box.scrollTop += a.top + a.height/2 - b.top - b.height/2;
  }
  if (done && focus==='#finish') $('finish').scrollIntoView({block:'nearest'});
}
click('undo',()=>{ picks.undo(); draw('#undo'); });
click('clear',()=>{ picks.clear(); draw('#caption'+picks.cursor); });
click('restart',()=>start(session));
click('edit',()=>draw('#finish'));
click('back',()=>{ draw(); window.scrollTo(0,0); });

function save(name, value, type) {
  const link = node('a');
  link.download = name;
  link.href = URL.createObjectURL(new Blob([encoder.encode(value)],{type}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

click('finish',()=>run(async valid=>{
  if (!(await recheck(valid))) return;
  record = issue(session.context, session.id, picks.choices);
  if (session.example) return comparePair(record, sample.records.editor, null, valid);
  page('exchange');
  $('exchangeTitle').focus();
}));
click('saveReview',()=>run(async valid=>{
  if (await recheck(valid)) save('review-'+JSON.parse(record).session.slice(0,8)+'.json',record,'application/json');
}));
click('loadReview',()=>{ $('other').value=''; $('other').click(); });
$('other').onchange = ()=>run(async valid=>{
  const file = $('other').files[0];
  if (!file) return;
  need(file.size<=4096,'Select a review JSON file of 4 KiB or less.');
  const bytes = await file.arrayBuffer();
  if (!valid() || !(await recheck(valid))) return;
  const other = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  await comparePair(record, other, null, valid);
});
const scripts = {
  conflict:['editor','unchanged'], agree:['editor','second'], mistake:['unchanged','both-wrong']
};
function scripted(id) {
  if (!session.example) return;
  const [a,b] = scripts[id];
  run(valid=>comparePair(sample.records[a], sample.records[b], id, valid));
}
click('watch',()=>scripted('conflict'));
for (const id of Object.keys(scripts)) click(id,()=>scripted(id));

function viewChoice(label, key, title) {
  const p=session.pictures.find(p=>p.key===key);
  const box=node('div','','choice');
  box.append(picture(p,title),node('b',label,'text'),zoom(p,title));
  return box;
}
function pair(row, line, a, b, first, second, showPath=false) {
  const part=node('div','','diff');
  part.append(node('span','Line '+line,'label'),node('h2',row.slot));
  const list=node('div','','pair');
  list.append(viewChoice(first,a,first+' · '+row.slot),viewChoice(second,b,second+' · '+row.slot));
  part.append(list,node('p',row.alt));
  if (showPath) {
    const path = session.context.byImage.get(b).url;
    part.append(node('code', row.url===path ? 'Keep '+path : row.url+' → '+path));
  }
  $('changes').append(part);
}
async function comparePair(a,b,scenario,valid) {
  const {context:c,example} = session;
  const result = withText(c.guide.source,c.sourceHash,()=>reconcile(c,a,b));
  const agreed = result.decision==='agreed';
  const hash = agreed ? await digest(encoder.encode(result.source)) : null;
  if (!valid()) return;
  clearReport();
  page('report');
  const wrong = agreed && example && hash!==sample.trial.agreedSha256;
  const held = !agreed || wrong;
  $('report').dataset.tone=held?'hold':'ready';
  text('condition',scenario?'Scripted pair · Harbour Lines':example?'Your choices · Prepared review':'Two local review files');
  text('back',scenario && !picks.count ? 'Try the maps myself' : 'Back to my choices');
  $('cases').hidden = !example;
  for (const id of Object.keys(scripts)) pressed($(id),id===scenario);
  if (result.decision==='conflict') {
    const n=result.conflicts.length;
    text('outcome',n+' captions in dispute. No copy made.');
    text('why',scenario ? 'Look for a white ring where the lines meet. A bridge gap means riders cannot change there.'
      : example ? 'Compare the two maps for each caption. Look at the stops, connections and line endings, then try again.'
      : 'Discuss these captions before making a new review. A matching filename alone cannot resolve a disagreement.');
    for (const item of result.conflicts) {
      const row = c.rows.find((_,i)=>c.guide.items[i].line===item.line);
      pair(row,item.line,item.first,item.second,scenario?'First':'Yours',scenario?'Second':example?'Prepared':'Theirs');
    }
  } else if (result.decision==='manual') {
    text('outcome','The choices match. Edit by hand.');
    text('why','A required change crosses Markdown forms or uses a complex destination. No copy made.');
  } else if (wrong) {
    text('outcome','Both reviews agree. Both are wrong.');
    text('why','The original tram guide gives us an answer key. Two pictures still sit under the wrong captions. Your own files have no such check. Inspect them before freezing a reference.');
    const truth=JSON.parse(sample.records.editor).choices;
    result.expected.forEach((row,i)=>{
      if (row.sha256!==truth[i]) pair(row,c.guide.items[i].line,row.sha256,truth[i],'Both chose','Answer key');
    });
  } else {
    const n = result.edits.length, count = result.expected.length;
    text('outcome',n ? n+' changes agreed.' : 'The placements match both reviews.');
    const suffix = example ? 'The new draft matches the original guide byte for byte. The command-line replay rebuilds the same Knolo pack.'
      : 'All '+count+' selections agree. '+result.ordinaryLinks+' ordinary links keep their destinations. Check the pictures yourself. Two records can share a mistake.';
    text('why',suffix);
    const order = c.rows.map((row,i)=>({row,i,changed:row.sha256!==result.expected[i].sha256}));
    for (const {row,i,changed} of order.sort((a,b)=>Number(b.changed)-Number(a.changed))) {
      if (!example || changed || !n) pair(row,c.guide.items[i].line,row.sha256,result.expected[i].sha256,'Draft','Agreed',true);
    }
    $('pinBox').hidden = !example;
    text('copy',result.source);
    text('fingerprint',hash);
    if (example) text('pin',sample.trial.edition);
    copy = {a,b,hash};
    $('deliver').hidden = $('details').hidden = false;
    $('acceptLine').hidden = example;
    $('saveDraft').disabled = !example;
    text('next',example ? 'Place the Markdown beside the art folder from sample/ in the source ZIP. The pictures are separate.'
      : 'Keep the copy beside the original draft. Relative paths need the original screenshots. Keep both reviews for a command-line replay.');
  }
  $('outcome').focus();
  window.scrollTo(0,0);
}
$('accept').onchange=()=>{ $('saveDraft').disabled=!$('accept').checked; };
click('saveDraft',()=>run(async valid=>{
  const proof=copy;
  need(proof && (session.example || $('accept').checked), 'Check the agreed pictures before saving.');
  if (!(await recheck(valid))) return;
  const c=session.context;
  const result=withText(c.guide.source,c.sourceHash,()=>reconcile(c,proof.a,proof.b));
  need(result.decision==='agreed' && await digest(encoder.encode(result.source))===proof.hash,
    'The comparison changed. Start again.');
  if (valid() && copy===proof && (session.example || $('accept').checked))
    save('agreed-'+proof.hash.slice(0,8)+'.md',result.source,'text/markdown;charset=utf-8');
}));
loadExample();
