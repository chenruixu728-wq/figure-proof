import { isDeepStrictEqual } from 'node:util';
import { dirname, resolve } from 'node:path';
import { explainOmissions } from './omissions.mjs';
import { comparePositions, preview } from './compare.mjs';
import { need, sha } from './common.mjs';
import { loadGuide, parseGuide, readAsset } from './read.mjs';

export function assess(path, sheet) {
  const guide = loadGuide(path);
  const report = comparePositions(guide, sheet.plates);
  const lookup = new Map(sheet.plates.map(p => [p.slot, p.objectId]));
  for (const row of report.findings) row.bindingId = lookup.get(row.slot) ?? null;
  let copy;
  if (report.decision === 'relink') {
    copy = preview(guide.source, report);
    const root = dirname(resolve(path));
    const revised = parseGuide(copy, dest => readAsset(root, dest));
    const again = comparePositions(revised, sheet.plates);
    need(isDeepStrictEqual(guide.destinations, revised.destinations) &&
      isDeepStrictEqual(guide.records, revised.records), 'A non-image link or definition changed');
    if (guide.destinations.length || guide.records.length) report.preserved = {
      links: guide.destinations.length, definitions: guide.records.length,
      linksSha256: sha(JSON.stringify(guide.destinations)),
      definitionsSha256: sha(JSON.stringify(guide.records)),
    };
    need(again.decision === 'match', 'Candidate did not pass a second read of every asset');
    report.candidateSha256 = sha(copy);
  }
  // Preserve the exact positional comparison in v1 handoffs. The local
  // explanation uses the same read and can never change a decision.
  const positions = { version: 'figureproof-report-v1', ...report, guidance: sheet.guides[report.decision],
    pack: sheet.pin, evidence: sheet.proof };
  return { report:explainOmissions(positions, sheet.plates), positions, copy };
}

export function summary(report) {
  const lines = [report.decision.toUpperCase() + '  ' + report.guidance.title,
    'Read ' + report.readable + '/' + report.seen + ' referenced files. Same files by content and count: ' +
      (report.bagMatches ? 'yes' : 'no') + '.'];
  for (const g of report.galleries ?? []) {
    lines.push(JSON.stringify(g.heading) + ': ' + g.retained + ' of ' + g.approved +
      ' pictures still match by caption and content, in order. Check the omitted references below.');
  }
  for (const row of report.findings.filter(r => r.flags.length)) {
    const suffix = row.belongsTo.length && !row.belongsTo.includes(row.slot)
      ? ' (approved for ' + row.belongsTo.map(s => JSON.stringify(s)).join(' or ') + ')' : '';
    lines.push('L' + row.line + ' ' + JSON.stringify(row.slot) + '  ' + row.flags.join(', ') + suffix);
  }
  for (const issue of report.issues) {
    if (issue.issue === 'gallery-size') {
      lines.push('! ' + JSON.stringify(issue.slot) + ' has ' + issue.submitted + ' references, previously ' +
        issue.approved + '. Check the whole group. Individual positions are uncertain.');
    } else lines.push('! ' + JSON.stringify(issue));
  }
  for (const e of report.edits) {
    lines.push('L' + e.line + '  ' + (e.kind === 'label'
      ? '[' + e.from + '] -> [' + e.to + '] at image use only' : e.from + ' -> ' + e.to));
  }
  if (report.preserved) lines.push('Unchanged: ' + report.preserved.links + ' link destinations and ' +
    report.preserved.definitions + ' definitions.');
  lines.push(report.guidance.note);
  return lines.join('\n');
}
