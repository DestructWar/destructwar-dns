/** @typedef {{id: string, name: string, note: string, v4: string[], v6: string[]}} Provider */
/** @type {Provider[]} */
export const PROVIDERS = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    note: 'No filtering',
    v4: ['1.1.1.1', '1.0.0.1'],
    v6: ['2606:4700:4700::1111', '2606:4700:4700::1001'],
  },
  {
    id: 'google',
    name: 'Google',
    note: 'No filtering',
    v4: ['8.8.8.8', '8.8.4.4'],
    v6: ['2001:4860:4860::8888', '2001:4860:4860::8844'],
  },
  {
    id: 'quad9',
    name: 'Quad9',
    note: 'Blocks known malicious domains',
    v4: ['9.9.9.9', '149.112.112.112'],
    v6: ['2620:fe::fe', '2620:fe::9'],
  },
  {
    id: 'adguard',
    name: 'AdGuard',
    note: 'Blocks ads and trackers',
    v4: ['94.140.14.14', '94.140.15.15'],
    v6: ['2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
  },
  {
    id: 'opendns',
    name: 'OpenDNS',
    note: 'Blocks phishing',
    v4: ['208.67.222.222', '208.67.220.220'],
    v6: ['2620:119:35::35', '2620:119:53::53'],
  },
  {
    id: 'controld',
    name: 'Control D',
    note: 'No filtering',
    v4: ['76.76.2.0', '76.76.10.0'],
    v6: ['2606:1a40::', '2606:1a40:1::'],
  },
];
/** Invented resolvers for the sample mode, so generated numbers are never shown next to a real provider. @type {Provider[]} */
export const SAMPLE_PROVIDERS = ['Northwind', 'Lighthouse', 'Harbor', 'Meridian', 'Cedar'].map((n, i) => ({
  id: `sample-${i}`,
  name: `${n} DNS`,
  note: [
    'No filtering',
    'No filtering',
    'Blocks known malicious domains',
    'Blocks ads and trackers',
    'Blocks phishing',
  ][i],
  v4: [`198.51.100.${10 + i * 10}`, `198.51.100.${11 + i * 10}`],
  v6: [],
}));
export const NAMES = [
  'wikipedia.org',
  'github.com',
  'mozilla.org',
  'debian.org',
  'python.org',
  'openstreetmap.org',
  'archive.org',
  'w3.org',
];
/** @typedef {{round: number, ms: number|null}} Reply */
const mid = (/** @type {number[]} */ v, q = 0.5) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const at = (s.length - 1) * q;
  const i = Math.floor(at);
  return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (at - i);
};
/** @param {Reply[]} replies */
export function score(replies) {
  const ok = replies.filter((r) => r.ms !== null);
  const all = ok.map((r) => /** @type {number} */ (r.ms));
  const first = ok.filter((r) => r.round === 0).map((r) => /** @type {number} */ (r.ms));
  const repeat = ok.filter((r) => r.round > 0).map((r) => /** @type {number} */ (r.ms));
  return {
    sent: replies.length,
    failed: replies.length - ok.length,
    median: mid(all),
    p95: mid(all, 0.95),
    min: all.length ? Math.min(...all) : null,
    first: mid(first),
    repeat: mid(repeat),
  };
}
/** Fastest first. Servers that fail more than 5% of the time go last. @template {{score: ReturnType<typeof score>}} T @param {T[]} rows */
export const rank = (rows) =>
  [...rows].sort((a, b) => {
    const weak = (/** @type {T} */ r) => (r.score.median === null ? 2 : r.score.failed / r.score.sent > 0.05 ? 1 : 0);
    return weak(a) - weak(b) || (a.score.median ?? Infinity) - (b.score.median ?? Infinity);
  });
/** @param {string} text */
export const parseServers = (text) => [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
