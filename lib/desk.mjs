// Build an offline desk only after the receiving-end checks. The desk verifies
// local file identity. It cannot launch Knolo or identify an approver.
import { basename, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { base, need, sha } from './common.mjs';
import { verifyReview } from './handoff.mjs';
import { visual } from './html.mjs';
import { contrast } from './links.mjs';
import { markdown } from './read.mjs';

const template=name=>readFileSync(join(base,'ui',name),'utf8');
export async function prepareDesk({file,pin,digest,candidate,name='local',variants}) {
  // This route shares the same CLI replay as verify. In particular the
  // approved bindings come through knolo_get, never from loose Markdown cards.
  const result=await verifyReview({file,pin,digest,candidate,includeLocal:true});
  const {report,copy,sheet}=result;
  need(report.decision==='relink' && copy,'This view requires a unique, reversible correction');
  const view=visual(sheet);
  view.record(name,candidate,{report,copy});
  const snapshot=view.data.cases[0];
  const source=markdown(candidate);
  const bundle=readFileSync(file);
  need(sha(bundle)===digest&&sha(source)===snapshot.sourceSha256,'Source changed during page export');
  const seen=new Map();
  const assets=snapshot.findings.map(f=>{
    const name=decodeURIComponent(f.url).split('/').pop();
    need(!seen.has(name),'The file picker needs unique image basenames');
    seen.set(name,true);
    const uri=view.data.assets[f.observed];
    need(uri,'Local report exceeds the total image preview budget of 16 MiB');
    return {name,sha256:f.observed,uri};
  });
  const decisions=snapshot.edits.map(e=>{
    const f=snapshot.findings.find(row=>row.line===e.line);
    const plate=sheet.plates.find(x=>x.objectId===f.bindingId);
    need(plate&&plate.sha256===f.expected,'No approved card for change');
    return {...e,slot:f.slot,expected:f.expected,observed:f.observed,
      description:plate.alt,objectId:plate.objectId,location:f.url};
  });
  const alternatives=variants?contrast(candidate,variants[0],variants[1],sheet):undefined;
  if(alternatives)need(alternatives.proposal===snapshot.candidateSha256 &&
    alternatives.submission===snapshot.sourceSha256,'Inconsistent comparison inputs');
  return {name,sourceName:basename(candidate),source,copy,alternatives,
    submitted:snapshot.sourceSha256,proposed:snapshot.candidateSha256,
    assets,decisions,preserved:snapshot.preserved??null,pin:sheet.pin,proof:sheet.proof,
    digest,bundle:bundle.toString('base64'),advice:sheet.guides.relink.objectId};
}

export function renderDesk(entries,output,{replaceSample=false}={}) {
  need(entries.length>0&&entries.length<=2,'Unexpected number of editions');
  const payload=JSON.stringify(entries).replaceAll('<','\\u003c').replaceAll('&','\\u0026');
  const html=template('review.html')
    .replace('/*STYLE*/',()=>template('review.css'))
    .replace('/*SCRIPT*/',()=>template('review.js'))
    .replace('/*DATA*/',()=>payload);
  need(output.endsWith('.html'),'Use an HTML filename');
  writeFileSync(output,html,{flag:replaceSample?'w':'wx'});
}
