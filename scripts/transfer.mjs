import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { base, json, need, scratch } from '../lib/common.mjs';
import { verifyReview } from '../lib/handoff.mjs';

const root=join(base,'handoff');
const home=scratch();
const input=join(base,'docs');
const props={file:join(home,'review.json'),candidate:join(home,'submission.md'),
  ...json(join(root,'example-ids.json'))};
const other=join(home,'suggestion.md');
const fail=async(args,pattern)=>{
  try{await verifyReview(args)}
  catch(error){
    need(pattern.test(error.message),'Unexpected refusal: '+error.message);
    console.log('Expected hold. '+error.message);
    return;
  }
  throw Error('Stale input was accepted');
};
try {
  for (const f of ['control.png','orders.png','review.png','shared-labels.png','submission.md'])
    cpSync(join(input,f),join(home,f));
  cpSync(join(root,'review.json'),props.file);
  need(readdirSync(home).length===6,'Unexpected file in the new receiving directory');
  console.log('Receiver starts with the review, submitted Markdown and four images.');
  const result=await verifyReview({...props,saveAs:other});
  need(result.decision==='relink' && result.preserved.links===4 && result.preserved.definitions===4,
    'Expected a label repair with four ordinary links preserved');
  const check=await verifyReview({...props,proposal:other});
  need(isDeepStrictEqual(check,json(join(root,'verified.json'))),'Replay changed');
  need(readFileSync(other).equals(readFileSync(join(input,'proposed.md'))),'Different proposal');
  console.log('Replayed both Knolo lookups. Verified proposal changes at lines '+check.changes.join(' and ')+'.');
  console.log('All four ordinary links and definitions survived. The submitted prose edit also survived.');
  const near=join(home,'definitions-edited.md');
  cpSync(join(input,'definitions-edited.md'),near);
  await fail({...props,proposal:near},/2 ordinary link destinations changed at L31/);
  const bytes=readFileSync(props.candidate);
  writeFileSync(props.candidate,Buffer.concat([bytes,Buffer.from('One more line.\n')]));
  await fail(props,/submitted Markdown differs/);
  writeFileSync(props.candidate,bytes);
  const a=join(home,'control.png'), b=join(home,'shared-labels.png');
  const x=readFileSync(a), y=readFileSync(b);
  writeFileSync(a,y);
  writeFileSync(b,x);
  await fail(props,/local assets or the recorded decision differ/);
  console.log('The same two receipt bundles verified before each local refusal.');
} finally {
  rmSync(home,{recursive:true,force:true});
}
