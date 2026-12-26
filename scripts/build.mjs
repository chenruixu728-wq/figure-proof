import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { base, format, need, write } from '../lib/common.mjs';
import { loadGuide } from '../lib/read.mjs';
import { rowsOf } from '../lib/compare.mjs';
import { buildPack, inspect } from '../lib/knolo.mjs';

export async function freeze(markdown, dir) {
  const rows = rowsOf(loadGuide(markdown));
  const pin = buildPack(rows, dir);
  const checked = await inspect(dir, pin.sha256, join(dir, 'evidence'));
  const fromAnswers = checked.plates.map(({objectId, ...rest}) => rest);
  need(isDeepStrictEqual(rows, fromAnswers), 'Source figures disagree with mounted pack');
  return checked;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const release = await freeze(join(base, 'sample', 'approved.md'), join(base, 'pack'));
  write(join(base, 'edition.json'), format(release.pin));
  console.log(format(release.pin));
}
