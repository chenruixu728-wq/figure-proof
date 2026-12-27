// The two records describe choices, never identity, permission or authorship.
import { need } from '../lib/common.mjs';
import { compare, preview, rowsOf } from '../lib/compare.mjs';
import { parseGuide } from '../lib/read.mjs';

const format = 'figureproof-first-v1';
const session = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const hash = /^[a-f0-9]{64}$/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function sheet(guide, sourceHash) {
  need(typeof sourceHash === 'string' && hash.test(sourceHash), 'A source digest is required.');
  const rows = rowsOf(guide);
  const byImage = new Map(rows.map(row => [row.sha256, row]));
  need(byImage.size === rows.length && rows.every(row => typeof row.sha256 === 'string' && hash.test(row.sha256)),
    'Use distinct picture bytes for every caption. Reused pictures need manual review.');
  return { guide, sourceHash, rows, byImage };
}

export function issue(context, id, choices) {
  need(typeof id === 'string' && session.test(id), 'Unexpected review session.');
  need(Array.isArray(choices) && choices.length === context.rows.length &&
    new Set(choices).size === choices.length &&
    Array.from(choices).every(k => typeof k === 'string' && context.byImage.has(k)),
    'Choose each picture exactly once. Missing, repeated or changed files require a fresh review.');
  const images = context.rows.map(row=>row.sha256);
  return JSON.stringify({format, session:id, document:context.sourceHash, images, choices}) + '\n';
}

export function parse(context, record) {
  need(typeof record === 'string' && record.length <= 4096,
    'Select one original Figureproof review file, up to 4 KiB.');
  let r;
  try { r = JSON.parse(record); } catch {}
  need(r?.format === format, 'Select a first edition review JSON file.');
  need(r.document === context.sourceHash, 'Different draft. Both reviews must cover the same Markdown bytes.');
  // A swap of file contents can leave both the Markdown and the bag of picture hashes intact.
  need(same(r.images, context.rows.map(row=>row.sha256)),
    'Different picture bytes or placements. Choose the same files and make a fresh review.');
  // Re-encoding also rejects duplicate fields, unknown fields and lossy copies.
  need(record === issue(context, r.session, r.choices),
    'The review format changed. Select the original download.');
  return r;
}

export function reconcile(context, first, second) {
  const a = parse(context, first), b = parse(context, second);
  need(a.session !== b.session, 'Same session. Compare two separate reviews.');
  const conflicts = [];
  for (const [i, row] of context.rows.entries()) {
    if (a.choices[i] !== b.choices[i]) conflicts.push({line:context.guide.items[i].line,
      caption:row.alt, first:a.choices[i], second:b.choices[i]});
  }
  if (conflicts.length) return {decision:'conflict', conflicts};
  const expected = context.rows.map((r, i) => {
    const owner = context.byImage.get(a.choices[i]);
    return {...r, url:owner.url, sha256:owner.sha256};
  });
  const original = context.guide;
  const report = compare(original, expected);
  need(report.sourceSha256 === context.sourceHash, 'The original source changed.');
  if (report.decision === 'review') return {decision:'manual', conflicts:[]};
  const source = report.decision === 'match' ? original.source : preview(original.source, report);
  const bytes = new Map(context.rows.map(r => [r.url, r.sha256]));
  const parsed = parseGuide(source, url => {
    need(bytes.has(url), 'The edit introduced an unreviewed path.');
    return {sha256:bytes.get(url)};
  });
  need(same(rowsOf(parsed), expected), 'The edited captions do not match the agreed pictures.');
  need(same(parsed.destinations, original.destinations) && same(parsed.records, original.records) &&
    same(parsed.linksInOrder, original.linksInOrder),
    'The edit would change an ordinary link or a definition.');
  return { decision:'agreed', conflicts:[], expected, source, edits:report.edits,
    ordinaryLinks:parsed.destinations.length };
}
