import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { base, json, scratch } from '../lib/common.mjs';
import { decodeCards, makeCards } from '../lib/cards.mjs';
import { checkPin, inspect } from '../lib/knolo.mjs';
import { visual } from '../lib/html.mjs';
import { assess } from '../lib/report.mjs';
import { freeze } from '../scripts/build.mjs';
import { loadGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';

const pack = join(base, 'pack');
const {sha256} = json(join(base, 'edition.json'));
const source = join(base, 'sample', 'approved.md');
function temporary(t) {
  const dir = scratch();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('rebuild from approved guide reproduces pinned bytes; distinct receipt IDs are fine', async t => {
  const dir = join(temporary(t), '版 本 2');
  const fresh = await freeze(source, dir);
  assert.equal(fresh.pin.sha256, sha256);
  assert.deepEqual(readFileSync(join(dir,'sheet.v5')), readFileSync(join(pack,'sheet.v5')));
  const d = await inspect(pack, sha256);
  assert.deepEqual(fresh.plates, d.plates);
  assert.deepEqual(fresh.guides, d.guides);
  assert.equal(d.proof.sheet.count, 6);
  assert.equal(d.proof.desk.count, 3);
  for (const id of ['sheet', 'desk']) {
    assert.equal(d.proof[id].resultRoot, fresh.proof[id].resultRoot);
    const receipt = json(join(pack, 'evidence', id + '.receipt.json'));
    assert.equal(receipt.redacted.caller, true);
    assert.equal(receipt.receipt.caller, undefined);
  }
});
test('a pin from another edition cannot be used', () => {
  assert.throws(() => checkPin(pack, '0'.repeat(64)), /Unexpected edition pin/);
});
test('self-approval masks the swap even though both receipt pairs verify', async () => {
  const other = join(base,'control','self-approved');
  const badPin = json(join(other,'pin.json')).sha256;
  const candidate = join(base,'sample','swapped.md');
  const first = assess(candidate,await inspect(pack,sha256)).report;
  const second = assess(candidate,await inspect(other,badPin)).report;
  assert.equal(first.sourceSha256, second.sourceSha256);
  assert.notEqual(sha256,badPin);
  assert.equal(first.decision,'relink');
  assert.equal(second.decision,'match');
  assert.notEqual(first.evidence.sheet.resultRoot,second.evidence.sheet.resultRoot);
});
test('an offline report carries only local previews and literal document text', async t => {
  const dir = temporary(t);
  cpSync(join(base,'sample'),dir,{recursive:true});
  const file = join(dir,'combined.md');
  const marker = '</script> & <other>';
  writeFileSync(file,readFileSync(file,'utf8').replace('One teal service bends through Quay',marker));
  const sheet = await inspect(pack,sha256);
  const view = visual(sheet);
  const result = assess(file,sheet);
  view.record('local',file,result);
  const out = view.render();
  assert.equal(Object.keys(view.data.assets).length,2);
  assert.equal(out.includes(marker),false);
  assert.equal(out.includes(dir),false);
  assert.ok(out.includes('default-src \'none\''));
  assert.equal(view.data.cases[0].copy,undefined);
});
test('a different local image is rejected before any document comparison', t => {
  const dir = temporary(t);
  cpSync(pack, dir, { recursive: true });
  writeFileSync(join(dir, 'sheet.v5'), 'wrong edition');
  assert.throws(() => checkPin(dir, sha256), /Image differs/);
});
test('two valid receipts from different queries cannot exchange roles', async t => {
  const dir = temporary(t);
  cpSync(pack, dir, {recursive: true});
  cpSync(join(dir,'evidence','desk.receipt.json'), join(dir,'evidence','sheet.receipt.json'));
  await assert.rejects(inspect(dir, sha256), /Unexpected result for sheet/);
});
test('a stale saved citation is detected by a fresh CLI run', async t => {
  const dir = temporary(t);
  cpSync(pack, dir, {recursive:true});
  writeFileSync(join(dir,'evidence','sheet.cite.json'), '{}');
  await assert.rejects(inspect(dir, sha256), /Saved cite output differs/);
});
test('an incomplete object set cannot become the approval list', () => {
  const cards = [...makeCards(rowsOf(loadGuide(source)))].map(([id,content]) => ({
    group:id.startsWith('guide-')?'desk':'sheet', content, objectId:id,
  }));
  for (const id of ['plate-03', 'index', 'guide-review']) {
    assert.throws(() => decodeCards(cards.filter(c => c.objectId !== id)), /Incomplete/);
  }
  assert.throws(() => decodeCards([...cards,cards[0]]), /duplicate/);
});
test('command line keeps the original and never replaces a preview', t => {
  const dir = temporary(t);
  cpSync(join(base, 'sample'), dir, {recursive:true});
  const check = (...args) => spawnSync(process.execPath, [join(base, 'figure.mjs'), 'check', ...args],
    { cwd: dir, encoding:'utf8', timeout:30000 });
  const argv = ['swapped.md', '--json', '--preview', 'proposal.md'];
  const before = readFileSync(join(dir,'swapped.md'));
  const cmd = check(...argv);
  assert.equal(cmd.status, 1, cmd.stderr);
  assert.equal(JSON.parse(cmd.stdout).decision, 'relink');
  assert.deepEqual(readFileSync(join(dir,'proposal.md')),readFileSync(source));
  assert.deepEqual(readFileSync(join(dir,'swapped.md')),before);
  assert.equal(check('proposal.md').status, 0);
  writeFileSync(join(dir,'proposal.md'), 'Leave me alone');
  assert.equal(check(...argv).status, 2);
  assert.equal(readFileSync(join(dir,'proposal.md'),'utf8'), 'Leave me alone');
  assert.equal(check('missing.md','--preview','held.md').status, 2);
  assert.throws(() => readFileSync(join(dir,'held.md')), {code:'ENOENT'});
  assert.match(execFileSync(process.execPath,[join(base,'figure.mjs'),'--help'],{encoding:'utf8'}), /freeze/);
});

// Both search phrases start with "figureproof". A traveller's caption can
// contain "guidance" too, so one image can be a hit in both queries.
function overlappingResults() {
  const rows = rowsOf(loadGuide(source));
  rows[0].alt = 'Guidance for boarding at Quay';
  const cards = [...makeCards(rows)].map(([objectId,content]) => ({
    objectId, content, group:objectId.startsWith('guide-')?'desk':'sheet',
  }));
  const shared = {...cards.find(c => c.objectId === 'plate-01'),group:'desk'};
  return {cards, shared};
}

test('overlap keeps the binding once and still requires both complete results', () => {
  const {cards, shared} = overlappingResults();
  const decoded = decodeCards([shared,...cards]);
  assert.deepEqual(decoded,decodeCards(cards));
  assert.equal(decoded.plates.length,5);
  assert.deepEqual(Object.keys(decoded.guides).sort(),['match','relink','review']);
  for (const missing of ['plate-01','guide-review']) {
    const rest = cards.filter(c => c.objectId !== missing);
    assert.throws(() => decodeCards([...rest,shared]));
  }
});

test('overlap must be the same figure object and content in distinct results', () => {
  const {cards,shared} = overlappingResults();
  for (const change of [{objectId:'unmapped'}, {content:shared.content+'\n'}, {group:'sheet'}]) {
    assert.throws(() => decodeCards([...cards,{...shared,...change}]));
  }
  assert.throws(() => decodeCards([...cards,shared,shared]));
  const duplicateId = cards.map(c => c.objectId === 'guide-review' ? {...c,objectId:'plate-01'} : c);
  assert.throws(() => decodeCards(duplicateId),/exact repeat/);
  const index = cards.find(c => c.objectId === 'index');
  assert.throws(() => decodeCards([...cards,{...index,group:'desk'}]));
});

test('a heading and an alt text containing guidance survive both real MCP queries', async t => {
  const dir = temporary(t);
  cpSync(join(base,'sample'),dir,{recursive:true});
  const name = join(dir,'approved.md');
  const revised = readFileSync(name,'utf8')
    .replace('## Stay aboard','## Guidance on staying aboard')
    .replace('A shared white ring','Guidance for transfers. A shared white ring');
  writeFileSync(name,revised);
  const target = join(dir,'edition');
  const fresh = await freeze(name,target);
  assert.equal(fresh.proof.sheet.count,6);
  assert.equal(fresh.proof.desk.count,5);
  const again = await inspect(target,fresh.pin.sha256);
  assert.deepEqual(again.plates,fresh.plates);
  assert.deepEqual(again.guides,fresh.guides);
  assert.equal(assess(name,again).report.decision,'match');
  const input = join(dir,'incoming.md');
  writeFileSync(input,revised.replace('art/exchange.svg','art/from-quay.svg')
    .replace('art/quay.svg','art/exchange.svg').replace('art/from-quay.svg','art/quay.svg'));
  const result = assess(input,again);
  assert.equal(result.report.decision,'relink');
  assert.equal(result.copy,revised);
});
