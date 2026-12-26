// Generated data for demos and screenshots, using reserved example names and addresses.
let seed = 77;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const BASE = /** @type {Record<string, number>} */ ({
  '192.0.2.1': 19,
  '198.51.100.10': 9,
  '198.51.100.20': 14,
  '198.51.100.30': 17,
  '198.51.100.40': 31,
  '198.51.100.50': 23,
});
/** @type {{id: string, index: number, name: string, kind: string, online: boolean, servers: string[], static4: string[], static6: string[]}[]} */
let adapters = [
  {
    id: '{00000000-0000-4000-8000-000000000001}',
    index: 7,
    name: 'Example adapter',
    kind: 'Wi-Fi',
    online: true,
    servers: ['192.0.2.1'],
    static4: [],
    static6: [],
  },
];
export const sampleHost = {
  /** @param {string} op @param {any} [args] */
  async call(op, args) {
    if (op === 'adapters') return adapters;
    if (op === 'plan')
      return `Set-DnsClientServerAddress -InterfaceIndex ${args.index} ${args.servers.length ? `-ServerAddresses ${args.servers.map((/** @type {string} */ s) => `'${s}'`).join(',')}` : '-ResetServerAddresses'}`;
    adapters = adapters.map((a) =>
      a.index === args.index
        ? { ...a, servers: args.servers.length ? args.servers : ['192.0.2.1'], static4: args.servers }
        : a,
    );
    return true;
  },
  close() {},
};
/** @param {string} server */
export async function sampleAsk(server) {
  await new Promise((r) => {
    setTimeout(r, 4);
  });
  const base = BASE[server] ?? 25;
  const lost = random() < 0.004;
  return {
    ms: lost ? null : Math.round((base + random() ** 4 * base * 2.2) * 100) / 100,
    status: lost ? 'No reply' : 'No error',
  };
}
/** @returns {import('./windows.js').CacheEntry[]} */
export const sampleCache = () =>
  ['www', 'api', 'cdn', 'images', 'login', 'mail', 'static', 'updates', 'docs', 'media', 'shop', 'status'].flatMap(
    (n, i) => {
      const name = `${n}.example.${['com', 'net', 'org'][i % 3]}`;
      return i === 7
        ? [{ name, type: 'AAAA', ttl: 0, data: '', missing: true }]
        : [
            ...(i % 3 === 2
              ? [
                  {
                    name,
                    type: 'CNAME',
                    ttl: 180 + i * 31,
                    data: `edge.example.${['com', 'net', 'org'][i % 3]}`,
                    missing: false,
                  },
                ]
              : []),
            { name, type: 'A', ttl: 40 + i * 97, data: `203.0.113.${10 + i}`, missing: false },
          ];
    },
  );
