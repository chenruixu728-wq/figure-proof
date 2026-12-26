// Release build. The CLI and the evaluator never need this optional bundler.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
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
const bundle = await build({
  absWorkingDir:here, entryPoints:['interface.mjs'], platform:'neutral', target:'es2022',
  conditions:['node'], mainFields:['module','main'], charset:'ascii', bundle:true, format:'iife',
  minify:true, legalComments:'inline', metafile:true, write:false,
  plugins:[{
    name:'selected-files-only',
    setup(api) {
      api.onResolve({filter:/^\.\/common\.mjs$/}, args => {
        need(dirname(args.importer)===join(base,'lib'), 'Unexpected helper');
        return {path:join(here,'bridge.mjs')};
      });
      api.onResolve({filter:/^node:(fs|path|util)$/}, () => ({
        path:'unavailable',namespace:'unused',sideEffects:false
      }));
      api.onLoad({filter:/.*/,namespace:'unused'}, () => ({
        contents:'function nope(){throw Error("unreachable-node-operation")} export {nope as readFileSync,nope as readdirSync,nope as lstatSync,nope as join,nope as resolve,nope as dirname,nope as isDeepStrictEqual};'
      }));
    }
  }]
});
const script=bundle.outputFiles[0].text;
need(!/unreachable-node-operation|<\/script|node:fs|node:path|node:util/i.test(script),'Browser dependency check failed');
const deps = new Set();
for (const input of Object.keys(bundle.metafile.inputs)) {
  if (!input.includes('node_modules/')) continue;
  const parts=input.split('node_modules/').at(-1).split('/');
  const folder=parts.slice(0,parts[0].startsWith('@')?2:1).join('/');
  deps.add(folder);
}
const credits=[];
for (const dep of [...deps].sort()) {
  const path=join(base,'node_modules',dep), pkg=json(join(path,'package.json'));
  const link=readdirSync(path).find(x=>/^licen[cs]e(\.(md|txt))?$/i.test(x));
  need(!!link && ['MIT','ISC','BSD-3-Clause','BSD-2-Clause'].includes(pkg.license),
    'Review license for '+dep+' ('+pkg.license+')');
  const terms=readFileSync(join(path,link),'utf8').replaceAll('\r\n','\n').trim();
  credits.push(dep+' '+pkg.version+' · '+pkg.license+'\n\n'+terms);
}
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
