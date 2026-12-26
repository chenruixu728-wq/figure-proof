import { dirname, resolve } from 'node:path';
import { compare, preview } from './compare.mjs';
import { need, sha } from './common.mjs';
import { loadGuide, parseGuide, readAsset } from './read.mjs';

export function assess(path, sheet) {
  const guide = loadGuide(path);
  const report = compare(guide, sheet.plates);
  const lookup = new Map(sheet.plates.map(p => [p.slot, p.objectId]));
  for (const row of report.findings) row.bindingId = lookup.get(row.slot) ?? null;
  let copy;
  if (report.decision === 'relink') {
    copy = preview(guide.source, report);
    const root = dirname(resolve(path));
    const again = compare(parseGuide(copy, dest => readAsset(root, dest)), sheet.plates);
    need(again.decision === 'match', 'Candidate did not pass a second read of every asset');
    report.candidateSha256 = sha(copy);
  }
  return {
    report: { version: 'figureproof-report-v1', ...report, guidance: sheet.guides[report.decision],
      pack: sheet.pin, evidence: sheet.proof },
    copy,
  };
}

export function summary(report) {
  const lines = [report.decision.toUpperCase() + '  ' + report.guidance.title,
    'Read ' + report.readable + '/' + report.seen + ' referenced files. Same files by content and count: ' +
      (report.bagMatches ? 'yes' : 'no') + '.'];
  for (const row of report.findings.filter(r => r.flags.length)) {
    const suffix = row.belongsTo.length && !row.belongsTo.includes(row.slot)
      ? ' (approved for ' + row.belongsTo.map(s => JSON.stringify(s)).join(' or ') + ')' : '';
    lines.push('L' + row.line + ' ' + JSON.stringify(row.slot) + '  ' + row.flags.join(', ') + suffix);
  }
  for (const issue of report.issues) lines.push('! ' + JSON.stringify(issue));
  for (const edit of report.edits) lines.push('L' + edit.line + '  ' + edit.from + ' -> ' + edit.to);
  lines.push(report.guidance.note);
  return lines.join('\n');
}
