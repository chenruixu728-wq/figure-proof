import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { base, sha } from '../lib/common.mjs';
import { loadGuide, parseGuide, readAsset } from '../lib/read.mjs';
import { compare, preview, rowsOf } from '../lib/compare.mjs';
import { exercise } from '../lib/permutations.mjs';

const root = join(base, 'sample');
const read = url => readAsset(root, url);
const good = loadGuide(join(root, 'approved.md')).source;
const rows = rowsOf(parseGuide(good, read));
const switched = loadGuide(join(root, 'swapped.md')).source;
const inspect = (s, get = read) => compare(parseGuide(s, get), rows);
const manual = result => {
  assert.equal(result.decision, 'review');
  assert.deepEqual(result.edits, []);
};

test('5! permutations preserve every file and restore the exact source bytes', () => {
  const r = exercise(good, rows, read);
  assert.equal(new Set(r.examples.map(i => i.order)).size, 120);
  assert.deepEqual(r.histogram, [1, 0, 10, 20, 45, 44]);
});
test('the same problem is found when filenames stay fixed and the bytes trade places', () => {
  const bytes = u => read(u === rows[1].url ? rows[2].url : u === rows[2].url ? rows[1].url : u);
  const result = inspect(good, bytes);
  assert.equal(result.decision, 'relink');
  assert.deepEqual(result.edits.map(e => e.line), [15, 21]);
  assert.equal(inspect(preview(good, result), bytes).decision, 'match');
});
test('unrelated prose, emoji, BOM and CRLF survive a repair', () => {
  const wrap = s => '\uFEFF' + s.replace('pocket guide', '小册子 🚋').replaceAll('\n', '\r\n');
  assert.equal(preview(wrap(switched), inspect(wrap(switched))), wrap(good));
  assert.throws(() => preview(switched + 'x', inspect(switched)), /Source changed/);
});
test('heading identity survives a reorder of intact sections', () => {
  const [intro, ...parts] = good.split('\n## ');
  const moved = [intro, ...parts.reverse().map(i => i.trimEnd() + '\n')].join('\n## ');
  assert.equal(inspect(moved).decision, 'match');
});
test('moving caption and image together is held for the editor', () => {
  const images = good.match(/^!\[.*$/gm);
  const tmp = good.replace(images[1], '%%%').replace(images[2], images[1]).replace('%%%', images[2]);
  const r = inspect(tmp);
  manual(r);
  assert.equal(r.bagMatches, true);
  assert.deepEqual(r.findings[1].flags, ['alt', 'misplaced']);
});
test('a prose-only correction to alt text never triggers a rewrite', () => {
  const r = inspect(good.replace('shared white ring', 'white ring'));
  manual(r);
  assert.deepEqual(r.findings[1].flags, ['alt']);
});
test('same names with different bytes require a new review', () => {
  const r = inspect(switched, u => u === 'art/quay.svg' ? {sha256:sha('new')} : read(u));
  manual(r);
  assert.equal(r.readable, 5);
  assert.equal(r.bagMatches, false);
  assert.deepEqual(r.findings[0].flags, ['changed']);
});
test('duplicate candidates cannot substitute for a missing figure', () => {
  const r = inspect(switched.replace('art/arcade.svg', 'art/quay.svg'));
  manual(r);
  assert.equal(r.readable, 5);
  assert.equal(r.bagMatches, false);
});
test('duplicates approved intentionally are fine in place, ambiguous out of place', () => {
  const duplicate = good.replace('art/terminal.svg', 'art/quay.svg');
  const approved = rowsOf(parseGuide(duplicate, read));
  assert.equal(compare(parseGuide(duplicate, read), approved).decision, 'match');
  const r = compare(parseGuide(switched.replace('art/terminal.svg', 'art/quay.svg'), read), approved);
  assert.equal(r.bagMatches, true);
  assert.equal(r.distinct, false);
  manual(r);
});
test('new URL, unchanged bytes; repository spelling is portable', () => {
  for (const url of ['./art/harbour.svg', 'art/%71uay.svg']) {
    assert.equal(inspect(good.replace('art/quay.svg', url)).decision, 'match');
  }
  assert.equal(read('art/Quay.svg').issue, 'spelling');
  assert.equal(read('art/ghost.svg').issue, 'missing');
});
test('unsupported paths and remote references stay out of automatic previews', () => {
  for (const [url, issue] of [['https://example.invalid/chart.png','external'], ['//example.invalid/img.jpg','external'],
    ['../other.svg','path'], ['art/%2E%2E/other.svg','path'], ['x%ZZ.png','path'],
    ['art/quay.svg#view','variant'], ['art/extra.txt','format']]) {
    assert.equal(read(url).issue, issue);
    manual(inspect(switched.replace('art/quay.svg',url)));
  }
});
test('missing, extra, removed, unanchored and repeated sections do not silently pass', () => {
  for (const s of [good.split('## Turn back')[0], good.replace('## Stay aboard', '# Stay aboard'),
    good.replace('## Turn back', '## Stay aboard'), good.replace('## Walk between stops', '## Walk'),
    good + '\n![](art/quay.svg)\n', good + '\n## Unexpected\n\n![u](art/quay.svg)\n', '', good + '\n<img src="extra.png">\n',
    good + '\n![cover][absent]\n']) manual(inspect(s));
});
test('fenced Markdown, inline code and comments are not counted as figures', () => {
  const r = inspect(good + '\n~~~md\n![cover](bad.png)\n~~~\n\n\u0060![x](x)\u0060\n\n<!-- ![x](y) -->\n');
  assert.equal(r.seen, 5);
  assert.equal(r.decision, 'match');
});
test('reference-style images and titles are readable; ambiguous edits stay manual', () => {
  const ref = s => s.replace('](art/exchange.svg)', '][stop]') + '\n[stop]: art/exchange.svg\n';
  const title = s => s.replace('](art/exchange.svg)', '](art/exchange.svg "Station details")');
  for (const make of [ref, title]) {
    assert.equal(inspect(make(good)).decision, 'match');
    manual(inspect(make(switched)));
  }
});
test('freeze refuses unsupported and unreviewable guides', () => {
  for (const s of [good.replace('art/arcade.svg', 'art/missing.svg'), good.replace(rows[0].alt, ''), '## Empty\n']) {
    assert.throws(() => rowsOf(parseGuide(s, read)));
  }
});
