import { need, sha } from './common.mjs';

export function rowsOf(guide) {
  need(!guide.issues.length, 'Guide structure needs review: ' + JSON.stringify(guide.issues));
  need(guide.items.length > 0 && guide.items.length <= 24, 'Approve 1–24 figures per guide');
  return guide.items.map(({slot, alt, url, sha256, issue}, i) => {
    need(!issue, 'Cannot approve figure ' + (i + 1) + ': ' + issue);
    need(alt.trim() && slot.trim(), 'Both heading and alt text are required');
    need(slot.length <= 100 && alt.length <= 180 && url.length <= 180, 'Use a shorter heading, alt text or URL');
    return { index: i + 1, slot, alt, url, sha256 };
  });
}

export function compare(guide, expected) {
  const issues = guide.issues.slice();
  const bySlot = new Map(expected.map(x => [x.slot, x]));
  need(expected.length && bySlot.size === expected.length, 'Expected a nonempty set of unique approved headings');
  const byDigest = new Map();
  for (const plate of expected) {
    const group = byDigest.get(plate.sha256) ?? [];
    group.push(plate.slot);
    byDigest.set(plate.sha256, group);
  }
  const urls = new Map();
  for (const item of guide.items) {
    if (!item.sha256) continue;
    const seen = urls.get(item.sha256) ?? [];
    seen.push(item.url);
    urls.set(item.sha256, seen);
  }
  const findings = guide.items.map(item => {
    const plate = bySlot.get(item.slot);
    const flags = [];
    if (!plate) flags.push('unexpected');
    if (item.issue) flags.push(item.issue);
    if (plate && item.alt !== plate.alt) flags.push('alt');
    if (plate && !item.issue && item.sha256 !== plate.sha256) {
      flags.push(byDigest.has(item.sha256) ? 'misplaced' : 'changed');
    }
    return { slot: item.slot, line: item.line, url: item.url, alt: item.alt,
      observed: item.sha256 ?? null, expected: plate?.sha256 ?? null,
      belongsTo: byDigest.get(item.sha256) ?? [], flags };
  });
  for (const plate of expected) {
    if (!guide.items.some(x => x.slot === plate.slot)) issues.push({slot: plate.slot, issue: 'omitted'});
  }
  const clean = !issues.length && findings.every(row => !row.flags.length);
  const bagMatches = expected.length === guide.items.length &&
    [...byDigest].every(([key, slots]) => urls.get(key)?.length === slots.length);
  const distinct = byDigest.size === expected.length;
  const misplaced = findings.filter(x => x.flags.includes('misplaced'));
  // All positions must be accounted for. Never use a fuzzy, filename or
  // nearest-neighbour match. A file can change even if its name stays put.
  const canRepair = !issues.length && bagMatches && distinct && misplaced.length >= 2 &&
    findings.every((row, i) => !row.flags.length || (
      row.flags.length === 1 && row.flags[0] === 'misplaced' && guide.items[i].span &&
      /^[A-Za-z0-9_.%/~+-]+$/.test(urls.get(row.expected)[0])
    ));
  const edits = [];
  if (canRepair) {
    for (const [i, row] of findings.entries()) {
      if (!row.flags.length) continue;
      const [start, end] = guide.items[i].span;
      edits.push({line: row.line, start, end, from: row.url, to: urls.get(row.expected)[0]});
    }
  }
  return {
    decision: clean ? 'match' : canRepair ? 'relink' : 'review',
    sourceSha256: sha(guide.source),
    seen: guide.items.length, readable: guide.items.filter(x => x.sha256).length,
    approved: expected.length, bagMatches, distinct, findings, issues, edits,
  };
}

export function preview(source, report) {
  need(report.decision === 'relink' && report.edits.length > 0, 'Nothing suitable for relinking');
  need(sha(source) === report.sourceSha256, 'Source changed after comparison');
  let copy = source;
  for (const edit of [...report.edits].sort((a,b) => b.start - a.start)) {
    need(copy.slice(edit.start, edit.end) === edit.from, 'Edit position no longer agrees');
    copy = copy.slice(0, edit.start) + edit.to + copy.slice(edit.end);
  }
  return copy;
}
