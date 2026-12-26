import { compare, preview } from './compare.mjs';
import { parseGuide } from './read.mjs';
import { need } from './common.mjs';

export function* permutations(list) {
  if (!list.length) { yield []; return; }
  for (let i = 0; i < list.length; i++) {
    for (const tail of permutations(list.filter((_, n) => n !== i))) yield [list[i], ...tail];
  }
}

// The expected result is computed from the permutation, independent of checksums.
// Parse actual Markdown again for every case, including every proposed repair.
export function exercise(source, approved, resolveAsset, onTrial) {
  need(approved.length === 5, 'The exercise expects the five-plate fixture');
  const histogram = [0, 0, 0, 0, 0, 0];
  const examples = [];
  for (const order of permutations([0, 1, 2, 3, 4])) {
    let n = 0;
    const candidate = source.replace(/\]\(art\/[a-z]+\.svg\)/g, () => '](' + approved[order[n++]].url + ')');
    need(n === 5, 'The sample has changed');
    const displaced = order.filter((x,i) => x !== i).length;
    const report = compare(parseGuide(candidate, resolveAsset), approved);
    need(report.bagMatches && report.readable === 5, 'A permutation must preserve all five files');
    need(report.decision === (displaced === 0 ? 'match' : 'relink'), 'Incorrect decision for ' + order);
    need(report.edits.length === displaced, 'Unexpected number of suggested changes');
    if (displaced) {
      const repaired = preview(candidate, report);
      need(repaired === source, 'Repair changed other bytes for ' + order);
      need(compare(parseGuide(repaired, resolveAsset), approved).decision === 'match',
        'Re-reading the proposal did not clear every discrepancy');
    }
    histogram[displaced]++;
    const code = order.map(x => x + 1).join('');
    examples.push({ order: code, edits: displaced });
    onTrial?.(code, report);
  }
  return { permutations: examples.length, readable: examples.length,
    matching: histogram[0], repaired: examples.length - histogram[0], histogram, examples };
}
