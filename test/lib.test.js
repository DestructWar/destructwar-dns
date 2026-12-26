import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isIP } from 'node:net';
import path from 'node:path';
import { PROVIDERS, NAMES, score, rank, parseServers } from '../app/lib/servers.js';
import { benchmark } from '../server/benchmark.js';
import { Backup } from '../server/backup.js';
import { NativeHost } from '../server/lib/host.js';
import { hostname } from '../server/lib/validate.js';
import { readCache } from '../server/windows.js';
import { same, start } from '../server/index.js';

const ID = '{00000000-0000-4000-8000-000000000009}';
let dir = '';
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'dw-dns-'));
});
after(() => rm(dir, { recursive: true, force: true }));
test('built-in servers and names are valid', () => {
  for (const p of PROVIDERS) {
    assert.ok(p.v4.every((a) => isIP(a) === 4));
    assert.ok(p.v6.every((a) => isIP(a) === 6));
  }
  NAMES.forEach(hostname);
  assert.deepEqual(parseServers('1.1.1.1, 8.8.8.8;1.1.1.1\n'), ['1.1.1.1', '8.8.8.8']);
});
test('scores separate first answers from repeats, and failures rank last', () => {
  const s = score([
    { round: 0, ms: 40 },
    { round: 1, ms: 10 },
    { round: 2, ms: 12 },
    { round: 1, ms: null },
  ]);
  assert.deepEqual([s.first, s.repeat, s.median, s.failed], [40, 11, 12, 1]);
  const row = (/** @type {string} */ n, /** @type {(number|null)[]} */ v) => ({
    n,
    score: score(v.map((ms) => ({ round: 0, ms }))),
  });
  assert.deepEqual(
    rank([row('dead', [null]), row('flaky', [1, null]), row('slow', [30]), row('fast', [9])]).map((r) => r.n),
    ['fast', 'slow', 'flaky', 'dead'],
  );
});
test('the benchmark asks everyone equally and stops when asked', async () => {
  /** @type {Record<string, number>} */ const asked = {};
  const ask = async (/** @type {string} */ s) => {
    asked[s] = (asked[s] ?? 0) + 1;
    return { ms: 1, status: 'No error' };
  };
  let n = 0;
  for await (const e of benchmark(
    ask,
    { servers: ['a', 'b', 'c'], names: ['x', 'y'], rounds: 2 },
    new AbortController().signal,
  )) {
    n++;
    assert.equal(e.done, n);
  }
  assert.equal(n, 12);
  assert.deepEqual(asked, { a: 5, b: 5, c: 5 });
  const abort = new AbortController();
  n = 0;
  for await (const e of benchmark(ask, { servers: ['a'], names: ['x'], rounds: 10 }, abort.signal)) {
    assert.ok(e);
    if (++n === 2) abort.abort();
  }
  assert.equal(n, 2);
});
test('the backup keeps the first state and rejects edited files', async () => {
  const b = new Backup(path.join(dir, 'a'));
  await b.keep(ID, ['192.0.2.1']);
  await b.keep(ID, ['8.8.8.8']);
  assert.deepEqual((await b.all())[ID].servers, ['192.0.2.1']);
  await writeFile(
    b.file,
    JSON.stringify({ [ID]: { servers: ["1.1.1.1'; calc"], saved: 'x' }, evil: { servers: [], saved: 'x' } }),
  );
  assert.deepEqual(await b.all(), {});
  await writeFile(b.file, '{');
  assert.deepEqual(await b.all(), {});
});
test('IPv6 spellings compare equal', () => {
  assert.ok(same('2606:4700:4700::1111', '2606:4700:4700:0:0:0:0:1111'));
  assert.ok(!same('1.1.1.1', '1.0.0.1'));
});

/** An adapter that remembers changes, standing in for Windows. */
function fake() {
  const state = {
    fixed: /** @type {string[]} */ (['192.0.2.53']),
    calls: /** @type {any[]} */ ([]),
    fail: false,
    ignore: false,
  };
  return {
    state,
    close() {},
    async call(/** @type {string} */ op, /** @type {any} */ args) {
      if (op === 'adapters')
        return [
          {
            id: ID,
            index: 5,
            name: 'Test',
            kind: 'Wi-Fi',
            online: true,
            servers: state.fixed,
            static4: state.fixed,
            static6: [],
          },
        ];
      state.calls.push([op, args]);
      if (state.fail) throw new Error('declined');
      if (!state.ignore) state.fixed = args.servers;
      return true;
    },
  };
}
test('apply saves the original, verifies the result and restores it', async () => {
  const host = fake();
  const app = await start({ dataDir: path.join(dir, 'b'), host });
  const call = async (/** @type {string} */ n, /** @type {unknown} */ body) => {
    const r = await fetch(`${app.origin}/api/${n}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${app.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  try {
    assert.equal((await call('apply', { id: ID, servers: ["1.1.1.1'; calc"] })).status, 400);
    assert.equal((await call('apply', { id: ID, servers: [] })).status, 400);
    assert.equal((await call('apply', { id: 'x', servers: ['1.1.1.1'] })).status, 404);
    assert.equal((await call('restore', { id: ID })).status, 404);
    assert.equal(host.state.calls.length, 0);
    assert.equal((await call('apply', { id: ID, servers: ['1.1.1.1', '1.0.0.1'] })).status, 200);
    await call('apply', { id: ID, servers: ['8.8.8.8'] });
    assert.deepEqual((await call('adapters', {})).body[0].original.servers, ['192.0.2.53']);
    host.state.ignore = true;
    assert.equal((await call('apply', { id: ID, servers: ['9.9.9.9'] })).status, 502);
    host.state.ignore = false;
    assert.equal((await call('restore', { id: ID })).status, 200);
    assert.deepEqual(host.state.fixed, ['192.0.2.53']);
    assert.equal((await call('adapters', {})).body[0].original, null);
  } finally {
    await app.close();
  }
});
const windows = process.platform === 'win32' ? false : 'needs Windows';
const native = new NativeHost();
after(() => native.close());
test('real adapters are listed and the command only contains checked values', { skip: windows }, async () => {
  const list = await native.call('adapters');
  assert.ok(Array.isArray(list));
  for (const a of list) {
    assert.ok(a.index > 0);
    assert.ok(a.static4.every((/** @type {string} */ s) => isIP(s)));
  }
  assert.equal(
    await native.call('plan', { index: 12, servers: ['1.1.1.1', '2606:4700:4700::1111'] }),
    "Set-DnsClientServerAddress -InterfaceIndex 12 -ResetServerAddresses -ErrorAction Stop; Set-DnsClientServerAddress -InterfaceIndex 12 -ServerAddresses '1.1.1.1','2606:4700:4700::1111' -ErrorAction Stop",
  );
  assert.equal(
    await native.call('plan', { index: 12, servers: [] }),
    'Set-DnsClientServerAddress -InterfaceIndex 12 -ResetServerAddresses -ErrorAction Stop',
  );
  for (const servers of [["1.1.1.1'; calc"], ['0.0.0.0'], ['239.1.1.1'], ['ff02::1'], ['fe80::1%3'], [5], 'x'])
    await assert.rejects(native.call('plan', { index: 12, servers }));
  await assert.rejects(native.call('plan', { index: '12; calc', servers: [] }));
});
test('the real cache can be read', { skip: windows }, async () => {
  const c = await readCache();
  assert.ok(Array.isArray(c));
  for (const e of c.slice(0, 5)) assert.equal(typeof e.name, 'string');
});
