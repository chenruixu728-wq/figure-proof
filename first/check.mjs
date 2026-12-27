#!/usr/bin/env node
import { lstatSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { base, json, need, scratch, sha } from '../lib/common.mjs';
import { loadGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';
import { freeze } from '../scripts/build.mjs';
import { sheet, reconcile } from './core.mjs';

const usage = [
  'node first/check.mjs --demo',
  'node first/check.mjs draft.md first.json second.json [--save-as sibling.md]',
  'No overwrite. Exit 0 for agreement, 1 for a hold and 2 for invalid input.',
].join('\n');

function readRecord(file) {
  const stat = lstatSync(file);
  need(stat.isFile() && stat.size <= 4096, 'Select a regular review file, up to 4 KiB.');
  return readFileSync(file, 'utf8');
}

export function check(draft, a, b, saveAs) {
  need(/\.md$/i.test(draft), 'Choose a .md file.');
  const guide = loadGuide(draft);
  const context = sheet(guide, sha(guide.source));
  const result = reconcile(context, readRecord(a), readRecord(b));
  if (result.decision !== 'agreed') return result;
  if (saveAs !== undefined) {
    need(/\.md$/i.test(saveAs) && dirname(resolve(saveAs)) === dirname(resolve(draft)),
      'Write a new .md copy beside the original to keep local paths valid.');
    const fresh = loadGuide(draft);
    need(same(rowsOf(fresh), context.rows) && fresh.source === guide.source,
      'The draft or a figure changed during review.');
    writeFileSync(saveAs, result.source, {flag:'wx'});
    need(same(rowsOf(loadGuide(saveAs)), result.expected), 'Check the saved copy and local assets.');
  }
  return result;
}

export async function demo() {
  const temp = scratch();
  try {
    const input = join(temp, 'draft.md'), output = join(temp, 'agreed.md');
    const file = n => join(base, 'first', 'example', n + '.json');
    mkdirSync(join(temp, 'art'));
    copyFileSync(join(base,'sample','swapped.md'), input);
    for (const name of ['arcade','exchange','quay','terminal','viaduct']) {
      copyFileSync(join(base,'sample','art',name+'.svg'),join(temp,'art',name+'.svg'));
    }
    const hold = check(input, file('editor'), file('unchanged'), output);
    need(hold.decision === 'conflict' && hold.conflicts.length === 2, 'Expected a conflict.');
    // The same path must still be free after a disagreement.
    const agreed = check(input, file('editor'), file('second'), output);
    need(agreed.decision === 'agreed' && agreed.edits.length === 2, 'Expected two changes.');
    need(readFileSync(output).equals(readFileSync(join(base,'sample','approved.md'))),
      'The agreed guide did not reproduce the sample.');
    const control = check(input, file('unchanged'), file('both-wrong'));
    need(control.decision === 'agreed' && !control.edits.length && control.source !== agreed.source,
      'The negative control should demonstrate a shared mistake.');
    const verified = await freeze(output, join(temp,'edition'));
    const expected = json(join(base,'edition.json'));
    need(verified.pin.sha256 === expected.sha256 && verified.plates.length === 5,
      'The new Knolo edition differs from the known sample.');
    return { fixtures:'scripted', withheldAt:hold.conflicts.map(x=>x.line),
      correctedAt:agreed.edits.map(x=>x.line),
      agreedSha256:sha(agreed.source), sharedMistakeAlsoAgrees:true,
      edition:verified.pin.sha256, cards:verified.plates.length,
      lookups:Object.keys(verified.proof).length };
  } finally { rmSync(temp, {recursive:true, force:true}); }
}

// These records were downloaded from two scripted browser sessions with different tile orders.
export async function manualDemo() {
  const temp = scratch();
  try {
    const input=join(temp,'first-draft.md'), output=join(temp,'agreed.md');
    for (const name of ['first-draft.md','review.png','control.png','shared-labels.png','orders.png']) {
      copyFileSync(join(base,'docs',name),join(temp,name));
    }
    const file = name=>join(base,'first','example',name+'.json');
    const agreed = check(input,file('chrome'),file('edge'),output);
    need(agreed.decision==='agreed' && agreed.ordinaryLinks===4 && agreed.edits.length===2 &&
      agreed.edits.every(e=>e.kind==='label'), 'Expected two use-site edits and four preserved links.');
    const verified=await freeze(output,join(temp,'manual'));
    // Consult the earlier handoff and reference text only after the review and pack build.
    const expected=json(join(base,'handoff','review.json')).pin;
    need(readFileSync(output).equals(readFileSync(join(base,'docs','field-guide.md'))),
      'The agreed copy differs from the original manual.');
    need(verified.pin.sha256===expected.sha256 && verified.pin.stateRoot===expected.stateRoot,
      'The rebuilt manual differs from the pinned handoff.');
    return {fixtures:'scripted browser exports', correctedAt:agreed.edits.map(x=>x.line),
      links:agreed.ordinaryLinks, agreedSha256:sha(agreed.source), edition:verified.pin.sha256,
      cards:verified.plates.length, lookups:Object.keys(verified.proof).length};
  } finally { rmSync(temp,{recursive:true, force:true}); }
}

async function main(args) {
  if (!args.length || args[0] === '--help') { console.log(usage); return; }
  if (args.length === 1 && args[0] === '--demo') {
    console.log(JSON.stringify({tram:await demo(), manual:await manualDemo()},null,2));
    return;
  }
  need(args.length === 3 || (args.length === 5 && args[3] === '--save-as'), usage);
  const result = check(args[0],args[1],args[2],args[4]);
  if (result.decision !== 'agreed') {
    console.log(result.decision === 'conflict'
      ? 'Hold. Different choices at lines ' + result.conflicts.map(c=>c.line).join(', ') + '.'
      : 'Hold. This syntax needs a manual edit.');
    process.exitCode = 1;
    return;
  }
  console.log('Selections agree.', result.edits.length, 'edits.', result.ordinaryLinks, 'ordinary links preserved.');
  console.log('Guide SHA-256',sha(result.source));
  console.log(args[4] ? 'New copy saved.' : 'Dry run. No files written.');
  console.log('Check the pictures and captions before freezing a pack. Two records can share a mistake.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(e=>{ console.error('First edition:',e.message); process.exitCode=2; });
}
