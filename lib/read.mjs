// One Markdown file, rooted at its own directory. Never follow remote destinations.
import { fromMarkdown } from 'mdast-util-from-markdown';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { need, sha } from './common.mjs';

const MAX_IMAGE = 16 * 1024 * 1024;
const MAX_GUIDE = 2 * 1024 * 1024;
const extensions = /\.(?:png|jpe?g|gif|webp|svg|avif)$/i;
const text = node => node.value ?? (node.children ?? []).map(text).join('');

function destination(url) {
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

// The top-level H2 is a stable slot, even when whole image lines trade places.
// Positions are UTF-16 offsets into the original string; keep line endings intact.
export function parseGuide(source, asset) {
  const bom = source.startsWith('\uFEFF') ? 1 : 0;
  const tree = fromMarkdown(source.slice(bom));
  const definitions = new Map();
  const issues = [], items = [], used = new Set();
  const flag = (n, issue) => issues.push({ line: n.position.start.line, issue });
  const visit = (n, fn) => { fn(n); for (const c of n.children ?? []) visit(c, fn); };
  visit(tree, n => {
    if (n.type === 'definition' && !definitions.has(n.identifier)) definitions.set(n.identifier, n);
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
      if (items.some(i => i.slot === slot)) flag(n, 'multiple-figures');
      need(items.length < 64, 'More than 64 figure references');
      const url = n.type === 'image' ? n.url : definitions.get(n.identifier)?.url;
      if (url === undefined) { flag(n, 'undefined-reference'); return; }
      const start = n.position.start.offset + bom, end = n.position.end.offset + bom;
      const raw = source.slice(start, end);
      const simple = n.type === 'image' && n.title == null &&
        raw.endsWith('](' + url + ')') && /^[A-Za-z0-9_.%/~+-]+$/.test(url);
      items.push({ slot, alt: n.alt ?? '', url, line: n.position.start.line, ...asset(url),
        span: simple ? [end - 1 - url.length, end - 1] : null });
    });
  }
  if (!items.length) issues.push({ line: 1, issue: 'no-figures' });
  return { items, issues, source };
}
export function loadGuide(path) {
  const root = dirname(resolve(path));
  return parseGuide(markdown(path), url => readAsset(root, url));
}
