// A small, sequential MCP client for one local, read-only Knolo process.
// Only the fixed initialize/list/tools messages described here are sent.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';

export async function withServer(bin, config, env, run) {
  const child = spawn(process.execPath, [bin, '--config', resolve(config)], {
    env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  });
  let seq = 0, stopped = false, diagnostic = '';
  const waiting = new Map();
  const closed = new Promise(resolve => child.once('close', resolve));
  function fail(err) {
    stopped = true;
    for (const cb of waiting.values()) cb(err);
    waiting.clear();
  }
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-1500); });
  child.once('error', fail);
  child.stdin.on('error', fail);
  child.once('close', code => fail(new Error('Knolo exited (' + code + ') ' + diagnostic)));
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('line', line => {
    let message;
    try { message = JSON.parse(line); }
    catch { fail(new Error('Knolo emitted invalid JSON')); return; }
    if (message.method || !waiting.has(message.id)) return;
    const done = waiting.get(message.id);
    waiting.delete(message.id);
    done(message.error ? new Error(JSON.stringify(message.error)) : null, message.result);
  });
  const send = payload => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...payload }) + '\n');
  function request(method, params) {
    if (stopped) throw new Error('Server is no longer running: ' + diagnostic);
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error('No response after 30s: ' + method + ' ' + diagnostic));
      }, 30000);
      waiting.set(id, (error, result) => {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result);
      });
      send({ id, method, params });
    });
  }
  try {
    const hello = await request('initialize', {
      protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'figure-proof', version: '1.0.0' },
    });
    send({ method: 'notifications/initialized', params: {} });
    const { tools } = await request('tools/list', {});
    const call = async (name, args) => {
      if (!['knolo_search', 'knolo_get', 'knolo_status', 'knolo_verify'].includes(name) ||
          !tools.some(t => t.name === name)) throw new Error('Unsupported MCP tool: ' + name);
      const result = await request('tools/call', { name, arguments: args });
      if (result.isError) throw new Error(name + ': ' + JSON.stringify(result.content).slice(0, 360));
      return result.structuredContent ?? JSON.parse(result.content[0].text);
    };
    return await run({ call, tools, hello });
  } finally {
    child.stdin.end();
    const kill = setTimeout(() => child.kill(), 2000);
    await closed;
    clearTimeout(kill);
    lines.close();
  }
}
