// A portable review augments the two unmodified Knolo receipt bundles.
// It is not a new Knolo receipt format. A separate editorial check binds the
// local Markdown, observed figures and resulting proposal to those lookups.
import { isDeepStrictEqual as equal } from 'node:util';
import { lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { format, fresh, json, need, scratch, sha, write } from './common.mjs';
import { inspect } from './knolo.mjs';
import { assess } from './report.mjs';
import { proposalProblem } from './links.mjs';

const version='figureproof-review-v1';
const groups=['sheet','desk'], parts=['receipt','verify','cite'];
const limit=2*1024*1024;
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const exact=(obj,keys)=>obj && !Array.isArray(obj) && typeof obj==='object' &&
  equal(Object.keys(obj).sort(),[...keys].sort());
const requiredPolicy={
  version:1, default:'deny',
  rules:['query','read'].map(action=>({effect:'allow',action,principal:'box:reader',kind:'chunk'}))
};

// No candidate prose, local filenames, URLs or proposed text. The approved
// edition still contains the editor's headings, alt text, relative paths and IDs.
export function decisionRecord(r) {
  return {
    submittedSha256:r.sourceSha256,
    proposedSha256:r.candidateSha256??null,
    decision:r.decision,
    guidance:r.guidance.objectId,
    placements:r.findings.map(f=>({
      line:f.line, binding:f.bindingId, observed:f.observed, expected:f.expected,
      flags:f.flags
    })),
    issues:r.issues.map(i=>({issue:i.issue,line:i.line??null})),
    changes:r.edits.map(e=>({
      line:e.line,kind:e.kind??'url',start:e.start,end:e.end,
      fromSha256:sha(e.from),toSha256:sha(e.to),
      sharedLinks:e.sharedLinks??0
    })),
    preserved:r.preserved??null
  };
}

function checkReview(record,pin) {
  need(exact(record,['version','pin','image','queries','comparison']) &&
    record.version===version,'Unexpected review format');
  need(digest(pin)&&exact(record.pin,['sha256','stateRoot'])&&record.pin.sha256===pin,
    'Provide the independently approved image pin');
  need(typeof record.image==='string' && record.image.length>0,'No image supplied');
  const image=Buffer.from(record.image,'base64');
  need(image.toString('base64')===record.image&&sha(image)===pin,'Edition bytes differ from pin');
  need(exact(record.queries,groups),'Expected two named Knolo queries');
  for (const group of groups) {
    const q=record.queries[group];
    need(exact(q,parts),'Incomplete Knolo evidence for '+group);
    const bundle=q.receipt;
    need(bundle?.version==='knolo-receipt-bundle-v1' && bundle.redacted?.caller===true &&
      bundle.receipt && !Object.hasOwn(bundle.receipt,'caller'),'Require caller-redacted Knolo receipts');
    need(equal(bundle.policy,requiredPolicy),'Only the Figureproof reader policy is supported');
    need(bundle.pack?.byteSha256===pin && bundle.pack.stateRoot===record.pin.stateRoot,
      'Query belongs to another edition');
  }
  return image;
}

export function readReview(path,{pin,digest:expected}) {
  const file=lstatSync(path);
  need(file.isFile()&&file.size<=limit,'Expected a regular review file up to 2 MiB');
  const bytes=readFileSync(path);
  need(digest(expected) && sha(bytes)===expected,'Review file differs from the sender digest');
  const record=JSON.parse(bytes.toString('utf8'));
  checkReview(record,pin);
  return record;
}

// All output paths are literal. No directory or filename comes from the review.
// The receiving host supplies the policy. Never accept a remote runtime config.
function materialize(record,dir,pin) {
  const bytes=checkReview(record,pin);
  write(join(dir,'sheet.v5'),bytes);
  write(join(dir,'policy.json'),format(requiredPolicy));
  write(join(dir,'pin.json'),format(record.pin));
  for(const group of groups) for(const part of parts)
    write(join(dir,'evidence',group+'.'+part+'.json'),format(record.queries[group][part]));
}
function clean(home,work) {
  return Promise.resolve().then(work).finally(()=>rmSync(home,{recursive:true,force:true}));
}

// A receiver can check the edition before accepting the guide or its images.
// Never derive an editorial verdict from a packet's own comparison record.
export async function inspectEvidence({file,pin,digest}) {
  const record=readReview(file,{pin,digest});
  const dir=scratch();
  return clean(dir, async()=>{
    materialize(record,dir,pin);
    const {plates,proof,pin:identity}=await inspect(dir,pin);
    return {scope:'receipts-only',candidateChecked:false,pin:identity,digest,plates,proof};
  });
}

export async function makeReview({candidate,pack,pin,output}) {
  need(extname(output)==='.json','Use a new .json output path');
  need(equal(json(join(pack,'policy.json')),requiredPolicy),'Expected the standard reader policy');
  const home=scratch();
  return clean(home,async()=>{
    const evidence=join(home,'queries');
    const lookup=await inspect(pack,pin,evidence);
    const {report,positions}=assess(candidate,lookup);
    const queries={};
    for(const group of groups) {
      queries[group]={};
      for(const part of parts) {
        const path=join(evidence,group+'.'+part+'.json');
        const doc=json(path);
        need(format(doc)===readFileSync(path,'utf8'),'Cannot preserve exact exported evidence');
        queries[group][part]=doc;
      }
    }
    const record={
      version,pin:lookup.pin,image:readFileSync(join(pack,'sheet.v5')).toString('base64'),
      queries,comparison:decisionRecord(positions)
    };
    checkReview(record,pin);
    const body=format(record);
    need(Buffer.byteLength(body)<=limit,'Review larger than 2 MiB');
    // Reopen a detached copy, including a fresh mount and comparison, before publishing.
    const roundTrip=await replay(JSON.parse(body),pin,candidate);
    need(equal(roundTrip.report,report),'Detached copy did not reproduce the same review');
    writeFileSync(output,body,{flag:'wx'});
    return {pin,digest:sha(body),bytes:Buffer.byteLength(body),decision:report.decision,
      sheet:lookup.proof.sheet.receiptId,desk:lookup.proof.desk.receiptId};
  });
}

async function replay(record,pin,candidate,proposal) {
  const home=scratch();
  return clean(home,async()=>{
    materialize(record,home,pin);
    const sheet=await inspect(home,pin); // official CLI verify + cite, fresh MCP search and get
    const {report,positions,copy}=assess(candidate,sheet);
    const current=decisionRecord(positions);
    need(current.submittedSha256===record.comparison?.submittedSha256,
      'The Knolo lookups verified but the submitted Markdown differs');
    need(equal(current,record.comparison),
      'The Knolo lookups verified but local assets or the recorded decision differ');
    if(proposal!==undefined) {
      need(copy!==undefined,'No automatic proposal exists for this review');
      const result=assess(proposal,sheet).report;
      if(result.sourceSha256!==current.proposedSha256 || result.decision!=='match'){
        const reason=result.decision==='match'?proposalProblem(candidate,proposal):'';
        throw Error('The proposal text or its local figures do not match the reviewed change.'+reason);
      }
    }
    return {report,copy,sheet};
  });
}

export async function verifyReview({file,pin,digest,candidate,proposal,saveAs,exportTo,includeLocal=false}) {
  need([proposal,saveAs,exportTo].filter(v=>v!==undefined).length<=1,'Select one verification output');
  const record=readReview(file,{pin,digest});
  const {report,copy,sheet}=await replay(record,pin,candidate,proposal);
  if(includeLocal) {
    need(!proposal&&!saveAs&&!exportTo,'Choose a single output mode');
    return {report,copy,sheet};
  }
  if(saveAs!==undefined) {
    need(copy!==undefined,'No automatic proposal exists for this review');
    need(dirname(resolve(saveAs))===dirname(resolve(candidate))&&extname(saveAs)==='.md',
      'Write a new Markdown file beside the input');
    writeFileSync(saveAs,copy,{flag:'wx'});
  }
  if(exportTo!==undefined)materialize(record,fresh(exportTo),pin);
  return {version,verified:true,pin,digest,
    source:report.sourceSha256,decision:report.decision,
    proposalSha256:report.candidateSha256??null,
    proposalChecked:proposal!==undefined,
    changes:report.edits.map(e=>e.line),
    proof:{...sheet.proof},preserved:report.preserved??null};
}
