// Fixed system commands. None of them takes text from the interface.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { UserError } from './lib/http.js';
import { childEnv, powershell, system32, unpacked } from './lib/host.js';

const run = promisify(execFile);
const TYPES = /** @type {Record<number, string>} */ ({
  1: 'A',
  2: 'NS',
  5: 'CNAME',
  6: 'SOA',
  12: 'PTR',
  15: 'MX',
  16: 'TXT',
  28: 'AAAA',
  33: 'SRV',
  65: 'HTTPS',
});
/** @typedef {{name: string, type: string, ttl: number, data: string, missing: boolean}} CacheEntry */

/** @returns {Promise<CacheEntry[]>} */
export async function readCache() {
  try {
    const { stdout } = await run(
      powershell(),
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        unpacked(path.join(import.meta.dirname, 'cache.ps1')),
      ],
      { windowsHide: true, timeout: 30000, maxBuffer: 32 * 1024 * 1024, env: childEnv() },
    );
    return JSON.parse(stdout || '[]').map((/** @type {any} */ e) => ({
      name: e.name,
      type: TYPES[e.type] ?? (e.type ? `TYPE${e.type}` : '-'),
      ttl: e.ttl,
      data: e.data,
      missing: e.status !== 0,
    }));
  } catch {
    throw new UserError('Windows did not return its DNS cache. The DNS Client service may be stopped.', 502);
  }
}
export async function clearCache() {
  try {
    await run(system32('ipconfig.exe'), ['/flushdns'], { windowsHide: true, timeout: 15000 });
  } catch {
    throw new UserError('Windows did not clear the DNS cache', 502);
  }
}
