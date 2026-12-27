import { destination } from '../lib/read.mjs';
import { need, digest } from '../workbench/bridge.mjs';
import { openSelected, readGuide } from '../workbench/engine.mjs';
import { sheet } from './core.mjs';

export async function practice(sample) {
  const files = new Map();
  for (const [name, art] of Object.entries(sample.pictures)) {
    const bytes = Uint8Array.from(atob(art.bytes), c=>c.charCodeAt(0));
    files.set(name, new Blob([bytes]));
  }
  const {guide, sourceHash} = await readGuide(sample.draft, files);
  const context = sheet(guide, sourceHash);
  // Same order for every practice session so the exercise can be discussed by letter.
  const pictures = ['arcade','viaduct','terminal','quay','exchange'].map(name => {
    const art = sample.pictures['art/' + name + '.svg'];
    need(context.byImage.has(art.digest), 'Rebuild the sample from the original drawings.');
    return { key:art.digest, label:art.label, src:'data:image/svg+xml;base64,' + art.bytes };
  });
  return {context, pictures, example:true};
}

export function dimensions(bytes) {
  const sig = [137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82];
  need(bytes.length >= 45 && sig.every((v,i)=>bytes[i]===v), 'Choose still PNG screenshots.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint32(16), h = view.getUint32(20);
  need(w && h && w <= 8192 && h <= 8192 && w*h <= 6000000,
    'Limit each screenshot to 6 million pixels and each side to 8,192.');
  for (let i = 8; i+12 <= bytes.length;) {
    const end = i + 12 + view.getUint32(i);
    const type = view.getUint32(i+4);
    need(end <= bytes.length, 'Incomplete PNG. Select the original picture.');
    need(type !== 0x6163544c, 'Use a still PNG instead of animation.');
    if (type === 0x49454e44 && end === bytes.length) return {w,h};
    i = end;
  }
  throw Error('Check the PNG file and try again.');
}

export async function own(selection, name, valid) {
  const {guide, sourceHash} = await openSelected(selection, name);
  const context = sheet(guide, sourceHash), pictures = [];
  const root = name.slice(0, name.lastIndexOf('/')+1);
  let pixels = 0;
  try {
    for (const row of context.rows) {
      need(valid(), 'Selection changed.');
      const path = root + destination(row.url).parts.join('/');
      need(/\.png$/i.test(path), 'For your own files, use local PNG screenshots only.');
      const file = selection.entries.get(path);
      const bytes = new Uint8Array(await file.arrayBuffer());
      need(await digest(bytes) === row.sha256, 'The selected screenshot changed. Choose the files again.');
      const {w,h} = dimensions(bytes);
      pixels += w*h;
      need(pixels <= 30000000, 'Limit the full sheet to 30 million pixels.');
      const blob = new Blob([bytes], {type:'image/png'});
      const bitmap = await createImageBitmap(blob);
      try {
        need(bitmap.width * bitmap.height === w*h, 'Unexpected screenshot size.');
      } finally { bitmap.close(); }
      pictures.push({key:row.sha256, src:URL.createObjectURL(blob)});
    }
    need(valid(), 'Selection changed.');
    // Every reviewer gets a fresh display order. Records use image digests, never display letters.
    for (let i=pictures.length-1; i>0; --i) {
      const j = Math.floor(Math.random()*(i+1));
      [pictures[i], pictures[j]] = [pictures[j], pictures[i]];
    }
    return {context, pictures, example:false, selection, name};
  } catch (error) { release({pictures}); throw error; }
}

export function release(session) {
  if (session && !session.example) for (const picture of session.pictures) URL.revokeObjectURL(picture.src);
}

export async function current(session) {
  if (session.example) return;
  const {guide, sourceHash} = await openSelected(session.selection, session.name);
  const fresh = sheet(guide, sourceHash);
  need(sourceHash === session.context.sourceHash &&
    fresh.rows.every((row,i)=>row.sha256 === session.context.rows[i]?.sha256),
    'A selected file changed. Choose the folder again and redo both reviews.');
}
