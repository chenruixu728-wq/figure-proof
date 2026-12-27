// Release build. The CLI and the evaluator never need this optional bundler.
import { browserEntry } from './bundle.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { inspect } from '../lib/knolo.mjs';
import { need, sha, json } from '../lib/common.mjs';
import { rowsOf } from '../lib/compare.mjs';
import { loadGuide } from '../lib/read.mjs';

const here = dirname(fileURLToPath(import.meta.url)), base = dirname(here);
const file = name => readFileSync(join(base, name));
const text = name => file(name).toString('utf8');
const escaped = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const {script, credits, deps}=await browserEntry('interface.mjs');
const pin=json(join(base,'edition.json'));
const {plates,proof,pin:verified}=await inspect(join(base,'pack'),pin.sha256);
need(equal(verified,pin),'Unexpected sample version');
const source=loadGuide(join(base,'sample/references-approved.md'));
need(equal(rowsOf(source),plates.map(({objectId, ...p})=>p)), 'Sample disagrees with the retrieved sheet');
const art={};
for(const p of plates) {
  const bytes=file('sample/'+p.url);
  need(sha(bytes)===p.sha256,'Changed sample illustration');
  art[p.url]=bytes.toString('base64');
}
const evidence=['sheet.v5','evidence/sheet.receipt.json','evidence/desk.receipt.json'].map(name=>{
  const bytes=file('pack/'+name);
  return {name:basename(name),size:bytes.byteLength,digest:sha(bytes)};
});
const data={pin,proof,plates,art,evidence,approved:source.source,
  swapped:text('sample/references-swapped.md'),wrong:text('sample/definitions-edited.md')};
const raw=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
const html=text('workbench/frame.html').replace('@@RECORD@@',()=>raw).replace('@@NOTICES@@',()=>escaped(credits.join('\n\n----\n\n'))).replace('@@CODE@@',()=>script);
need(!/@@(?:RECORD|NOTICES|CODE)@@|[a-z]:\\(?:Users|Windows)\\/i.test(html),'Unexpected output');
const out=resolve(here,'index.html');
if(process.argv.includes('--check')) need(readFileSync(out,'utf8')===html, 'Rebuild did not reproduce the standalone file');
else writeFileSync(out,html);
console.log('Verified',plates.length,'cards and',Object.keys(proof).length,'receipt bundles.');
console.log('Bundled notices for',deps.size,'packages. Browser file SHA-256',sha(html));
