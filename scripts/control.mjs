// Negative control: an editor accidentally selects the candidate as the
// baseline. Both lookups verify, but the candidate is now self-approved.
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { base, format, json, need, write } from '../lib/common.mjs';
import { inspect } from '../lib/knolo.mjs';
import { assess } from '../lib/report.mjs';
import { freeze } from './build.mjs';

const candidate = join(base,'sample','swapped.md');
const holdout = join(base,'control','self-approved');
const reviewed = await inspect(join(base,'pack'),json(join(base,'edition.json')).sha256);
const self = process.argv[2] === '--record' ?
  await freeze(candidate,holdout) : await inspect(holdout,json(join(holdout,'pin.json')).sha256);
const snapshot = sheet => {
  const {report} = assess(candidate,sheet);
  return {
    markdown: report.sourceSha256, decision: report.decision, readable: report.readable,
    pin: sheet.pin, binding: sheet.proof.sheet, lines: report.edits.map(e => e.line),
  };
};
const control = {reviewed:snapshot(reviewed), selfApproved:snapshot(self)};
need(control.reviewed.markdown === control.selfApproved.markdown &&
  control.reviewed.pin.sha256 !== control.selfApproved.pin.sha256 &&
  control.reviewed.decision === 'relink' && control.selfApproved.decision === 'match',
  'The negative control did not produce the expected pair');
const file = join(base,'control','comparison.json');
if (process.argv[2] === '--record') write(file,format(control));
else need(isDeepStrictEqual(json(file),control), 'Baseline comparison changed');
console.log('Same input: ' + control.reviewed.markdown);
for (const row of Object.values(control)) {
  console.log(row.pin.sha256.slice(0,12) + '  ' + row.binding.receiptId + '  ' + row.decision);
}
console.log('Both V5 lookups replayed. Choose the baseline independently of the candidate.');
