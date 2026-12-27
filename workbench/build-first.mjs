// Assemble the offline first-edition exercise. Only our five checked drawings are embedded.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { base, json, need, sha } from '../lib/common.mjs';
import { inspect } from '../lib/knolo.mjs';
import { loadGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';
import { demo } from '../first/check.mjs';
import { browserEntry } from './bundle.mjs';

const { script, credits } = await browserEntry('../first/app.mjs');
const read = name => readFileSync(join(base, name), 'utf8');
const pin = json(join(base, 'edition.json'));
const { pin:verified, plates } = await inspect(join(base, 'pack'), pin.sha256);
const trial = await demo();
const source = loadGuide(join(base, 'sample/approved.md'));
need(same(verified, pin) && same(rowsOf(source), plates.map(({objectId, ...p})=>p)),
  'Sample and retrieved edition disagree');
need(trial.edition === pin.sha256 && trial.agreedSha256 === sha(source.source),
  'First edition replay disagrees with the reference');
const pictures = {};
for (const card of plates) {
  const bytes = readFileSync(join(base, 'sample', card.url));
  need(sha(bytes) === card.sha256, 'Unexpected drawing');
  pictures[card.url] = { bytes:bytes.toString('base64'), digest:card.sha256, label:card.alt };
}
const records = {};
for (const name of ['editor','second','unchanged','both-wrong']) {
  records[name] = read('first/example/' + name + '.json');
}
const sample = { draft:read('sample/swapped.md'), pictures, trial, records };
const raw = JSON.stringify(sample).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
const notices = credits.join('\n\n----\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const html = read('first/frame.html').replace('@@STYLE@@',()=>read('first/style.css'))
  .replace('@@DATA@@',()=>raw).replace('@@CODE@@',()=>script).replace('@@NOTICES@@',()=>notices);
need(!/@@(?:STYLE|DATA|NOTICES|CODE)@@|[a-z]:\\(?:Users|Windows)\\/i.test(html),'Unexpected output');
const file = join(base, 'first', 'index.html');
if (process.argv.includes('--check')) need(readFileSync(file,'utf8') === html, 'Rebuild differs from first/index.html');
else writeFileSync(file, html);
console.log('First edition. Verified', trial.cards, 'cards,', trial.lookups, 'receipt bundles and', credits.length, 'notices.');
console.log('Browser file SHA-256',sha(html));
