// Exhaustive paired comparison on two fixed documents. The intervention is
// the site of each edit. Captions, prose, diagram bytes and link text stay put.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { base, format, json, need, sha } from '../lib/common.mjs';
import { parseGuide, readAsset, markdown } from '../lib/read.mjs';
import { compare, preview } from '../lib/compare.mjs';
import { compareLinks } from '../lib/links.mjs';
import { verifyReview } from '../lib/handoff.mjs';
import { permutations } from '../lib/permutations.mjs';

const plans=[
  {name:'tram',folder:'sample',submitted:'references-swapped.md',good:'references-approved.md',
    file:'tram.json',ids:'tram-ids.json'},
  {name:'manual',folder:'docs',submitted:'submission.md',good:'proposed.md',
    file:'review.json',ids:'example-ids.json'}
];

async function experiment(plan) {
  const root=join(base,plan.folder);
  const file=join(base,'handoff',plan.file),ids=json(join(base,'handoff',plan.ids));
  const candidate=join(root,plan.submitted);
  const {sheet,copy}=await verifyReview({file,...ids,candidate,includeLocal:true});
  const source=markdown(join(root,plan.good));
  need(copy===source,'Reviewed repair differs from source');
  const parse=s=>parseGuide(s,url=>readAsset(root,url));
  const reference=parse(source);
  const items=reference.items, n=items.length;
  const names=items.map(x=>x.reference.label), byName=new Map(names.map((s,i)=>[s,i]));
  need(n===sheet.plates.length && n===byName.size && reference.linksInOrder.length===n &&
    items.every(x=>x.reference.otherLinks===1),'Use one download per shared definition in this trial');
  need(compare(reference,sheet.plates).decision==='match','Bad starting placement');
  const histogram=Array.from({length:n+1},()=>0),cases=[];
  let restored=0, altered=0, redirected=0, kept=0;
  const placements=items.map((_,i)=>i);
  for(const order of permutations(placements)){
    let k=0;
    const submitted=source.replace(/^(!\[.*\])\[[\w-]+\]$/gm,
      (_,prefix)=>prefix+'['+names[order[k++]]+']');
    need(k===n,'Unexpected layout');
    const original=parse(submitted);
    const displaced=order.filter((v,i)=>v!==i).length;
    histogram[displaced]++;
    const r=compare(original,sheet.plates);
    need(r.bagMatches && r.readable===n && r.edits.length===displaced &&
      r.decision===(displaced?'relink':'match'),'Placement check differed from permutation');
    const safe=displaced?preview(submitted,r):submitted;
    const fixed=parse(safe);
    need(safe===source && compare(fixed,sheet.plates).decision==='match' &&
      equal(fixed.records,original.records),'Edited labels changed other content');
    const preserved=compareLinks(original,fixed);
    need(preserved?.length===n && preserved.every(x=>!x.moved),'Changed a download');
    kept+=preserved.length;
    if(displaced)restored++;

    // Give the alternative an oracle. It always knows the correct destination
    // for each illustration. It edits the shared definitions, never the labels.
    let definitions=0;
    const other=submitted.replace(/^\[([\w-]+)\]: (\S+)$/gm,(_,id)=>{
      definitions++;
      const slot=order.indexOf(byName.get(id));
      return '['+id+']: '+items[slot].url;
    });
    const rewritten=parse(other);
    need(definitions===n && compare(rewritten,sheet.plates).decision==='match',
      'Alternative did not restore the same figures');
    const links=compareLinks(original,rewritten);
    need(links?.length===n,'Link structure drift');
    const moved=links.filter(x=>x.moved).length;
    need(moved===displaced,'Unexpected number of changed downloads');
    if(moved)altered++;
    redirected+=moved;
    cases.push({order:order.map(i=>i+1).join(''),submitted:sha(submitted),alternative:sha(other),moved});
  }
  const expected=placements.reduce((a,i)=>a*(i+1),1);
  need(cases.length===expected&&new Set(cases.map(c=>c.submitted)).size===expected &&
    restored===expected-1&&altered===restored,'Incomplete coverage');
  return {name:plan.name,pin:sheet.pin,review:ids.digest,
    receipts:[sheet.proof.sheet.receiptId,sheet.proof.desk.receiptId],
    figures:n,orders:cases.length,histogram,alreadyCorrect:histogram[0],
    labels:{exactRestorations:restored,linksExamined:kept,redirected:0},
    definitions:{allFiguresMatch:cases.length,ordersWithRedirects:altered,redirected},
    caseListSha256:sha(format(cases))};
}

const rows=[];
for(const plan of plans)rows.push(await experiment(plan));
const output=format({version:'figureproof-comparison-v1',rows});
if(process.argv[2]==='--json')process.stdout.write(output);
else {
  need(process.argv.length===2,'Use --json to print the measured summary');
  need(readFileSync(join(base,'handoff','comparison.json'),'utf8')===output,'Measured summary changed');
  for(const r of rows){
    console.log(r.name+'  '+r.orders+' orders, '+r.alreadyCorrect+' already correct, '+
      r.labels.exactRestorations+' exact restorations');
    console.log('  Label edits redirected 0 downloads. Definition edits redirected '+r.definitions.redirected+
      ' of '+r.labels.linksExamined+' across the same orders.');
    console.log('  Both methods restored all '+r.figures+' figures in every order.');
  }
  console.log('Both local Knolo editions and all four recorded lookups verified.');
  console.log('These totals count link occurrences in two constructed permutation sets.');
}
