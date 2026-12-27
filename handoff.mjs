#!/usr/bin/env node
import { prepareDesk, renderDesk } from './lib/desk.mjs';
import { join } from 'node:path';
import { base, format, json, need } from './lib/common.mjs';
import { makeReview, verifyReview, inspectEvidence } from './lib/handoff.mjs';

const usage=`node handoff.mjs evidence FILE.json --pin SHA256 --digest SHA256
node handoff.mjs create submitted.md --out NEW.json [--pack DIR --pin SHA256]
node handoff.mjs desk submitted.md --review FILE.json --pin SHA256 --digest SHA256 --html NEW.html
node handoff.mjs verify submitted.md --review FILE.json --pin SHA256 --digest SHA256
     [--save NEW.md | --proposal RECEIVED.md | --unpack NEW_DIR]

The evidence command checks the two lookups only. It cannot approve a draft.
A review contains the approved V5 image, two caller-redacted Knolo receipts,
and a record of the comparison. Keep private editions private.
The desk contains both full Markdown files, image previews and the review.
Get --pin from the approver and --digest from the review sender.
Success means the review reproduced. Read "decision" for the guide's status.
To gate publication use --proposal, or use figure.mjs check on a matching file.`;

async function main([mode,candidate,...args]) {
  if(!mode||mode==='--help'){console.log(usage);return}
  need(candidate && (mode==='evidence' ? /\.json$/i.test(candidate) :
    ['create','verify','desk'].includes(mode) && /\.md$/i.test(candidate)),usage);
  const keys=mode==='evidence'?['pin','digest']:
    mode==='create'?['out','pack','pin']:
    mode==='desk'?['review','pin','digest','html']:['review','pin','digest','save','proposal','unpack'];
  const opts=new Map();
  while(args.length){
    const flag=args.shift(),value=args.shift(),k=flag.slice(2);
    need(flag.startsWith('--')&&keys.includes(k)&&!opts.has(k)&&value&&!value.startsWith('--'),usage);
    opts.set(k,value);
  }
  const get=key=>opts.get(key);
  let result;
  if(mode==='evidence'){
    need(get('pin')&&get('digest'),usage);
    result=await inspectEvidence({file:candidate,pin:get('pin'),digest:get('digest')});
  }else if(mode==='create'){
    need(get('out')&&opts.has('pack')===opts.has('pin'),usage);
    result=await makeReview({candidate,output:get('out'),pack:get('pack')??join(base,'pack'),
      pin:get('pin')??json(join(base,'edition.json')).sha256});
  }else if(mode==='desk'){
    need(get('review')&&get('pin')&&get('digest')&&get('html'),usage);
    const view=await prepareDesk({file:get('review'),pin:get('pin'),digest:get('digest'),candidate});
    renderDesk([view],get('html'));
    result={verified:true,localDesk:true,edits:view.decisions.length};
  }else{
    need(get('review')&&get('pin')&&get('digest'),usage);
    result=await verifyReview({candidate,file:get('review'),pin:get('pin'),digest:get('digest'),
      saveAs:get('save'),proposal:get('proposal'),exportTo:get('unpack')});
  }
  console.log(format(result).trimEnd());
}

main(process.argv.slice(2)).catch(error=>{
  console.error('Figureproof review: '+error.message);
  process.exitCode=2;
});
