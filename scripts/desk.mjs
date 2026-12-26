import { join } from 'node:path';
import { base, json } from '../lib/common.mjs';
import { prepareDesk, renderDesk } from '../lib/desk.mjs';

const root=join(base,'handoff');
const plan=[
  {name:'tram',file:join(root,'tram.json'),...json(join(root,'tram-ids.json')),
    candidate:join(base,'sample','references-swapped.md'),
    variants:['references-approved.md','definitions-edited.md'].map(f=>join(base,'sample',f))},
  {name:'manual',file:join(root,'review.json'),...json(join(root,'example-ids.json')),
    candidate:join(base,'docs','submission.md'),
    variants:['proposed.md','definitions-edited.md'].map(f=>join(base,'docs',f))},
];
const entries=[];
for(const task of plan)entries.push(await prepareDesk(task));
renderDesk(entries,join(base,'handoff.html'),{replaceSample:true});
console.log('Replayed two pinned editions and four Knolo lookups. Wrote handoff.html.');
