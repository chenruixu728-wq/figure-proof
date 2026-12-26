// HTML exports are self-contained. Include only referenced local bytes and
// only after rechecking their digest. Never fetch a missing or external URL.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { base, need, sha } from './common.mjs';
import { readAsset } from './read.mjs';

const template = name => readFileSync(join(base, 'ui', name), 'utf8');
const kinds = {svg:'svg+xml', png:'png', gif:'gif', webp:'webp', jpg:'jpeg', jpeg:'jpeg', avif:'avif'};

export function visual(sheet) {
  const data = {
    pin: sheet.pin, proof: sheet.proof, cards: sheet.plates, guide: sheet.guides,
    assets: Object.create(null), cases: [], trials: [],
  };
  let budget = 16 * 1024 * 1024;
  function record(id, path, result) {
    const {report,copy} = result;
    const dir = dirname(resolve(path));
    for (const f of report.findings) {
      if (!f.observed || data.assets[f.observed]) continue;
      const asset = readAsset(dir, f.url);
      need(asset.sha256 === f.observed, 'Asset changed during HTML export');
      if (asset.bytes > budget) continue;
      const name = decodeURIComponent(f.url);
      const bytes = readFileSync(join(dir, name));
      need(sha(bytes) === f.observed, 'Preview bytes do not match checked bytes');
      const mime = kinds[name.split('.').pop().toLowerCase()];
      need(typeof mime === 'string', 'Unexpected preview format');
      data.assets[f.observed] = 'data:image/' + mime + ';base64,' + bytes.toString('base64');
      budget -= bytes.length;
    }
    const {guidance, pack, evidence, ...compact} = report;
    data.cases.push({ id, ...compact, copy });
  }
  function render(lang = 'en') {
    const payload = JSON.stringify(data).replace(/</g, '\\u003c').replace(/&/g, '\\u0026');
    return template('desk.html')
      .replace('lang="en"', () => 'lang="' + (lang === 'zh' ? 'zh' : 'en') + '"')
      .replace('/*STYLE*/', () => template('desk.css'))
      .replace('/*SCRIPT*/', () => template('desk.js'))
      .replace('/*DATA*/', () => payload);
  }
  return { record, render, data };
}
