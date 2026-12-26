import { need } from './common.mjs';

// Compact records keep each decision in one Knolo object. A regular agent
// can read the surrounding instructions without interpreting the JSON.
const playbook = [
  ['match', 'Ready for visual review',
    'Check each heading, caption and exact file against its approved figure. Moved files may have new paths. A match covers this edition only. A person still needs to review the design and the facts.'],
  ['relink', 'Propose a reversible change',
    'Every expected file is present once, but at least two occupy the wrong slots. Display the changed destinations, preserve all prose and recheck the candidate copy. Never overwrite the submitted guide.'],
  ['review', 'Stop and ask the editor',
    'Do not guess a repair for a missing, remote, altered or ambiguous figure. Ask for the original export or a fresh review. A known filename and a valid lookup receipt cannot approve different bytes.'],
];
const encode = (title, info, data) => '# ' + title + '\n\n' + info + '\n\nFP1 ' + JSON.stringify(data) + '\n';
export function makeCards(plates) {
  const cards = new Map();
  cards.set('index', encode('Figureproof binding index',
    'Match a figure inside its own level-two section. File order is incidental. Use the complete set of plates for a decision.',
    { kind: 'index', count: plates.length }));
  for (const plate of plates) {
    const id = String(plate.index).padStart(2, '0');
    cards.set('plate-' + id, encode('Figureproof binding ' + id + ' / ' + plate.slot,
      'Approved description: ' + plate.alt + '. Compare the bytes of the local file, even when the filename looks right.',
      { kind: 'plate', ...plate }));
  }
  for (const [decision, title, note] of playbook) {
    cards.set('guide-' + decision, encode('Figureproof guidance / ' + title,
      note, { kind: 'guide', decision, title, note }));
  }
  return cards;
}
export const requests = Object.freeze({
  sheet: 'figureproof binding',
  desk: 'figureproof guidance',
});
const safeText = s => typeof s === 'string' && s.trim() && !/[\u0000-\u001F\u007F]/.test(s);
export function decodeCards(chunks) {
  const plates = [], guides = Object.create(null);
  // Search results can overlap. A heading or caption
  // with "guidance" can also put a binding in the guidance result. Keep
  // both full receipts. Only fold a second read of the same binding.
  const sheet = new Map(), desk = new Set();
  for (const {group, objectId, content} of chunks) {
    need(safeText(objectId), 'Missing card ID');
    if (group === 'sheet') {
      need(!sheet.has(objectId), 'Unexpected duplicate binding hit');
      sheet.set(objectId, content);
    } else {
      need(group === 'desk' && !desk.has(objectId), 'Unexpected or duplicate guidance hit');
      desk.add(objectId);
    }
  }
  let count;
  for (const chunk of chunks) {
    const lines = chunk.content.split('\n').filter(l => l.startsWith('FP1 '));
    need(lines.length === 1, 'Expected one complete card per result');
    const row = JSON.parse(lines[0].slice(4));
    if (chunk.group === 'desk' && sheet.has(chunk.objectId)) {
      need(row.kind === 'plate' && sheet.get(chunk.objectId) === chunk.content,
        'Expected an exact repeat of a figure binding');
    } else if (row.kind === 'index' && chunk.group === 'sheet') {
      need(count === undefined && Number.isInteger(row.count) && row.count > 0 && row.count <= 24,
        'Invalid or duplicate index');
      count = row.count;
    } else if (row.kind === 'plate' && chunk.group === 'sheet') {
      need([row.slot, row.alt, row.url, row.sha256].every(safeText) && /^[0-9a-f]{64}$/.test(row.sha256),
        'Invalid figure data');
      plates.push({ index: row.index, slot: row.slot, alt: row.alt, url: row.url,
        sha256: row.sha256, objectId: chunk.objectId });
    } else if (row.kind === 'guide' && chunk.group === 'desk') {
      need(playbook.some(([k]) => row.decision === k) && !guides[row.decision] &&
        safeText(row.title) && safeText(row.note), 'Invalid or duplicate guidance');
      guides[row.decision] = { title: row.title, note: row.note, objectId: chunk.objectId };
    } else {
      throw new Error('Unexpected card for ' + chunk.group);
    }
  }
  plates.sort((a,b) => a.index - b.index);
  need(plates.length === count && plates.every((r, i) => r.index === i + 1) &&
    new Set(plates.map(p => p.slot)).size === count, 'Incomplete plate set');
  need(Object.keys(guides).length === playbook.length, 'Incomplete playbook');
  return { plates, guides };
}
