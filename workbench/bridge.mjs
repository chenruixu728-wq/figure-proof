// compare() and preview() are synchronous. Supply their exact source digest only for that call.
let scope;
export function need(test, reason) {
  if (!test) throw new Error(reason);
}
export function sha(source) {
  need(scope && source === scope.source, 'Unexpected document in digest check');
  return scope.digest;
}
export function withText(source, digest, action) {
  need(!scope && /^[a-f0-9]{64}$/.test(digest), 'Invalid document digest');
  scope = { source, digest };
  try { return action(); } finally { scope = undefined; }
}
export async function digest(bytes) {
  need(globalThis.crypto?.subtle, 'Open on HTTPS or use a modern browser with local Web Crypto.');
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result), n => n.toString(16).padStart(2, '0')).join('');
}
