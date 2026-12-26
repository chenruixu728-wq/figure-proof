import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

export const base = fileURLToPath(new URL('../', import.meta.url));
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = path => JSON.parse(readFileSync(path, 'utf8'));
export const format = data => JSON.stringify(data, null, 2) + '\n';
export function write(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
export function need(test, reason) {
  if (!test) throw new Error(reason);
}
export function fresh(name) {
  const dir = resolve(name);
  mkdirSync(dirname(dir), { recursive: true });
  mkdirSync(dir);
  return dir;
}
export function scratch() {
  return mkdtempSync(join(tmpdir(), 'figure-proof-'));
}
export function localEnv(home) {
  const keep = ['SystemRoot', 'WINDIR', 'COMSPEC', 'LANG', 'LC_ALL', 'PATH'];
  const env = Object.fromEntries(keep.filter(key => process.env[key]).map(key => [key, process.env[key]]));
  return { ...env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, APPDATA: home,
    XDG_CONFIG_HOME: home, TEMP: home, TMP: home, TMPDIR: home, NO_COLOR: '1' };
}
