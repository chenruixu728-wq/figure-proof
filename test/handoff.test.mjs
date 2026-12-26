import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { base, format, json, scratch, sha } from '../lib/common.mjs';
import { readReview, makeReview, verifyReview } from '../lib/handoff.mjs';
import { freeze } from '../scripts/build.mjs';
import { compareLinks, contrast } from '../lib/links.mjs';
import { loadGuide, parseGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';

const docs=join(base,'docs');
const fixture=join(base,'handoff');
const ids=json(join(fixture,'example-ids.json'));
const file=join(fixture,'review.json');
const record=readReview(file,ids);
const expected=json(join(fixture,'verified.json'));
const input=join(docs,'submission.md');
const images=['review.png','shared-labels.png','control.png','orders.png'];
const candidateArgs={file,candidate:input,...ids};

function temp(t) {
  const dir=scratch();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function receive(t) {
  const dir=join(temp(t),'共享 review');
  mkdirSync(dir);
  for(const name of [...images,'submission.md'])cpSync(join(docs,name),join(dir,name));
  const portable=join(dir,'review.json');
  cpSync(file,portable);
  return {dir,props:{file:portable,candidate:join(dir,'submission.md'),...ids}};
}
function mutate(t,change) {
  const copy=structuredClone(record);
  change(copy);
  const serialized=format(copy);
  const altered=join(temp(t),'other.json');
  writeFileSync(altered,serialized);
  // Test deeper consistency even if a different file was deliberately designated.
  return {...candidateArgs,file:altered,digest:sha(serialized)};
}

test('rebuild the second V5 directly from the illustrated manual',async t=>{
  const pack=join(temp(t),'source');
  const result=await freeze(join(docs,'field-guide.md'),pack);
  assert.deepEqual(result.pin,record.pin);
  assert.deepEqual(readFileSync(join(pack,'sheet.v5')),Buffer.from(record.image,'base64'));
  assert.equal(result.plates.length,4);
  const stage=join(temp(t),'new.json');
  const emitted=await makeReview({candidate:input,pack,pin:result.pin.sha256,output:stage});
  const other=readReview(stage,emitted);
  assert.deepEqual(other.comparison,record.comparison);
  for(const k of ['sheet','desk']){
    assert.equal(other.queries[k].receipt.receipt.queryResult.resultRoot,
      record.queries[k].receipt.receipt.queryResult.resultRoot);
  }
});
test('a receiving directory with just a review, the submission and four images can reproduce the correction',async t=>{
  const {dir,props}=receive(t);
  assert.equal(readdirSync(dir).length,6);
  const output=join(dir,'ready.md');
  const task=await verifyReview({...props,saveAs:output});
  assert.equal(task.decision,'relink');
  assert.equal(task.proposalChecked,false);
  assert.deepEqual(task.changes,[15,21]);
  assert.equal(task.preserved.links,4);
  assert.equal(task.preserved.definitions,4);
  assert.deepEqual(readFileSync(output),readFileSync(join(docs,'proposed.md')));
  assert.notDeepEqual(readFileSync(output),readFileSync(join(docs,'field-guide.md')));
  assert.deepEqual(await verifyReview({...props,proposal:output}),expected);
  assert.deepEqual(readFileSync(props.candidate),readFileSync(input));
  assert.deepEqual(readdirSync(dir).sort(),[...images,'submission.md','ready.md','review.json'].sort());
});
test('valid lookup receipts cannot approve a change to the candidate prose',async t=>{
  const {dir,props}=receive(t);
  writeFileSync(props.candidate,readFileSync(input,'utf8')+'\nOne more line.\n');
  const saveAs=join(dir,'proposed.md');
  await assert.rejects(verifyReview({...props,saveAs}),/lookups verified but the submitted Markdown differs/);
  assert.equal(existsSync(saveAs),false);
});
test('identical Markdown with different local image bytes fails after both lookups succeed',async t=>{
  const {dir,props}=receive(t);
  cpSync(join(dir,'control.png'),join(dir,'shared-labels.png'));
  await assert.rejects(verifyReview(props),/lookups verified but local assets/);
});
test('the requested proposal must match the exact repair and resolve its own assets',async t=>{
  const {dir,props}=receive(t);
  const wrongCopy=join(docs,'field-guide.md'); // figures match, but a prose change would be lost
  await assert.rejects(verifyReview({...props,proposal:wrongCopy}),/proposal text or its local figures/);
  const isolated=join(dir,'elsewhere');
  mkdirSync(isolated);
  const other=join(isolated,'draft.md');
  cpSync(join(docs,'proposed.md'),other);
  await assert.rejects(verifyReview({...props,proposal:other}),/proposal text or its local figures/);
});
test('require two external checks, reject missing or changed review details',async t=>{
  assert.throws(()=>readReview(file,{...ids,digest:undefined}),/sender digest/);
  assert.throws(()=>readReview(file,{...ids,pin:undefined}),/approved image pin/);
  assert.throws(()=>readReview(file,{...ids,pin:json(join(base,'edition.json')).sha256}),/approved image pin/);
  for(const [change,regex] of [
    [r=>{delete r.queries.sheet.cite},/Incomplete/],
    [r=>{r.image='abc'},/Edition bytes/],
    [r=>{r.queries.desk.receipt.redacted.caller=false},/caller-redacted/],
    [r=>{r.queries.sheet.receipt.policy.default='allow'},/reader policy/],
    [r=>{r.queries.extra={}},/two named/]
  ])await assert.rejects(verifyReview(mutate(t,change)),regex);
});
test('a plausible-looking verdict swapped alongside authentic receipts fails the local recomputation',async t=>{
  const inconsistent=mutate(t,r=>{r.comparison.decision='match';r.comparison.changes=[]});
  await assert.rejects(verifyReview(inconsistent),/recorded decision differ/);
});
test('a stale CLI citation and exchanged query roles are not interchangeable evidence',async t=>{
  const swapped=mutate(t,r=>{[r.queries.sheet,r.queries.desk]=[r.queries.desk,r.queries.sheet]});
  await assert.rejects(verifyReview(swapped),/Unexpected result for sheet/);
  const stale=mutate(t,r=>{r.queries.desk.cite.bundleSha256='incorrect'});
  await assert.rejects(verifyReview(stale),/Saved cite output differs/);
});
test('unpacking recovers byte-exact native CLI bundles and refuses to reuse an output directory',async t=>{
  const dir=join(temp(t),'native');
  await verifyReview({...candidateArgs,exportTo:dir});
  for(const k of ['sheet','desk']){
    const bytes=readFileSync(join(dir,'evidence',k+'.receipt.json'));
    assert.equal('sha256-'+sha(bytes),record.queries[k].cite.bundleSha256);
  }
  assert.equal(sha(readFileSync(join(dir,'sheet.v5'))),ids.pin);
  await assert.rejects(verifyReview({...candidateArgs,exportTo:dir}),{code:'EEXIST'});
});
test('no received prose, new captions or absolute paths are copied into a review file',async t=>{
  const root=temp(t);
  const src=join(root,'draft.md');
  const suspect='UNPUBLISHED_SENTENCE_126';
  writeFileSync(src,'# '+suspect+'\n\n## '+suspect+' title\n\n!['+suspect+']('+suspect+'.png)\n');
  const destination=join(root,'record.json');
  const made=await makeReview({candidate:src,pack:join(base,'pack'),
    pin:json(join(base,'edition.json')).sha256,output:destination});
  const body=readFileSync(destination,'utf8');
  assert(!body.includes(suspect));
  assert(!body.includes(root));
  const unpacked=readReview(destination,made);
  assert.equal(unpacked.comparison.decision,'review');
  assert(!Buffer.from(unpacked.image,'base64').includes(suspect));
  const opt={file:destination,candidate:src,pin:made.pin,digest:made.digest};
  assert.equal((await verifyReview(opt)).decision,'review');
  await assert.rejects(verifyReview({...opt,saveAs:join(root,'proposal.md')}),/No automatic proposal/);
});
test('proposal export never replaces existing text or writes into another folder',async t=>{
  const {dir,props}=receive(t);
  const existing=join(dir,'existing.md');
  writeFileSync(existing,'keep');
  await assert.rejects(verifyReview({...props,saveAs:existing}),{code:'EEXIST'});
  assert.equal(readFileSync(existing,'utf8'),'keep');
  await assert.rejects(verifyReview({...props,saveAs:join(temp(t),'other.md')}),/beside the input/);
});
test('CLI requires an explicit pin and sender digest, rejects a second output flag',t=>{
  const {dir,props}=receive(t);
  const cli=(...args)=>spawnSync(process.execPath,[join(base,'handoff.mjs'),'verify',props.candidate,
    '--review',props.file,'--pin',props.pin,...args],{cwd:dir,encoding:'utf8',timeout:30000});
  assert.equal(cli().status,2);
  assert.equal(cli('--digest',props.digest,'--unpack','new','--save','copy.md').status,2);
  const ok=cli('--digest',props.digest);
  assert.equal(ok.status,0,ok.stderr);
  assert.equal(JSON.parse(ok.stdout).verified,true);
});

test('two apparent fixes pass the figure test but only one preserves every download',async()=>{
  for(const [folder,negative,source,good,approved,entry,check,place,links] of [
    ['sample','definitions-edited.md','references-swapped.md','references-approved.md','approved.md',
      'tram.json','tram-ids.json',37,5],
    ['docs','definitions-edited.md','submission.md','proposed.md','field-guide.md',
      'review.json','example-ids.json',31,4]
  ]){
    const path=name=>join(base,folder,name);
    const plates=rowsOf(loadGuide(path(approved)));
    const comparison=contrast(path(source),path(good),path(negative),{plates});
    assert.equal(comparison.links.length,links);
    const changed=comparison.links.filter(x=>x.moved);
    assert.deepEqual(changed.map(x=>x.line),[place,place]);
    assert.equal(changed[0].before,changed[1].after);
    assert.equal(changed[1].before,changed[0].after);
    const props={file:join(fixture,entry),candidate:path(source),...json(join(fixture,check))};
    const exact=await verifyReview({...props,proposal:path(good)});
    assert.equal(exact.proposalChecked,true);
    assert.equal(exact.proposalSha256,comparison.proposal);
    await assert.rejects(verifyReview({...props,proposal:path(negative)}),
      new RegExp('Figures match, but 2 ordinary link destinations changed at L'+place));
  }
});

test('no guessed correspondence when ordinary links were added or reordered',()=>{
  const g=text=>parseGuide('## Example\n'+text,()=>({}));
  const original=g('[A](a) [B](b)');
  assert.equal(compareLinks(original,g('[B](b) [A](a)')),null);
  assert.equal(compareLinks(original,g('[A](a)')),null);
  assert.equal(compareLinks(original,g('[A](a) [B][two]\n\n[two]: b')),null);
  const changed=compareLinks(original,g('[A](b) [B](b)'));
  assert.deepEqual(changed.map(x=>x.moved),[true,false]);
});
