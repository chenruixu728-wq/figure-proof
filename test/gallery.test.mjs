import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { base, format, scratch, sha } from '../lib/common.mjs';
import { compare, preview, rowsOf } from '../lib/compare.mjs';
import { parseGuide } from '../lib/read.mjs';
import { permutations } from '../lib/permutations.mjs';
import { readReview, inspectEvidence } from '../lib/handoff.mjs';
import { assess, localSheet, readGuide } from '../workbench/engine.mjs';
import { input, recorded } from '../gallery/check.mjs';

const names=['a','b','c'], captions=['Desk', 'Inbox', 'Archive'];
const bit = n=>'fig-'+n;
const fake = name=>({sha256:sha(bit(name[0]))});
const files = new Map(names.map(n=>[n+'.png',new Blob([bit(n)])]));
const md=(order=names)=>['# Workshop','## Setup','### First step',
  '!['+captions[0]+']('+order[0]+'.png)','!['+captions[1]+']('+order[1]+'.png)',
  '','### Second step','!['+captions[2]+']('+order[2]+'.png)','[Download](a.png)',''].join('\r\n');
const parse=source=>parseGuide(source,fake);
const plates=rowsOf(parse(md()));
const hold=src=>{
  const r=compare(parse(src),plates);
  assert.equal(r.decision,'review');
  assert.deepEqual(r.edits,[]);
};

test('a shared section is ordered and every figure permutation agrees in CLI and browser',async()=>{
  const exact='\uFEFF'+md();
  const sheet=localSheet(await readGuide(exact,files));
  assert.deepEqual(sheet.plates,plates);
  let repairs=0;
  for (const order of permutations(names)) {
    const candidate='\uFEFF'+md(order);
    const r=compare(parse(candidate),plates);
    const ui=await assess(sheet,await readGuide(candidate,files));
    assert.deepEqual(ui.report,r);
    if (candidate===exact) assert.equal(r.decision,'match');
    else {
      assert.equal(r.decision,'relink');
      assert.equal(preview(candidate,r),exact);
      assert.equal(ui.proposal,exact);
      assert.equal(r.edits.length,order.filter((n,i)=>n!==names[i]).length);
      repairs++;
    }
  }
  assert.equal(repairs,5);
});
test('two galleries can move as intact units and keep exact reference labels',()=>{
  const block = i => '## Chapter '+i+'\n\n![In][a'+i+']\n![Out][b'+i+']\n\n';
  const defs=[1,2].map(i=>'[a'+i+']: '+i+'a.png\n[b'+i+']: '+i+'b.png\n').join('');
  const get=s=>parseGuide(s,url=>({sha256:sha(url)}));
  const expected=rowsOf(get(block(1)+block(2)+defs));
  const correct=block(2)+block(1)+defs;
  const candidate=correct.replace('In][a1]','In][b1]').replace('Out][b1]','Out][a1]');
  assert.equal(compare(get(correct),expected).decision,'match');
  const report=compare(get(candidate),expected);
  assert.equal(report.decision,'relink');
  assert.equal(preview(candidate,report),correct);
  assert.deepEqual(report.edits.map(e=>e.kind),['label','label']);
});
test('caption and image moving together or a changed count never triggers a relink',()=>{
  const lines=md().split('\r\n');
  [lines[3],lines[4]]=[lines[4],lines[3]];
  hold(lines.join('\r\n'));
  hold(md().replace('![Inbox](b.png)',''));
  hold(md()+'![Extra](d.png)\n');
  hold(md(['b','c','a']).replace('Archive','Old files'));
});
test('ambiguous galleries never become a reference, even after spacing or case changes',()=>{
  for (const other of ['', 'Desk', '  DESK ', 'Ｄｅｓｋ']) {
    const src=md().replace('Inbox',other);
    assert.throws(()=>rowsOf(parse(src)),/gallery-caption/);
    hold(src);
  }
  const sameLine=md().replace('png)\r\n![Inbox]', 'png) ![Inbox]');
  assert.throws(()=>rowsOf(parse(sameLine)),/gallery-line/);
  hold(sameLine);
});
test('a literal numbered heading cannot impersonate a slot in a gallery',()=>{
  const lines=md().split('\r\n');
  const src=[3,4,7].map((l,i)=>'## Setup [figure '+(i+1)+'/3]\n'+lines[l]).join('\n');
  assert.throws(()=>rowsOf(parse(src)),/reserved-heading/);
  hold(src);
});
test('the public case has three distinct bindings retrieved from its two original receipts',async()=>{
  const {rows,sheet}=await recorded();
  assert.deepEqual(rows.map(r=>r.line),[60,61,72]);
  assert.deepEqual([sheet.proof.sheet.count,sheet.proof.desk.count],[4,3]);
  assert.equal(new Set(rows.map(r=>r.binding)).size,3);
  assert.deepEqual(rows.map(r=>r.observed).sort(), rows.map(r=>r.expected).sort());
  assert(rows.every(r=>r.observed!==r.expected));
  assert.equal(sheet.candidateChecked,false);
  assert(!('decision' in sheet));
});
test('a changed verdict can never turn an evidence check into a release decision',async t=>{
  const dir=scratch();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const record=readReview(input.file,input);
  record.comparison={decision:'match',extra:'invented by a sender'};
  const file=join(dir,'partial.json');
  const body=format(record);writeFileSync(file,body);
  await assert.rejects(inspectEvidence({...input,file}),/sender digest/);
  const evidence=await inspectEvidence({...input,file,digest:sha(body)});
  assert.deepEqual(Object.keys(evidence).sort(),['candidateChecked','digest','pin','plates','proof','scope']);
  assert.equal(evidence.scope,'receipts-only');
  assert.equal(evidence.candidateChecked,false);
  assert(!JSON.stringify(evidence).includes('invented by a sender'));
});
test('command accepts a review without the approved guide, refuses a wrong pin and foreign outputs',()=>{
  const cli=(...args)=>execFileSync(process.execPath,[join(base,'handoff.mjs'),'evidence',input.file,
    ...args],{encoding:'utf8',windowsHide:true,stdio:'pipe'});
  const options=['--pin',input.pin,'--digest',input.digest];
  const result=JSON.parse(cli(...options));
  assert.equal(result.candidateChecked,false);
  assert.equal(result.plates.length,3);
  assert.throws(()=>cli('--pin','a'.repeat(64),'--digest',input.digest),/independently approved/);
  assert.throws(()=>cli(...options,'--save','preview.md'),/evidence FILE/);
  assert.equal(sha(readFileSync(input.file)),input.digest);
});
