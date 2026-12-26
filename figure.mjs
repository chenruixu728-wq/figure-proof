#!/usr/bin/env node
import { dirname, extname, join, resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { base, format, json, need } from './lib/common.mjs';
import { inspect } from './lib/knolo.mjs';
import { visual } from './lib/html.mjs';
import { assess, summary } from './lib/report.mjs';
import { freeze } from './scripts/build.mjs';

const help = [
  'node figure.mjs freeze <approved.md> <new-pack-dir>',
  'node figure.mjs check <candidate.md> [--pack dir --pin expected-sha256] [--json] [--preview new-file.md | --html new-file.html]',
  'An HTML report can contain local images and proposed text. Treat it as private.',
  'Defaults to the Harbour Lines edition. Exit codes: 0 match, 1 editor review, 2 input or verification error.',
  'Freeze copies headings, image descriptions, URLs and file digests into an editorial pack. Keep private editions local.',
].join('\n');

async function main([command, path, ...options]) {
  if (!command || command === '--help') { console.log(help); return; }
  need(path && /\.md$/i.test(path), help);
  if (command === 'freeze') {
    need(options.length === 1 && !options[0].startsWith('-'), help);
    const sheet = await freeze(path, options[0]);
    console.log(format(sheet.pin).trimEnd());
    return;
  }
  need(command === 'check', help);
  const flags = new Map();
  while (options.length) {
    const key = options.shift();
    need(!flags.has(key) && ['--json', '--pack', '--pin', '--preview', '--html'].includes(key), help);
    if (key === '--json') flags.set(key, true);
    else {
      const value = options.shift();
      need(value && !value.startsWith('--'), help);
      flags.set(key, value);
    }
  }
  need(flags.has('--pack') === flags.has('--pin'), 'Supply both --pack and --pin for a custom edition');
  need(!(flags.has('--html') && flags.has('--preview')), 'Choose one file output at a time');
  const pack = flags.get('--pack') ?? join(base, 'pack');
  const trusted = flags.get('--pin') ?? json(join(base, 'edition.json')).sha256;
  const sheet = await inspect(pack, trusted);
  const {report, copy} = assess(path, sheet);
  if (flags.has('--html')) {
    const target = resolve(flags.get('--html'));
    need(extname(target).toLowerCase() === '.html', 'Expected a new .html file');
    const view = visual(sheet);
    view.record('local', path, {report,copy});
    writeFileSync(target, view.render(), {flag:'wx'});
  }
  if (flags.has('--preview')) {
    need(copy !== undefined, 'No unique relink preview available. Check without --preview for details.');
    const out = resolve(flags.get('--preview'));
    need(dirname(out) === dirname(resolve(path)) && extname(out).toLowerCase() === '.md',
      'A preview must be a new .md file beside the candidate');
    writeFileSync(out, copy, {flag:'wx'});
  }
  console.log(flags.has('--json') ? format(report).trimEnd() : summary(report));
  if (report.decision !== 'match') process.exitCode = 1;
}
main(process.argv.slice(2)).catch(e => {
  console.error('Figureproof: ' + e.message);
  process.exitCode = 2;
});
