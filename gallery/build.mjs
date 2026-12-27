// The page is assembled from a verified local packet. No upstream images
// or full documents are embedded. Rebuilding does not fetch anything.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { base, sha, need } from '../lib/common.mjs';
import { recorded, input } from './check.mjs';
const folder = join(base,'gallery');
const read = name=>readFileSync(join(folder,name),'utf8');
const data=await recorded();
const packet=read('review.json');
need(sha(packet)===input.digest,'The review changed during build');
const { history }=data;
const url='https://github.com/'+history.repo;
const payload=JSON.stringify({...data,packet})
  .replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
const page=read('frame.html')
  .replace('@@CSS@@',()=>read('style.css'))
  .replaceAll('@@SOURCE@@',url+'/commit/'+history.after)
  .replace('@@PARENT@@',url+'/commit/'+history.before)
  .replace('@@TREE@@',url+'/tree/'+history.before)
  .replace('@@PAYLOAD@@',()=>payload)
  .replace('@@CODE@@',()=>read('client.js'));
need(!/@@[A-Z]+@@|[a-z]:\\(?:Users|Windows)\\|[\u3400-\u9fff]/i.test(page),'Unexpected build content');
if(process.argv.includes('--check'))need(page===read('index.html'),'Rebuild the case page');
else writeFileSync(join(folder,'index.html'),page,'utf8');
console.log('Replayed two Knolo queries. Gallery page SHA-256',sha(page));
