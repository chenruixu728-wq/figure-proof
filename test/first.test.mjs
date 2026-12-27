import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { base, scratch, sha } from '../lib/common.mjs';
import { loadGuide, parseGuide } from '../lib/read.mjs';
import { sheet, issue, parse, reconcile } from '../first/core.mjs';
import { check, demo, manualDemo } from '../first/check.mjs';
import { review } from '../first/picks.mjs';
import { dimensions } from '../first/files.mjs';

const sample = name => join(base,'sample',name+'.md');
const take = name => join(base,'first','example',name+'.json');
const read = name => readFileSync(name,'utf8');
const prepare = g => sheet(g,sha(g.source));
const from = source => prepare(parseGuide(source, url=>({sha256:sha(url)})));
const ctx = prepare(loadGuide(sample('swapped')));
const first = 'f56288d2-1de1-4935-9d4c-3aa8e020094d';
const second = 'd550d083-7e40-4233-ae49-38a1c1280061';
const keys = c => c.rows.map(r=>r.sha256);
const draft = keys(ctx), correct = keys(prepare(loadGuide(sample('approved'))));

function* permutations(xs) {
  if (!xs.length) { yield []; return; }
  for (const x of xs) {
    for (const tail of permutations(xs.filter(y=>y!==x))) yield [x,...tail];
  }
}

test('all 14,400 ordered review pairs expose disagreement or reproduce the chosen permutation',()=>{
  const choices=[...permutations(correct)];
  const one=choices.map(p=>issue(ctx,first,p)), two=choices.map(p=>issue(ctx,second,p));
  let holds=0, agreements=0, exact=0;
  for (const [i,a] of one.entries()) {
    for (const [j,b] of two.entries()) {
      const r=reconcile(ctx,a,b);
      if (i!==j) {
        assert.equal(r.decision,'conflict');
        assert.ok(!('source' in r) && !('edits' in r));
        assert.deepEqual(r.conflicts.map(x=>x.line),
          ctx.guide.items.filter((_,k)=>choices[i][k]!==choices[j][k]).map(item=>item.line));
        holds++;
      } else {
        assert.equal(r.decision,'agreed');
        assert.deepEqual(r.expected.map(x=>x.sha256),choices[i]);
        const checked = parseGuide(r.source, url=>({sha256:ctx.rows.find(x=>x.url===url).sha256}));
        assert.deepEqual(checked.items.map(x=>x.sha256),choices[i]);
        agreements++;
        if (r.source===read(sample('approved'))) exact++;
      }
    }
  }
  assert.deepEqual({holds,agreements,exact},{holds:14280,agreements:120,exact:1});
});

test('review bytes include only the session and content identifiers in caption order',()=>{
  const raw=issue(ctx,first,correct);
  assert.ok(Buffer.byteLength(raw)<4096);
  assert.deepEqual(parse(ctx,raw),{format:'figureproof-first-v1',session:first,document:sha(ctx.guide.source),images:draft,choices:correct});
  for (const r of ctx.rows) for (const value of [r.slot,r.alt,r.url]) assert.ok(!raw.includes(value));
  assert.throws(()=>reconcile(ctx,raw,issue(ctx,first,draft)),/Same session/);
  assert.throws(()=>reconcile(ctx,raw,raw),/Same session/);
});
test('invalid and noncanonical files cannot become approvals',()=>{
  const a=issue(ctx,first,draft);
  for (const raw of [null, {}, '[]', '', 'Bad JSON', 'null', ' '.repeat(4097), a.trimEnd(), a+' ',
    '\uFEFF'+a, a.replace('\n','\r\n'), a.replace('{','{"extra":true,'),
    a.replace('{','{"session":"'+second+'",'), a.replace(draft[1],draft[2]), a.replaceAll(draft[1],draft[2]),
    a.replace(draft[0],sha('wrong picture')), a.replace(first,'Marin'),a.replace('v1','v2')]) {
    assert.throws(()=>parse(ctx,raw));
  }
  for (const picks of [undefined,{},[],draft.slice(1),[...draft,null],Array(5),[...draft.slice(1),draft[1]]])
    assert.throws(()=>issue(ctx,first,picks));
});
test('document and every image must be the same even when names, captions and order are unchanged',()=>{
  const one=read(take('editor')), two=read(take('second'));
  const whitespace=prepare({...ctx.guide,source:ctx.guide.source+'\n'});
  assert.throws(()=>reconcile(whitespace,one,two),/Different draft/);
  const items=ctx.guide.items.map((x,i)=>i?x:{...x,sha256:sha('different bytes')});
  const changed=prepare({...ctx.guide,items});
  assert.throws(()=>reconcile(changed,one,two),/fresh review/);
  assert.throws(()=>reconcile({...ctx,guide:whitespace.guide},one,two),/source changed/);
});
test('trading two image contents under the same names invalidates both older records',()=>{
  const old = issue(ctx,first,correct);
  const moved = ctx.guide.items.map((item,i)=>({...item,sha256:draft[i<2 ? 1-i : i]}));
  const latest = prepare({...ctx.guide,items:moved});
  assert.equal(latest.sourceHash,ctx.sourceHash);
  assert.deepEqual(keys(latest).sort(),draft.slice().sort());
  const fresh=issue(latest,second,correct);
  assert.throws(()=>reconcile(latest,old,fresh),/placements/);
  assert.throws(()=>reconcile(ctx,old,fresh),/placements/);
  assert.throws(()=>reconcile(latest,old,issue(ctx,second,correct)),/placements/);
});
test('empty, ambiguous and oversized drafts need manual review',()=>{
  assert.throws(()=>from('# Heading'));
  assert.throws(()=>from('## One\n![A](same.png)\n\n## Two\n![B](same.png)'),/distinct/);
  assert.throws(()=>from('## One\n![A](a.png)\n\n![a](b.png)'),/gallery-caption/);
  assert.throws(()=>sheet(ctx.guide,undefined),/digest/);
  assert.throws(()=>sheet({...ctx.guide,items:[{...ctx.guide.items[0],sha256:null}]},ctx.sourceHash),/distinct/);
  const doc = n=>Array.from({length:n},(_,i)=>'## Item '+i+'\n\n![Page '+i+']('+i+'.png)\n').join('\n');
  const full=from(doc(24)), raw=issue(full,first,keys(full));
  assert.ok(Buffer.byteLength(raw)<4096);
  assert.equal(parse(full,raw).choices.length,24);
  assert.throws(()=>from(doc(25)),/24/);
});
test('shared downloads keep their original definitions and ordinary link targets',()=>{
  const s=prepare(loadGuide(sample('references-swapped')));
  const r=reconcile(s,issue(s,first,correct),issue(s,second,correct));
  assert.equal(r.decision,'agreed');
  assert.equal(r.source,read(sample('references-approved')));
  assert.equal(r.ordinaryLinks,5);
  assert.deepEqual(r.edits.map(e=>e.kind),['label','label']);
});
test('a gallery retains BOM, CRLF, link text, nested image targets and UTF-16 offsets',()=>{
  const start='\uFEFF## Gallery 🚋\r\n\r\n[![First](b.png)](ticket.pdf)\r\n\r\n![Second](a.png)\r\n';
  const g=from(start), swapped=keys(g).reverse();
  const r=reconcile(g,issue(g,first,swapped),issue(g,second,swapped));
  assert.equal(r.ordinaryLinks,1);
  assert.equal(r.source,start.replace('](b.png)','](a.png)').replace('Second](a.png)','Second](b.png)'));
  assert.equal(r.expected[0].slot,'Gallery 🚋 [figure 1/2]');
});
test('a mixed syntax exchange or a title cannot be relinked just because choices match',()=>{
  for (const item of ['![South][south]\n\n[south]: south.png','![South](south.png "Read me")']) {
    const g=from('## Test\n\n![North](north.png)\n\n'+item+'\n');
    const swapped=keys(g).reverse();
    assert.deepEqual(reconcile(g,issue(g,first,swapped),issue(g,second,swapped)),{decision:'manual',conflicts:[]});
  }
});
test('the CLI saves a fresh sibling only and never writes on disagreement, stale input or dry run', t=>{
  const dir=scratch();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const at=name=>join(dir,name);
  mkdirSync(at('elsewhere'));
  const input=at('guide.md'), output=at('new.md'), a=at('a.json'), b=at('b.json');
  const source='## Pages\n\n![New](old.png)\n\n![Old](new.png)\n';
  writeFileSync(input,source);
  writeFileSync(at('old.png'),'old content'); writeFileSync(at('new.png'),'new content');
  const g=prepare(loadGuide(input)), swapped=keys(g).reverse();
  writeFileSync(a,issue(g,first,swapped)); writeFileSync(b,issue(g,second,keys(g)));
  assert.equal(check(input,a,b,output).decision,'conflict');
  assert.equal(existsSync(output),false);
  writeFileSync(b,issue(g,second,swapped));
  assert.equal(check(input,a,b).decision,'agreed');
  assert.equal(existsSync(output),false);
  assert.throws(()=>check(input,a,b,input),/EEXIST/);
  assert.throws(()=>check(input,a,b,at('elsewhere/copy.md')),/beside/);
  assert.throws(()=>check(input,a,b,at('guide.txt')),/beside/);
  const result=check(input,a,b,output);
  assert.equal(read(input),source);
  assert.equal(read(output),result.source);
  assert.throws(()=>check(input,a,b,output),/EEXIST/);
  writeFileSync(at('old.png'),'replacement');
  assert.throws(()=>check(input,a,b,at('stale.md')),/fresh review/);
  assert.equal(existsSync(at('stale.md')),false);
  writeFileSync(b,'x'.repeat(4097));
  assert.throws(()=>check(input,a,b),/4 KiB/);
});
test('assign by content, move an existing picture once, and undo both changes together',()=>{
  assert.throws(()=>review([]));
  assert.throws(()=>review(['a','a']));
  const p=review(['a','b','c']);
  assert.throws(()=>p.set('d'));
  assert.throws(()=>p.visit(3));
  p.set('a'); p.set('b');
  assert.equal(p.cursor,2);
  p.set('a');
  assert.equal(p.cursor,0);
  assert.deepEqual(p.choices,[null,'b','a']);
  p.undo();
  assert.equal(p.cursor,2);
  assert.deepEqual(p.choices,['a','b',null]);
  p.set('c'); p.set('c'); p.choices[0]='c';
  assert.deepEqual(p.choices,['a','b','c']);
  assert.equal(p.count,3);
  p.clear(); p.clear();
  assert.deepEqual(p.choices,['a','b',null]);
  p.undo();
  assert.equal(p.count,3);
  p.undo(); p.undo(); p.undo(); p.undo();
  assert.equal(p.canUndo,false);
  assert.equal(p.count,0);
});
test('the browser restricts imported pictures to small still PNGs before decoding',()=>{
  const png=readFileSync(join(base,'docs','review.png'));
  const {w,h}=dimensions(png);
  assert.ok(w*h>0);
  for (const bad of [png.subarray(0,36),png.subarray(1),png.subarray(0,png.length-1),Buffer.from('<svg/>')])
    assert.throws(()=>dimensions(bad));
  const wrong=Buffer.from(png);
  wrong.writeUInt32BE(8800,16);
  assert.throws(()=>dimensions(wrong),/8,192/);
  const animated=Buffer.from(png);
  animated.write('acTL',37,'ascii');
  assert.throws(()=>dimensions(animated),/still PNG/);
});
test('scripted pairs include a shared mistake and reproduce the known five-card pack after agreement',async()=>{
  const r=await demo();
  assert.deepEqual(r.withheldAt,[15,21]);
  assert.deepEqual(r.correctedAt,[15,21]);
  assert.equal(r.agreedSha256,sha(read(sample('approved'))));
  assert.equal(r.sharedMistakeAlsoAgrees,true);
  assert.equal(r.edition,JSON.parse(read(join(base,'edition.json'))).sha256);
  assert.equal(r.cards,5);
  assert.equal(r.lookups,2);
});
test('Chrome and Edge review exports rebuild the four-screenshot manual and its prior pack',async()=>{
  const r=await manualDemo();
  assert.deepEqual(r.correctedAt,[15,21]);
  assert.equal(r.agreedSha256,sha(read(join(base,'docs','field-guide.md'))));
  assert.equal(r.cards,4);
  assert.equal(r.links,4);
  assert.equal(r.lookups,2);
  assert.equal(r.edition,JSON.parse(read(join(base,'handoff','review.json'))).pin.sha256);
});
