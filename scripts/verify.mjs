import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { base, json, need } from '../lib/common.mjs';
import { loadGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';
import { makeCards } from '../lib/cards.mjs';
import { inspect } from '../lib/knolo.mjs';

const path = join(base, 'pack');
const pin = json(join(base, 'edition.json'));
const sheet = await inspect(path, pin.sha256);
need(isDeepStrictEqual(sheet.pin, pin), 'Edition does not match delivery');
const rows = rowsOf(loadGuide(join(base, 'sample', 'approved.md')));
need(isDeepStrictEqual(rows, sheet.plates.map(({objectId, ...rest}) => rest)), 'Source differs from retrieved figures');
for (const [name, content] of makeCards(rows)) {
  need(readFileSync(join(path, 'cards', name, 'SKILL.md'), 'utf8') === content, 'Card drift: ' + name);
}
console.log('Pinned V5 edition: ' + pin.sha256);
for (const [name, item] of Object.entries(sheet.proof)) {
  console.log(name + '  ' + item.count + ' objects  ' + item.receiptId +
    '   verify=allow   cite=' + item.bundleSha256);
}
console.log('Replayed both lookups over MCP and read every card. Editorial review remains a separate step.');
