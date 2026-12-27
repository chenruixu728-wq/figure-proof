// Both offline readers use the same parser and the same narrow browser bridge.
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { need, json } from '../lib/common.mjs';

const here = dirname(fileURLToPath(import.meta.url)), base = dirname(here);

export async function browserEntry(entry) {
  const bundle = await build({
    absWorkingDir:here, entryPoints:[entry], platform:'neutral', target:'es2022',
    conditions:['node'], mainFields:['module','main'], charset:'ascii', bundle:true, format:'iife',
    minify:true, legalComments:'inline', metafile:true, write:false,
    plugins:[{
      name:'selected-files-only',
      setup(api) {
        api.onResolve({filter:/^(?:\.\/|\.\.\/lib\/)common\.mjs$/}, args => {
          need([join(base,'lib'),join(base,'first')].includes(dirname(args.importer)) &&
            join(dirname(args.importer), args.path)===join(base,'lib','common.mjs'), 'Unexpected helper');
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
  return {script, credits, deps};
}
