import path from 'node:path';
import { getServers } from 'node:dns/promises';
import { isIP } from 'node:net';
import { serveApp, UserError } from './lib/http.js';
import { NativeHost } from './lib/host.js';
import { runCli } from './lib/cli.js';
import { hostname, int, list } from './lib/validate.js';
import { query } from './lib/dns-wire.js';
import { benchmark } from './benchmark.js';
import { Backup } from './backup.js';
import { clearCache, readCache } from './windows.js';
import { sampleAsk, sampleCache, sampleHost } from './sample.js';

/** @typedef {{id: string, index: number, name: string, kind: string, online: boolean, servers: string[], static4: string[], static6: string[]}} Adapter */
const ip = (/** @type {unknown} */ v) => {
  if (typeof v !== 'string' || !isIP(v)) throw new UserError('Enter DNS servers as IP addresses');
  return v;
};

/** @param {{sample?: boolean, port?: number, dataDir?: string, host?: {call: (op: string, args?: any, timeout?: number) => Promise<any>, close: () => void}}} [options] */
export async function start({ sample = false, port = 0, dataDir, host } = {}) {
  const native = host ?? (sample ? sampleHost : new NativeHost());
  const backup = new Backup(
    dataDir ??
      path.join(
        process.env.LOCALAPPDATA ?? path.join(import.meta.dirname, '..'),
        'DestructWar',
        sample ? 'DNS sample' : 'DNS',
      ),
  );
  let busy = false;
  /** @returns {Promise<Adapter[]>} */
  const adapters = () => native.call('adapters');
  /** @param {unknown} id */
  const find = async (id) => {
    const a = (await adapters()).find((x) => x.id === id);
    if (!a) throw new UserError('This network adapter is no longer connected', 404);
    return a;
  };
  /** @param {Adapter} adapter @param {string[]} servers */
  const apply = async (adapter, servers) => {
    if (busy) throw new UserError('Another change is still running', 409);
    busy = true;
    try {
      await native.call('apply', { index: adapter.index, servers }, 90000);
      const now = await find(adapter.id);
      const fixed = [...now.static4, ...now.static6];
      // Trust what Windows reports now, not that the command ended well.
      if (servers.length !== fixed.length || !servers.every((s) => fixed.some((f) => same(f, s))))
        throw new UserError('Windows accepted the command, but the settings do not match. Check the adapter.', 502);
      return now;
    } finally {
      busy = false;
    }
  };
  const app = await serveApp({
    port,
    appDir: path.join(import.meta.dirname, '../app'),
    routes: {
      info: () => ({ sample }),
      current: () => (sample ? ['192.0.2.1'] : [...new Set(getServers().filter((s) => isIP(s)))].slice(0, 3)),
      benchmark: (input, signal) => {
        const timeout = int(input.timeout, 'Timeout', 200, 5000);
        return benchmark(
          sample ? sampleAsk : (server, name) => query(server, name, 'A', { timeout }),
          {
            servers: list(input.servers, 'Servers', 1, 12, ip),
            names: list(input.names, 'Names', 1, 20, hostname),
            rounds: int(input.rounds, 'Rounds', 1, 10),
          },
          signal,
        );
      },
      cache: () => (sample ? sampleCache() : readCache()),
      'clear-cache': async () => {
        if (!sample) await clearCache();
        return { ok: true };
      },
      adapters: async () => {
        const saved = sample ? {} : await backup.all();
        return (await adapters()).map((a) => ({ ...a, original: saved[a.id] ?? sampleOriginals.get(a.id) ?? null }));
      },
      plan: async (input) => {
        const a = await find(input.id);
        return {
          command: await native.call('plan', { index: a.index, servers: list(input.servers, 'Servers', 0, 6, ip) }),
        };
      },
      apply: async (input) => {
        const servers = list(input.servers, 'Servers', 1, 6, ip);
        const a = await find(input.id);
        const before = [...a.static4, ...a.static6];
        if (sample)
          sampleOriginals.set(
            a.id,
            sampleOriginals.get(a.id) ?? { servers: before, saved: new Date().toISOString() },
          );
        else await backup.keep(a.id, before);
        return apply(a, servers);
      },
      restore: async (input) => {
        const a = await find(input.id);
        const saved = sample ? sampleOriginals.get(a.id) : (await backup.all())[a.id];
        if (!saved) throw new UserError('No earlier settings were saved for this adapter', 404);
        const now = await apply(a, saved.servers);
        if (sample) sampleOriginals.delete(a.id);
        else await backup.drop(a.id);
        return now;
      },
    },
  });
  /** @type {Map<string, import('./backup.js').Entry>} */
  const sampleOriginals = new Map();
  return {
    ...app,
    close: async () => {
      native.close();
      await app.close();
    },
  };
}
/** Compare addresses regardless of how IPv6 zeros are written. @param {string} a @param {string} b */
export const same = (a, b) => {
  const norm = (/** @type {string} */ s) => (isIP(s) === 6 ? new URL(`http://[${s}]`).hostname : s);
  return norm(a) === norm(b);
};
await runCli(import.meta.url, start);
