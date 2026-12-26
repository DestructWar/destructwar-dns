/** @typedef {(server: string, name: string) => Promise<{ms: number|null, status: string}>} Ask */
/**
 * Ask every server for every name, several times. Servers take turns so a slow moment on the line affects all of them.
 * @param {Ask} ask @param {{servers: string[], names: string[], rounds: number}} options @param {AbortSignal} signal
 */
export async function* benchmark(ask, { servers, names, rounds }, signal) {
  const total = servers.length * names.length * rounds;
  let done = 0;
  // One discarded question per server covers route and address lookups.
  await Promise.all(servers.map((s) => ask(s, names[0]).catch(() => null)));
  for (let round = 0; round < rounds; round++) {
    for (let n = 0; n < names.length; n++) {
      for (let k = 0; k < servers.length; k++) {
        if (signal.aborted) return;
        const server = (k + n + round) % servers.length;
        const r = await ask(servers[server], names[n]);
        yield { type: 'reply', server, name: n, round, ms: r.ms, status: r.status, done: ++done, total };
      }
    }
  }
}
