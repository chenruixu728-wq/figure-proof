// A historical correction in a third-party README. The default path is offline.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { base, json, sha, scratch } from '../lib/common.mjs';
import { inspectEvidence, readReview, verifyReview } from '../lib/handoff.mjs';
import { compare } from '../lib/compare.mjs';
import { parseGuide, loadGuide } from '../lib/read.mjs';

const here = join(base, 'gallery');
const verified = json(join(here, 'verified.json'));
export const input = Object.freeze({
  file: join(here, 'review.json'),
  pin: '5d5a2a898db34d7df8a80b6e0b0c45f73c9258cbf14a9d0f8968583bba2b3d00',
  digest: 'efa45eea0daeb70dc9436064174f678e4555c79ec1877e21bf1fc7fc8d965a17'
});
export const history = Object.freeze({
  repo: 'kushagrathisside/TRACE',
  before: 'cbe6cdab52416c8edf6a1ec7e4ac854d2ca8a52f',
  after: '8f2589621268b4c4c27cb196bfb33bbf5bfc6355',
});
const names = [1, 2, 3].map(n => 'screenshots/screenshot' + n + '.png');

// Verify the two Knolo queries. What the sender said about the submitted
// guide remains a claim until the receiver provides that guide and its files.
export async function recorded() {
  const sheet = await inspectEvidence(input);
  assert.equal(sheet.scope, 'receipts-only');
  assert.equal(sheet.candidateChecked, false);
  assert.deepEqual({...sheet.proof}, verified.proof);
  assert.equal(sheet.plates.length, 3);
  const record = readReview(input.file, input).comparison;
  assert.equal(record.decision, 'relink');
  assert.equal(record.submittedSha256, verified.source);
  assert.equal(record.proposedSha256, verified.proposalSha256);
  assert.equal(record.placements.length, 3);
  assert.equal(record.changes.length, 3);
  assert.deepEqual(record.preserved, verified.preserved);
  const rows = sheet.plates.map((p, i) => {
    const { observed, expected, binding, line } = record.placements[i];
    assert.equal(line, [60, 61, 72][i]);
    assert.equal(binding, p.objectId);
    assert.equal(expected, p.sha256);
    assert.equal(p.url, names[(i + 1) % 3]);
    assert.equal(observed, sheet.plates.find(x => x.url === names[i]).sha256);
    const edit = record.changes[i];
    assert.equal(edit.line, line);
    assert.equal(edit.fromSha256, sha(names[i]));
    assert.equal(edit.toSha256, sha(p.url));
    return { line, alt:p.alt, from:names[i], to:p.url, observed, expected, binding };
  });
  // These omissions are exercises on the approved cards, separate from the
  // original review. The opt-in replay below also uses the real file bytes.
  const {plates}=sheet;
  const heading=plates[0].slot.replace(/ \[figure 1\/3\]$/, '');
  const omissions=plates.map((_,n)=>{
    const text=['## '+heading, ...plates.filter((p,i)=>i!==n).map(p=>'!['+p.alt+']('+p.url+')')].join('\n');
    const guide=parseGuide(text,url=>({sha256:plates.find(p=>p.url===url).sha256}));
    return dropped(guide,plates,n);
  });
  return { history, rows, verified, sheet, omissions };
}

function dropped(guide,plates,n) {
  const r=compare(guide,plates);
  assert.equal(r.decision,'review');
  assert.deepEqual(r.edits,[]);
  assert.equal(r.readable,2);
  assert.equal(r.issues.length,1);
  const item=r.issues[0];
  assert.equal(item.issue,'omitted');
  assert.equal(item.slot,plates[n].slot);
  assert.equal(item.alt,plates[n].alt);
  assert.equal(item.url,plates[n].url);
  assert(r.findings.every(f=>!f.flags.length && f.observed===f.expected));
  return {caption:item.alt, path:item.url, retained:r.readable, decision:r.decision};
}

// Only the opt-in public check needs a network. All five paths, object IDs
// and reference revisions are fixed. No URLs are read from the documents.
const prefix = 'https://api.github.com/repos/' + history.repo;
const blobs = [
  'e1a471b60b9c85371b646626956922dcb75fa56b',
  '311f69c1b7423acdf0bc171f0ee910ca2d70eacf',
  '144a959ec2e69f57408ed610cd73c8813a030bb8',
  '3a207d3c71e9531ce5815ca9df72c343093acde5',
  'b77639a91f1f6020db94fc56aaf5b52766f6fa87'
];
async function getPublic(url) {
  const response = await fetch(url, {
    headers:{ 'Accept':'application/vnd.github.raw+json', 'User-Agent':'Figureproof-public-example' },
    redirect:'error', signal:AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('HTTP ' + response.status);
  }
  let count = 0;
  const parts = [];
  for await (const chunk of response.body) {
    count += chunk.length;
    assert(count <= 1024 * 1024, 'Unexpected public file size');
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
async function publicFile(rev, file, expected) {
  const index = rev === history.after ? 4 : ['README.md', ...names].indexOf(file);
  assert(index >= 0 && (index !== 4 || file === 'README.md'));
  let bytes;
  try {
    bytes = await getPublic(prefix + '/contents/' + file + '?ref=' + rev);
  } catch (e) {
    if (/HTTP (403|429)/.test(e.message)) throw Error('GitHub limit. Use --local with the two checkouts.');
    bytes = await getPublic(prefix + '/git/blobs/' + blobs[index]);
  }
  assert.equal(sha(bytes), expected, 'Unexpected bytes in ' + file);
  return bytes;
}

export async function replay(get) {
  const dir = scratch();
  try {
    const { rows, sheet, omissions } = await recorded();
    const name = 'README.md', candidate = join(dir, name);
    const proposal = join(dir, 'proposal.md');
    mkdirSync(join(dir, 'screenshots'));
    const copy = async (file, expected) => {
      const bytes = await get(history.before, file, expected);
      assert.equal(sha(bytes), expected, 'Different original ' + file);
      writeFileSync(join(dir, file), bytes, { flag:'wx' });
    };
    await copy(name, verified.source);
    for (const row of rows) await copy(row.from, row.observed);
    assert.deepEqual(readdirSync(dir).sort(), ['README.md', 'screenshots']);
    const args = { ...input, candidate };
    const r = await verifyReview({ ...args, saveAs:proposal });
    assert.deepEqual(r.changes, [60, 61, 72]);
    assert.equal(r.preserved.links, 5);
    const v = await verifyReview({ ...args, proposal });
    assert.deepEqual(v, verified);
    // Only now read the later README. It never serves as a repair template.
    const corrected = await get(history.after, name, v.proposalSha256);
    assert.equal(sha(corrected), v.proposalSha256);
    assert.deepEqual(readFileSync(proposal), corrected);
    assert.equal(sha(readFileSync(candidate)), v.source);
    const before = loadGuide(candidate), after = loadGuide(proposal);
    assert.deepEqual(before.destinations, after.destinations);
    assert.deepEqual(before.records, after.records);
    const old = before.source.split('\n'), revised = after.source.split('\n');
    assert.equal(old.length, revised.length);
    assert.deepEqual(old.flatMap((s,i) => s === revised[i] ? [] : [i+1]), v.changes);
    // Remove each image reference from a separate local copy. The file
    // remains in the folder. No shortened gallery can produce a repair.
    for (const [i,row] of rows.entries()) {
      const shorter = join(dir, 'shorter-' + i + '.md');
      writeFileSync(shorter, revised.filter((_,n)=>n+1!==row.line).join('\n'), {flag:'wx'});
      assert.deepEqual(dropped(loadGuide(shorter),sheet.plates,i),omissions[i]);
    }
    // Negative control in an isolated temporary copy. A matching filename
    // and authentic receipts must not clear locally changed image bytes.
    writeFileSync(join(dir, names[0]), readFileSync(join(dir, names[1])));
    await assert.rejects(verifyReview(args), /local assets or the recorded decision differ/);
    return { changes:r.changes, links:r.preserved.links, bytes:corrected.length, omissions:omissions.length, stale:'refused' };
  } finally {
    rmSync(dir, {recursive:true,force:true});
  }
}

async function main(args) {
  if (!args.length) {
    const { sheet, rows, omissions } = await recorded();
    console.log('Verified two CLI receipts and their live MCP lookups. Mounted', sheet.plates.length, 'bindings.');
    for (const r of rows) console.log('Recorded L' + r.line, r.from, '->', r.to);
    console.log('Simulated deletions checked on approved cards:', omissions.length);
    console.log('Evidence only. To test the actual files run npm run gallery -- --public or use --local BEFORE_DIR AFTER_DIR.');
    return;
  }
  const local = args.length === 3 && args[0] === '--local';
  assert(local || (args.length === 1 && args[0] === '--public'),
    'Use no arguments, --public or --local BEFORE_DIR AFTER_DIR');
  const result = await replay(local
    ? async (rev, file) => readFileSync(join(rev === history.before ? args[1] : args[2],file))
    : publicFile);
  console.log('Recreated TRACE 8f25896 byte for byte.', result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(e=>{console.error('Gallery check:',e.message);process.exitCode=2;});
}
