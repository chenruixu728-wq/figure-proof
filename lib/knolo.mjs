import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, copyFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { base, format, fresh, json, localEnv, need, scratch, sha, write } from './common.mjs';
import { withServer } from './stdio.mjs';
import { makeCards, decodeCards, requests } from './cards.mjs';

const bin = (name, cmd) => join(base, 'node_modules', '@knolo', name, 'bin', cmd + '.mjs');
const box = bin('box', 'knolo-box');
const cli = bin('cli', 'knolo');
const mcp = bin('mcp', 'knolo-mcp');
function tool(home, script, ...args) {
  try {
    const text = execFileSync(process.execPath, [script, ...args], {
      cwd: home, env: localEnv(home), encoding: 'utf8', timeout: 45000,
      windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return JSON.parse(text);
  } catch (error) {
    throw new Error('Knolo ' + args[0] + ' failed: ' +
      (error.stderr || error.stdout || error.message).toString().trim().slice(0, 500));
  }
}

export function buildPack(plates, destination) {
  const dir = fresh(destination);
  const home = scratch();
  try {
    const skills = join(home, 'skills');
    for (const [name, content] of makeCards(plates)) {
      write(join(skills, name, 'SKILL.md'), content);
      write(join(dir, 'cards', name, 'SKILL.md'), content);
    }
    const config = join(home, 'box.json');
    const empty = join(home, 'empty');
    const managed = join(home, 'managed');
    const exported = join(home, 'export');
    for (const path of [empty, managed, exported]) mkdirSync(path);
    // All four scopes are explicit. Only the generated skill cards have data.
    const options = tool(home, box, 'init', '--config', config, '--skills', skills,
      '--managed-skills', managed, '--memory', empty, '--transcripts', empty,
      '--files', empty, '--agent', 'figureproof');
    tool(home, box, 'build', '--config', config);
    const result = tool(home, box, 'export', '--config', config, '--out', exported, '--license', 'Apache-2.0');
    need(result.ok && result.images.length === 1 && result.images[0].scope === 'skills' &&
      result.overrides.length === 0 && result.findings.length === 0, 'Expected a clean skills-only export');
    const { sha256, stateRoot, chunks } = result.images[0];
    need(chunks === plates.length + 4, 'A card split across chunks. Shorten the guide metadata.');
    copyFileSync(join(exported, 'skills.v5'), join(dir, 'sheet.v5'));
    copyFileSync(join(options.output, 'policy.json'), join(dir, 'policy.json'));
    const pin = { sha256, stateRoot };
    write(join(dir, 'pin.json'), format(pin));
    return pin;
  } finally { rmSync(home, { recursive: true, force: true }); }
}
export function checkPin(dir, trusted) {
  const pin = json(join(dir, 'pin.json'));
  need(/^[0-9a-f]{64}$/.test(trusted) && trusted === pin.sha256, 'Unexpected edition pin');
  need(sha(readFileSync(join(dir, 'sheet.v5'))) === trusted, 'Image differs from expected edition');
  return pin;
}
function documents(home, dir, pack, pin, group) {
  const path = join(dir, group + '.receipt.json');
  const bundle = json(path);
  const verify = tool(home, cli, 'receipt', 'verify', path, '--pack', pack);
  const cite = tool(home, cli, 'receipt', 'cite', path, '--pack', pack);
  const receipt = bundle.receipt;
  need(verify.ok && verify.decision === 'allow' && verify.redactedCaller &&
    verify.integrity === 'record-and-replay' && verify.byteSha256 === pin.sha256 &&
    verify.stateRoot === pin.stateRoot && verify.receiptId === receipt.receiptId &&
    cite.pack.byteSha256 === pin.sha256 && cite.pack.stateRoot === pin.stateRoot &&
    cite.bundleSha256 === 'sha256-' + sha(readFileSync(path)), 'Unexpected receipt evidence');
  need(receipt.query === requests[group] && receipt.imageId === 'figures' &&
    receipt.match === 'all' && receipt.hitCount > 0, 'Unexpected result for ' + group);
  return { bundle, verify, cite };
}

// A fresh lookup is compared with the exported receipt by plan, result and
// ordered object IDs. Run IDs, elapsed times and timestamps are not invariant.
export async function inspect(directory, trusted, output) {
  const dir = resolve(directory);
  const pin = checkPin(dir, trusted);
  const home = scratch();
  const pack = join(dir, 'sheet.v5');
  const config = join(home, 'mcp.json');
  const evidence = output ? fresh(output) : null;
  try {
    const cfg = {
      agentId: 'reader', auditDir: join(home, 'audit'), maxHits: 32,
      mounts: [{ id: 'figures', path: pack, ...pin, policyPath: join(dir, 'policy.json'),
        agents: ['reader'], principal: 'box:reader' }],
    };
    write(config, format(cfg));
    return await withServer(mcp, config, localEnv(home), async ({call, hello}) => {
      const status = await call('knolo_status', {});
      need(status.mounts.length === 1 && status.mounts[0].status === 'ready', 'Mount is not ready');
      const mount = (await call('knolo_verify', {imageId: 'figures'})).results[0];
      need(mount.valid && mount.byteSha256 === trusted && mount.stateRoot === pin.stateRoot,
        'Unexpected mount identity');
      const chunks = [], proof = Object.create(null);
      for (const [group, query] of Object.entries(requests)) {
        const reply = await call('knolo_search', { query, imageIds: ['figures'], limit: 32 });
        need(reply.receipts.length === 1 && reply.hits.length && reply.hits.every(h => h.match === 'all'),
          'Incomplete lookup for ' + group);
        const {receiptId} = reply.receipts[0];
        // Record the current run when building, or verify the original delivery offline.
        const location = evidence ?? join(dir, 'evidence');
        if (evidence) {
          const result = tool(home, cli, 'receipt', 'export', receiptId, '--config', config,
            '--redact', '--out', join(location, group + '.receipt.json'));
          need(result.ok && result.redactedCaller, 'Receipt export failed');
        }
        const {bundle, verify, cite} = documents(home, location, pack, pin, group);
        const original = bundle.receipt.queryResult;
        const ids = original.hits.map(hit => hit.objectId);
        need(reply.receipts[0].planRoot === original.planRoot &&
          reply.receipts[0].resultRoot === original.resultRoot &&
          isDeepStrictEqual(ids, reply.hits.map(h => h.objectId)) &&
          isDeepStrictEqual(ids, bundle.receipt.authorization.allowedHits.map(h => h.objectId)) &&
          ids.length === bundle.receipt.hitCount, 'Live result does not match ' + group + ' receipt');
        if (evidence) {
          write(join(location, group + '.verify.json'), format(verify));
          write(join(location, group + '.cite.json'), format(cite));
        } else {
          for (const [name, doc] of Object.entries({verify, cite})) {
            need(isDeepStrictEqual(doc, json(join(location, group + '.' + name + '.json'))),
              'Saved ' + name + ' output differs for ' + group);
          }
        }
        for (const {imageId, objectId, stateRoot} of reply.hits) {
          need(imageId === 'figures' && stateRoot === pin.stateRoot, 'Hit outside pinned mount');
          const hit = await call('knolo_get', {imageId, objectId, stateRoot});
          need(hit.objectId === objectId && hit.stateRoot === pin.stateRoot &&
            hit.imageId === imageId && hit.kind === 'chunk', 'Unexpected content for retrieved card');
          chunks.push({group, objectId, content: hit.content});
        }
        proof[group] = { query, count: ids.length, receiptId: verify.receiptId,
          bundleSha256: cite.bundleSha256, planRoot: original.planRoot, resultRoot: original.resultRoot };
      }
      const sheet = decodeCards(chunks);
      return { ...sheet, pin, protocol: hello.protocolVersion, proof };
    });
  } finally { rmSync(home, { recursive: true, force: true }); }
}
