import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { base, json, write } from '../lib/common.mjs';
import { inspect } from '../lib/knolo.mjs';
import { readAsset } from '../lib/read.mjs';
import { assess } from '../lib/report.mjs';
import { visual } from '../lib/html.mjs';
import { exercise } from '../lib/permutations.mjs';

const sheet = await inspect(join(base, 'pack'), json(join(base,'edition.json')).sha256);
const view = visual(sheet);
const root = join(base, 'sample');
for (const id of ['swapped', 'missing', 'combined', 'renamed', 'approved', 'references-swapped']) {
  const path = join(root, id + '.md');
  view.record(id, path, assess(path, sheet));
}
const source = readFileSync(join(root,'approved.md'),'utf8');
const controlPath = join(base, 'control', 'self-approved');
const self = await inspect(controlPath, json(join(controlPath,'pin.json')).sha256);
const sameInput = join(root, 'swapped.md');
const control = visual(self);
control.record('swapped', sameInput, assess(sameInput, self));
view.data.control = { cards:self.plates, proof:self.proof, pin:self.pin, guide:self.guides,
  report:control.data.cases[0] };
const survey = exercise(source, sheet.plates, url => readAsset(root, url), (order, report) => {
  view.data.trials.push({ order, digest:report.sourceSha256, edits:report.edits });
});
view.data.histogram = survey.histogram;
write(join(base, 'proof.html'), view.render());
console.log('Embedded ' + survey.permutations + ' measured permutations and ' + view.data.cases.length + ' cases.');
