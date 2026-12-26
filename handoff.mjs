#!/usr/bin/env node
import { join } from 'node:path';
import { base, format, json, need } from './lib/common.mjs';
import { makeReview, verifyReview } from './lib/handoff.mjs';

const usage=`node handoff.mjs create submitted.md --out NEW.json [--pack DIR --pin SHA256]
node handoff.mjs verify submitted.md --review FILE.json --pin SHA256 --digest SHA256
     [--save NEW.md | --proposal RECEIVED.md | --unpack NEW_DIR]

A review contains the approved V5 image, two caller-redacted Knolo receipts,
and a record of the comparison. Keep private editions private.
Get --pin from the approver and --digest from the review sender.
Success means the review reproduced. Read "decision" for the guide's status.
To gate publication use --proposal, or use figure.mjs check on a matching file.`;

async function main([mode,candidate,...args]) {
  if(!mode||mode==='--help'){console.log(usage);return}
  need(['create','verify'].includes(mode)&&candidate&&/\.md$/i.test(candidate),usage);
  const keys=mode==='create'?['out','pack','pin']:['review','pin','digest','save','proposal','unpack'];
  const opts=new Map();
  while(args.length){
    const flag=args.shift(),value=args.shift(),k=flag.slice(2);
    need(flag.startsWith('--')&&keys.includes(k)&&!opts.has(k)&&value&&!value.startsWith('--'),usage);
    opts.set(k,value);
  }
  const get=key=>opts.get(key);
  let result;
  if(mode==='create'){
    need(get('out')&&opts.has('pack')===opts.has('pin'),usage);
    result=await makeReview({candidate,output:get('out'),pack:get('pack')??join(base,'pack'),
      pin:get('pin')??json(join(base,'edition.json')).sha256});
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
