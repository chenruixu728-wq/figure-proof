import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { base, sha } from '../lib/common.mjs';
import { markdown, parseGuide, readAsset } from '../lib/read.mjs';
import { compare, preview, rowsOf } from '../lib/compare.mjs';
import { permutations } from '../lib/permutations.mjs';

const root=join(base,'sample');
const good=markdown(join(root,'references-approved.md'));
const sent=markdown(join(root,'references-swapped.md'));
const inline=markdown(join(root,'approved.md'));
const read=url=>readAsset(root,url);
const plates=rowsOf(parseGuide(inline, read));
const inspect=source=>compare(parseGuide(source,read),plates);
function held(source) {
  const result=inspect(source);
  assert.equal(result.decision,'review');
  assert.deepEqual(result.edits,[]);
}
// Read an independent consumer of these definitions: the guide's five text links.
// A definition-level repair can fix every figure but silently corrupt two downloads.
function downloads(source) {
  const defs=new Map(), links=[];
  const walk=n=>{
    if(n.type==='definition'&&!defs.has(n.identifier))defs.set(n.identifier,n.url);
    if(n.type==='linkReference')links.push(n.identifier);
    for(const c of n.children??[])walk(c);
  };
  walk(fromMarkdown(source));
  return links.map(id=>defs.get(id));
}
test('editing the definitions is a real false pass for a figure-only check',()=>{
  const tempting=sent.replace('[transfer]: art/exchange.svg','[transfer]: art/viaduct.svg')
    .replace('[bridge]: art/viaduct.svg','[bridge]: art/exchange.svg');
  assert.equal(inspect(tempting).decision,'match');
  assert.equal(downloads(tempting).filter((v,i)=>v!==downloads(good)[i]).length,2);
  const report=inspect(sent);
  assert.equal(report.decision,'relink');
  assert.deepEqual(report.edits.map(e=>[e.line,e.kind,e.from,e.to]),[
    [15,'label','bridge','transfer'],[21,'label','transfer','bridge']]);
  assert.deepEqual(report.edits.map(e=>[e.fromDefinition,e.toDefinition,e.sharedLinks]),
    [[41,40,1],[40,41,1]]);
  const fixed=preview(sent,report);
  assert.equal(fixed,good);
  assert.deepEqual(downloads(fixed),downloads(sent));
  assert.equal(inspect(fixed).decision,'match');
});
test('all 120 full-reference orders preserve all five non-image links and original bytes',()=>{
  let n=0, changes=0;
  const labels=['bay','transfer','bridge','walk','end'];
  const unchanged=downloads(good);
  for(const order of permutations([0,1,2,3,4])){
    let i=0;
    const source=good.replace(/^(!\[.*\])\[[a-z]+\]$/gm,(_,prefix)=>prefix+'['+labels[order[i++]]+']');
    assert.equal(i,5);
    const r=inspect(source);
    const moved=order.filter((x,i)=>x!==i).length;
    assert.equal(r.decision,moved?'relink':'match');
    assert.equal(r.edits.length,moved);
    assert(r.edits.every(e=>e.kind==='label'&&e.sharedLinks===1));
    const fixed=moved?preview(source,r):source;
    assert.equal(fixed,good);
    assert.deepEqual(downloads(fixed),unchanged);
    assert.equal(inspect(fixed).decision,'match');
    n++;changes+=moved;
  }
  assert.equal(n,120);assert.equal(changes,480);
});
test('BOM, non-ASCII label, actual case, text and CRLF stay intact',()=>{
  const adapt=s=>'\uFEFF'+s.replaceAll('[transfer]','[换乘]').replaceAll('[bridge]','[Cross-2]')
    .replace('[Cross-2]:','[CROSS-2]:').replace('A pocket','🚋 A pocket').replaceAll('\n','\r\n');
  const after=preview(adapt(sent),inspect(adapt(sent)));
  assert.equal(after,adapt(good));
  assert.equal(inspect(after).decision,'match');
});
test('a duplicate or titled definition cannot participate in a proposed rewrite',()=>{
  held(sent+'\n[TRANSFER]: art/viaduct.svg\n');
  held(sent.replace('[bridge]: art/viaduct.svg','[bridge]: art/viaduct.svg "Bridge image"'));
  held(sent.replaceAll('[bridge]','[cross over]'));
  held(sent.replaceAll('[transfer]','[tr&amp;]'));
});
test('keep shortcuts, collapsed references, unsupported conversions and altered captions manual',()=>{
  const alt=plates[1].alt;
  for(const tail of ['', '[]']){
    held(sent.replace(']['+'bridge]',']'+tail)+'\n['+alt+']: art/viaduct.svg\n');
  }
  held(sent.replace('][bridge]','](art/viaduct.svg)'));
  held(sent.replace('shared white','tiny white'));
  held(sent.replace('][bridge]','][missing-label]'));
});
test('an ambiguous or overlapping edit plan is rejected, even before re-reading files',()=>{
  const report=inspect(sent);
  const first=report.edits[0];
  assert.throws(()=>preview(sent,{...report,edits:[first,first]}),/overlap/);
  assert.throws(()=>preview(sent,{...report,edits:[{...first,start:-1}]}),/range/);
  assert.throws(()=>preview(sent,{...report,edits:[{...first,to:'a] [b'}]}),/replacement/);
  assert.throws(()=>preview(sent+'\n',report),/Source changed/);
});
test('a second independent inline cycle can be repaired alongside a reference cycle',()=>{
  const mix=sent.replace('][bay]','](art/terminal.svg)').replace('][end]','](art/quay.svg)');
  const r=inspect(mix);
  assert.equal(r.decision,'relink');
  assert.equal(r.edits.filter(e=>e.kind==='label').length,2);
  assert.equal(r.edits.length,4);
  const fixed=preview(mix,r);
  assert.equal(inspect(fixed).decision,'match');
  assert.deepEqual(downloads(fixed),downloads(good));
  assert.equal(sha(fixed.split('## Download')[1]),sha(good.split('## Download')[1]));
});
