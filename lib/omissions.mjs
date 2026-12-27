// The literal comparison keys a gallery by its length and position. Dropping
// one line changes every key. Explain an ordered deletion only after the
// comparison has already refused to write a proposal.
const suffix = / \[figure \d+\/\d+\]$/;
function bySection(rows) {
  const groups = new Map();
  for (const row of rows) {
    const heading = row.slot.replace(suffix, '');
    const group = groups.get(heading) ?? [];
    group.push(row);
    groups.set(heading, group);
  }
  return groups;
}

export function explainOmissions(report, plates) {
  if (report.decision !== 'review' || report.edits.length ||
      !report.issues.length || report.issues.some(i => i.issue !== 'omitted')) return report;

  const before = bySection(plates), after = bySection(report.findings);
  const uncertain = new Map(), groups = [];
  const retained = new Map(), matched = new Set(), omitted = new Map(), galleries = [];
  for (const [heading, full] of before) {
    const draft = after.get(heading);
    if (!draft || draft.length === full.length || !draft.every(r => r.flags.includes('unexpected'))) continue;
    // Do not align renamed headings, duplicate evidence, partial reads,
    // reorders or edited captions. Filenames need not stay the same.
    const positions = draft.map(r => full.findIndex(p => p.alt === r.alt && p.sha256 === r.observed));
    const subset = draft.length < full.length &&
      new Set(full.map(p => p.sha256)).size === full.length &&
      new Set(full.map(p => p.alt)).size === full.length &&
      draft.every(r => r.flags.length === 1) &&
      positions.every((n,i) => n >= 0 && (!i || n > positions[i-1]));
    if (!subset) {
      // We know only the counts. Do not call every reference missing or
      // discard an independent warning about an unreadable local file.
      groups.push({issue:'gallery-size', slot:heading, line:draft[0].line,
        approved:full.length, submitted:draft.length});
      for (const p of full) matched.add(p.slot);
      for (const row of draft) uncertain.set(row,{
        ...row, flags:row.flags.map(f => f === 'unexpected' ? 'check-position' : f),
      });
      continue;
    }

    draft.forEach((row,i) => {
      const card = full[positions[i]];
      matched.add(card.slot);
      retained.set(row, {
        ...row, slot:card.slot, draftSlot:row.slot, expected:card.sha256, flags:[],
        ...('bindingId' in row ? {bindingId:card.objectId ?? null} : {}),
      });
    });
    const gaps = full.filter(card => !matched.has(card.slot));
    for (const card of gaps) omitted.set(card.slot, card);
    galleries.push({heading, approved:full.length, retained:draft.length, missing:gaps.map(c => c.slot)});
  }
  if (!galleries.length && !groups.length) return report;

  return {
    ...report, ...(galleries.length ? { galleries } : {}),
    findings:report.findings.map(row => retained.get(row) ?? uncertain.get(row) ?? row),
    issues:report.issues.filter(i => !matched.has(i.slot)).map(issue => {
      const card = omitted.get(issue.slot);
      return card ? {...issue, alt:card.alt, url:card.url} : issue;
    }).concat(groups),
  };
}
