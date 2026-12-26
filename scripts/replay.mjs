import { resolve, join } from 'node:path';
import { readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { base, format, json, need, write } from '../lib/common.mjs';
import { inspect } from '../lib/knolo.mjs';
import { assess } from '../lib/report.mjs';
import { exercise } from '../lib/permutations.mjs';
import { readAsset } from '../lib/read.mjs';

const defaults = join(base, 'runs');
const folder = process.argv[2] ? resolve(process.argv[2]) : defaults;
mkdirSync(folder, {recursive: true});
const out = mkdtempSync(join(folder, 'replay-'));
const root = join(base, 'sample');
const pack = join(base, 'pack');
const pin = json(join(base, 'edition.json'));
const delivered = await inspect(pack, pin.sha256);
const live = await inspect(pack, pin.sha256, join(out, 'evidence'));
for (const group of ['sheet', 'desk']) {
  const a = live.proof[group], b = delivered.proof[group];
  need(a.planRoot === b.planRoot && a.resultRoot === b.resultRoot, 'Unstable lookup: ' + group);
}
const cases = {
  approved: 'match', swapped: 'relink', renamed: 'match', missing: 'review', combined: 'review',
  'references-swapped': 'relink',
};
const approved = readFileSync(join(root, 'approved.md'), 'utf8');
const labels = readFileSync(join(root, 'references-approved.md'), 'utf8');
for (const [id, expected] of Object.entries(cases)) {
  const {report, copy} = assess(join(root, id + '.md'), live);
  need(expected === report.decision, 'Unexpected result for ' + id);
  const target = id === 'swapped' ? approved : id === 'references-swapped' ? labels : undefined;
  need(copy === target, 'Unexpected repair: ' + id);
  write(join(out, id + '.json'), format(report));
  console.log(id.padEnd(21) + report.decision + '  ' + report.readable + '/' + report.seen +
    ' readable, ' + report.edits.length + ' proposed edits');
}
const trials = exercise(approved, live.plates, url => readAsset(root, url));
write(join(out, 'permutations.json'), format(trials));
console.log('All ' + trials.permutations + ' orders checked. ' + trials.repaired + ' repairs reproduce the source exactly.');
console.log('Local replay: ' + out);
