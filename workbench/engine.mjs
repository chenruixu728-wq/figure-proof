// Same Markdown parser, comparison and guarded splice as the CLI. The browser only supplies files.
import { parseGuide, destination } from '../lib/read.mjs';
import { compare, preview, rowsOf } from '../lib/compare.mjs';
import { compareLinks } from '../lib/links.mjs';
import { need, digest, withText } from './bridge.mjs';

const encoder = new TextEncoder();
const MAX_DOC = 256 * 1024;
const MAX_FILE = 16 * 1024 * 1024;
const MAX_TOTAL = 64 * 1024 * 1024;
const folded = s => s.normalize('NFC').toLowerCase();
const md = name => /\.(?:md|markdown)$/i.test(name);
const image = name => /\.(?:png|jpe?g|gif|webp|svg|avif)$/i.test(name);

export function collect(files) {
  need(files.length > 0 && files.length <= 512, 'Choose a small copy with 1–512 files.');
  const entries = new Map(), guides = [];
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (!md(path) && !image(path)) continue;
    const parts = path.split('/');
    need(!parts.some(p => !p || p==='.' || p==='..' || /[\\:\u0000-\u001F\u007F]/u.test(p)),
      'Unexpected file path. Select the guide and figures in a clean folder.');
    need(!entries.has(path), 'Duplicate file names. Choose the folder to retain relative paths.');
    entries.set(path, file);
    if (md(path)) guides.push(path);
  }
  need(guides.length, 'Choose a Markdown guide with the extension .md or .markdown.');
  return { entries, guides: guides.sort() };
}
async function bytesOf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  need(bytes.byteLength === file.size, 'A selected file changed. Select it again.');
  return bytes;
}
export async function openSelected(selection, name) {
  need(selection?.guides.includes(name), 'Select the Markdown file to compare.');
  const file=selection.entries.get(name);
  need(file.size <= MAX_DOC, 'Use a guide of 256 KiB or less in the browser.');
  // Preserve a leading BOM and all line endings so offsets and saved bytes agree.
  const text=new TextDecoder('utf-8',{fatal:true, ignoreBOM:true}).decode(await bytesOf(file));
  return readGuide(text, selection.entries, name.slice(0, name.lastIndexOf('/') + 1));
}

async function gather(url, files, root, budget) {
  const ref = destination(url);
  if (ref.issue) return ref;
  const path = root + ref.parts.join('/');
  if (!files.has(path)) {
    for (let i=1; i<=ref.parts.length; i++) {
      const part=root+ref.parts.slice(0,i).join('/');
      const matches=s=>s===part || s.startsWith(part+'/');
      if (![...files.keys()].some(matches)) {
        const wish=folded(part);
        return { issue:[...files.keys()].some(p => folded(p)===wish || folded(p).startsWith(wish+'/')) ?
          'spelling' : 'missing' };
      }
    }
    return { issue:'path' };
  }
  const file=files.get(path);
  if (file.size === 0) return { issue:'empty' };
  if (file.size > MAX_FILE) return { issue:'size' };
  if (budget.known.has(path)) return budget.known.get(path);
  budget.remaining -= file.size;
  need(budget.remaining >= 0, 'The figures exceed 64 MiB for this guide. Use the CLI.');
  const info = { sha256: await digest(await bytesOf(file)), bytes: file.size };
  budget.known.set(path, info);
  return info;
}
export async function readGuide(source, files, root='') {
  const bytes=encoder.encode(source);
  need(bytes.length <= MAX_DOC, 'Use a guide of 256 KiB or less in the browser.');
  const guide=parseGuide(source, () => ({}));
  const budget={remaining:MAX_TOTAL,known:new Map()};
  const resolved=new Map();
  for (const item of guide.items) {
    if (!resolved.has(item.url)) resolved.set(item.url, await gather(item.url, files, root, budget));
    Object.assign(item, resolved.get(item.url));
  }
  const sourceHash=await digest(bytes);
  return { guide, sourceHash, resolved };
}
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export function localSheet(before) {
  const plates=rowsOf(before.guide);
  return { ...before, plates, origin:'local' };
}
export function pinnedSheet(before, plates) {
  const sheet=localSheet(before);
  const expected=plates.map(({index,slot,alt,url,sha256}) => ({index,slot,alt,url,sha256}));
  need(same(sheet.plates,expected), 'The supplied sample no longer matches the retrieved cards.');
  return { ...before, plates, origin:'pinned' };
}

export async function assess(sheet, draft) {
  const { guide, sourceHash, resolved }=draft, {plates}=sheet;
  const run=(g,h) => withText(g.source,h,()=>compare(g,plates));
  const report=run(guide,sourceHash);
  const links=compareLinks(sheet.guide,guide);
  // A figure match alone can hide a broken text link. Require an ordinary-link check too.
  const stable=links !== null && same(sheet.guide.destinations,guide.destinations);
  const result={ report, links, stable, proposal:null, decision:stable?report.decision:'review',
    method:sheet.origin, before:sheet.sourceHash, after:sourceHash };
  if (result.decision !== 'relink') return result;
  const proposal=withText(guide.source,sourceHash,()=>preview(guide.source,report));
  const reparsed=parseGuide(proposal, url => {
    need(resolved.has(url), 'The repair introduced an unexamined file.');
    return resolved.get(url);
  });
  const finalHash=await digest(encoder.encode(proposal));
  const final=run(reparsed,finalHash);
  need(final.decision === 'match', 'The proposed document did not pass the second comparison.');
  need(same(guide.records,reparsed.records) && same(guide.destinations,reparsed.destinations),
    'The proposed document changed a definition or text link.');
  need(same(guide.linksInOrder,reparsed.linksInOrder), 'A text link changed. Review by hand.');
  return { ...result, proposal, finalHash };
}
