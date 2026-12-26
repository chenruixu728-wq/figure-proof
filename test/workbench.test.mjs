import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { base, sha } from '../lib/common.mjs';
import { permutations } from '../lib/permutations.mjs';
import { parseGuide, readAsset, loadGuide } from '../lib/read.mjs';
import { compare, rowsOf } from '../lib/compare.mjs';
import { assess, collect, localSheet, openSelected, pinnedSheet, readGuide } from '../workbench/engine.mjs';
import { sha as guarded, withText } from '../workbench/bridge.mjs';

const file = (name, body) => new File([body],name,{type:'application/octet-stream'});
const selected = (path, body) => {
  const f=file(basename(path),body);
  Object.defineProperty(f,'webkitRelativePath',{value:path});
  return f;
};
const tram = join(base,'sample');
const art = new Map(readdirSync(join(tram,'art')).map(name=>
  ['art/'+name, new Blob([readFileSync(join(tram,'art',name))])]));
const read = name => readFileSync(join(tram,name+'.md'),'utf8');
const official = await readGuide(read('references-approved'),art);
const sheet = localSheet(official);
const clips = readFileSync(join(base,'workbench/index.html'),'utf8');
const sample=JSON.parse(clips.match(/<script id="snapshot" type="application\/json">(.+?)<\/script>/s)[1]);

test('standalone page carries the approved references and exact art, pack and receipt digests', () => {
  assert.equal(sample.approved,official.guide.source);
  assert.equal(sample.swapped,read('references-swapped'));
  assert.equal(sample.wrong,read('definitions-edited'));
  assert.deepEqual(sample.pin,JSON.parse(readFileSync(join(base,'edition.json'))));
  assert.equal(pinnedSheet(official,sample.plates).origin,'pinned');
  assert.throws(()=>pinnedSheet(official,sample.plates.slice(1)),/retrieved/);
  for(const p of sample.plates) assert.equal(sha(Buffer.from(sample.art[p.url],'base64')),p.sha256);
  assert.equal(sample.evidence.length,3);
  for(const e of sample.evidence) assert.equal(e.digest,sha(readFileSync(join(base,'pack',e.name==='sheet.v5'?'':'evidence',e.name))));
  assert.doesNotMatch(clips,/<(?:iframe|object)\b|<script\s+src=|unreachable-node-operation|@@CODE@@/i);
});

for(const [name,folder,filename,n,want] of [
  ['tram','sample','references-approved.md',5,120],
  ['manual','docs','proposed.md',4,24],
]) test('selected files and CLI agree for all '+want+' '+name+' orders',async()=>{
  const root=join(base,folder), doc=join(root,filename), ref=loadGuide(doc);
  const files=new Map(ref.items.map(({url})=>[url,new Blob([readFileSync(join(root,url))])]));
  const expected=rowsOf(ref), approved=localSheet(await readGuide(ref.source,files));
  assert.deepEqual(approved.plates,expected);
  const labels=ref.items.map(x=>x.reference.label);
  let trials=0,changed=0,moves=0;
  for (const order of permutations(labels)) {
    let i=0;
    const draft=ref.source.replace(/(!\[[^\]]+\]\[)[^\]]+(\])/g,(_,a,b)=>a+order[i++]+b);
    assert.equal(i,n);
    const report=compare(parseGuide(draft,url=>readAsset(root,url)),expected);
    const result=await assess(approved,await readGuide(draft,files));
    assert.deepEqual(result.report,report);
    assert.equal(result.decision,trials===0?'match':'relink');
    assert.ok(result.stable && result.links.length===n && result.links.every(row=>!row.moved));
    const bad=order.filter((label,j)=>label!==labels[j]).length;
    assert.equal(report.edits.length,bad);
    if(bad) {
      assert.equal(result.proposal,ref.source);
      assert.equal(result.finalHash,sha(ref.source));
      changed++;moves+=bad;
    } else assert.equal(result.proposal,null);
    trials++;
  }
  assert.deepEqual([trials,changed,moves],[want,want-1,(n-1)*want]);
});

test('a figure match cannot conceal a change to two ordinary downloads',async()=>{
  const r=await assess(sheet,await readGuide(read('definitions-edited'),art));
  assert.equal(r.report.decision,'match');
  assert.equal(r.links.filter(l=>l.moved).length,2);
  assert.equal(r.decision,'review');
  assert.equal(r.proposal,null);
});

test('title, text and ordering changes in links pause an otherwise possible repair',async()=>{
  const src=read('references-swapped');
  for(const change of [src.replace('[bay]: art/quay.svg','[bay]: art/quay.svg "new title"'),
    src.replace('[Quay map]','[Board here]'),src.replace('[Quay map][bay] · ','')]) {
    const r=await assess(sheet,await readGuide(change,art));
    assert.equal(r.report.decision,'relink');
    assert.equal(r.decision,'review');
    assert.equal(r.proposal,null);
  }
});

test('a changed file with the same path is different, a renamed identical file is safe',async()=>{
  const files=new Map(art);
  files.set('art/viaduct.svg',new Blob(['different']));
  const broken=await assess(sheet,await readGuide(read('references-approved'),files));
  assert.equal(broken.decision,'review');
  assert.deepEqual(broken.report.findings[2].flags,['changed']);
  const first=localSheet(await readGuide(read('approved'),art));
  assert.equal((await assess(first,await readGuide(read('renamed'),art))).decision,'match');
});

test('missing, outside, case, encoded and remote paths are never fetched',async()=>{
  const files=new Map(art);
  files.set('art/do-not-open.svg',{size:1,arrayBuffer(){throw Error('Unexpected read');}});
  for(const [path,flag] of [['art/MAP.svg','missing'],['art/Quay.svg','spelling'],['ART/quay.svg','spelling'],
    ['art/%2e%2e/no.svg','path'],['art%2Fquay.svg','path'],['https://example.invalid/a.svg','external'],
    ['art/quay.svg?v=1','variant'],['art/quay.exe','format']]){
    const r=await readGuide('## A\n\n![test]('+path+')',files);
    assert.equal(r.guide.items[0].issue,flag,path);
  }
});

test('a nested document keeps BOM and CRLF, unrelated files remain unread',async()=>{
  const start='\uFEFF## First\r\n\r\n![A](img/a.png)\r\n\r\n## Last\r\n\r\n![B](img/b.png)\r\n';
  const next=start.replace('a.png','x.png').replace('b.png','a.png').replace('x.png','b.png');
  const set=collect([selected('dir/x/before.md',start),selected('dir/x/after.md',next),
    selected('dir/x/img/a.png','A'),selected('dir/x/img/b.png','B'),
    {name:'unrelated.txt',arrayBuffer(){throw Error('read');}},selected('dir/img/a.png','Z')]);
  const before=await openSelected(set,'dir/x/before.md');
  assert.equal(before.sourceHash,sha(start));
  const result=await assess(localSheet(before),await openSelected(set,'dir/x/after.md'));
  assert.equal(result.proposal,start);
  assert.equal(result.after,sha(next));
});

test('selection failures do not produce a recommendation',async()=>{
  assert.throws(()=>collect([]),/small copy/);
  assert.throws(()=>collect([file('x.md','A'),file('x.md','B')]),/Duplicate/);
  assert.throws(()=>collect([selected('../x.md','A')]),/Unexpected/);
  await assert.rejects(openSelected(collect([file('x.md',new Uint8Array([255]))]),'x.md'));
  await assert.rejects(readGuide('a'.repeat(262145),new Map()),/256 KiB/);
  const max={size:16777217,arrayBuffer(){throw Error('too large');}};
  const r=await readGuide('## A\n\n![Z](x.png)',new Map([['x.png',max]]));
  assert.throws(()=>localSheet(r),/size/);
});

test('digest bridge rejects stale text and forgets the scope on error',()=>{
  assert.throws(()=>guarded('a'),/Unexpected/);
  assert.throws(()=>withText('a',sha('a'),()=>guarded('b')),/Unexpected/);
  assert.throws(()=>guarded('a'),/Unexpected/);
  assert.equal(withText('a',sha('a'),()=>guarded('a')),sha('a'));
});
