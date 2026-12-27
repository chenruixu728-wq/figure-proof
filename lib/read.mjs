// One Markdown file, rooted at its own directory. Never follow remote destinations.
import { fromMarkdown } from 'mdast-util-from-markdown';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { need, sha } from './common.mjs';

const MAX_IMAGE = 16 * 1024 * 1024;
const MAX_GUIDE = 2 * 1024 * 1024;
// Edit only a full reference's final [label] at its use site. Multiple
// documents may reuse a label namespace. Never alter a global definition.
export const plainLabel = s => typeof s === 'string' && /^[\p{L}\p{M}\p{N}_.-]{1,80}$/u.test(s);
export const plainURL = s => typeof s === 'string' && /^[A-Za-z0-9_.%/~+-]+$/.test(s);
const extensions = /\.(?:png|jpe?g|gif|webp|svg|avif)$/i;
const text = node => node.value ?? (node.children ?? []).map(text).join('');

export function destination(url) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return { issue: 'external' };
  if (/[?#]/.test(url)) return { issue: 'variant' };
  let name;
  try { name = decodeURIComponent(url); }
  catch { return { issue: 'path' }; }
  if (/[\\:\u0000-\u001F\u007F]/.test(name) || /%(?:2f|5c)/i.test(url)) return { issue: 'path' };
  const parts = name.split('/');
  while (parts[0] === '.') parts.shift();
  if (!parts.length || parts.some(s => !s || s === '.' || s === '..' || /[. ]$/.test(s))) {
    return { issue: 'path' };
  }
  if (!extensions.test(name)) return { issue: 'format' };
  return { parts };
}

export function readAsset(root, url) {
  const result = destination(url);
  if (result.issue) return result;
  let here = root;
  try {
    for (const part of result.parts) {
      const names = readdirSync(here);
      if (!names.includes(part)) {
        const close = names.some(n => n.normalize('NFC').toLowerCase() === part.normalize('NFC').toLowerCase());
        return { issue: close ? 'spelling' : 'missing' };
      }
      here = join(here, part);
      if (lstatSync(here).isSymbolicLink()) return { issue: 'link' };
    }
    const stat = lstatSync(here);
    if (!stat.isFile()) return { issue: 'path' };
    if (stat.size === 0) return { issue: 'empty' };
    if (stat.size > MAX_IMAGE) return { issue: 'size' };
    return { sha256: sha(readFileSync(here)), bytes: stat.size };
  } catch (e) {
    return { issue: e.code === 'ENOENT' || e.code === 'ENOTDIR' ? 'missing' : 'unreadable' };
  }
}

export function markdown(path) {
  const info = lstatSync(path);
  need(info.isFile() && info.size <= MAX_GUIDE, 'Expected a regular Markdown file up to 2 MiB');
  const bytes = readFileSync(path);
  new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return bytes.toString('utf8');
}

// Several figures can share the same H2. A caption is evidence, not an
// address: moving an entire image line must not silently move its slot too.
// Keep existing single-image keys. Reserve a suffix for within-section slots.
function numberGalleries(items, issues) {
  const groups = new Map();
  for (const item of items) {
    const list = groups.get(item.slot) ?? [];
    list.push(item);
    groups.set(item.slot, list);
  }
  for (const [heading, list] of groups) {
    if (/\[figure \d+\/\d+\]$/i.test(heading)) {
      issues.push({ line: list[0].line, issue: 'reserved-heading' });
    }
    if (list.length === 1) continue;
    const captions = new Set(), lines = new Set();
    for (const [n, item] of list.entries()) {
      const key = item.alt.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
      if (!key || captions.has(key)) issues.push({ line: item.line, issue: 'gallery-caption' });
      if (lines.has(item.line)) issues.push({ line: item.line, issue: 'gallery-line' });
      captions.add(key);
      lines.add(item.line);
      item.slot = heading + ' [figure ' + (n + 1) + '/' + list.length + ']';
    }
  }
}

// A section is independent of the order of other sections.
// Positions are UTF-16 offsets into the original string; keep line endings intact.
export function parseGuide(source, asset) {
  const bom = source.startsWith('\uFEFF') ? 1 : 0;
  const tree = fromMarkdown(source.slice(bom));
  const definitions = new Map(), collisions = new Set(), links = new Map();
  const issues = [], items = [], used = new Set();
  const flag = (n, issue) => issues.push({ line: n.position.start.line, issue });
  const visit = (n, fn) => { fn(n); for (const c of n.children ?? []) visit(c, fn); };
  visit(tree, n => {
    if (n.type === 'definition') {
      if (definitions.has(n.identifier)) collisions.add(n.identifier);
      else definitions.set(n.identifier, n);
    }
    if (n.type === 'linkReference') links.set(n.identifier, (links.get(n.identifier) ?? 0) + 1);
  });
  let slot = '';
  for (const block of tree.children) {
    if (block.type === 'heading' && block.depth <= 2) {
      slot = block.depth === 2 ? text(block).trim() : '';
      if (slot && used.has(slot)) flag(block, 'duplicate-heading');
      if (slot) used.add(slot);
    }
    visit(block, n => {
      if (n.type === 'html' && /<(?:img|picture|source)\b/i.test(n.value)) flag(n, 'html-image');
      if (n.type === 'text' && /!\[[^\]\n]*\]\s*[\[(]/.test(n.value)) flag(n, 'unresolved-markup');
      if (n.type !== 'image' && n.type !== 'imageReference') return;
      if (!slot) flag(n, 'missing-heading');
      need(items.length < 64, 'More than 64 figure references');
      const url = n.type === 'image' ? n.url : definitions.get(n.identifier)?.url;
      if (url === undefined) { flag(n, 'undefined-reference'); return; }
      const start = n.position.start.offset + bom, end = n.position.end.offset + bom;
      const raw = source.slice(start, end);
      const simple = n.type === 'image' && n.title == null &&
        raw.endsWith('](' + url + ')') && plainURL(url);
      let reference = null;
      if (n.type === 'imageReference' && n.referenceType === 'full' &&
          n.position.start.line === n.position.end.line &&
          plainLabel(n.label) && raw.endsWith('][' + n.label + ']') &&
          !collisions.has(n.identifier) && definitions.get(n.identifier).title == null) {
        reference = { label: n.label, span: [end - 1 - n.label.length, end - 1],
          definitionLine: definitions.get(n.identifier).position.start.line,
          otherLinks: links.get(n.identifier) ?? 0 };
      }
      items.push({ slot, alt: n.alt ?? '', url, line: n.position.start.line, ...asset(url),
        span: simple ? [end - 1 - url.length, end - 1] : null, reference });
    });
  }
  numberGalleries(items, issues);
  if (!items.length) issues.push({ line: 1, issue: 'no-figures' });
  // Preserve more than the figures. A text link can share a definition with an
  // image, or can wrap an image. Compare its resolved destination after editing.
  const destinations = [], records = [], linksInOrder = [];
  visit(tree, node => {
    if (node.type === 'link' || node.type === 'linkReference') {
      const dst = node.type === 'link' ? node : definitions.get(node.identifier);
      destinations.push([node.type, node.identifier ?? null, dst?.url ?? null, dst?.title ?? null]);
      linksInOrder.push({
        text: text(node), line: node.position.start.line,
        definition: node.type === 'linkReference' ? dst?.position.start.line : null,
        url: dst?.url ?? null,
      });
    }
    if (node.type === 'definition') {
      records.push(source.slice(node.position.start.offset + bom, node.position.end.offset + bom));
    }
  });
  return { items, issues, source, destinations, records, linksInOrder };
}
export function loadGuide(path) {
  const root = dirname(resolve(path));
  return parseGuide(markdown(path), url => readAsset(root, url));
}
