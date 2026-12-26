// Keeps the DNS settings an adapter had before this tool changed it for the first time.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import path from 'node:path';

/** @typedef {{servers: string[], saved: string}} Entry servers is empty when the adapter used automatic settings */
const GUID = /^\{[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}\}$/i;
export class Backup {
  /** @param {string} dir */
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'original-dns.json');
  }
  /** The file is checked like any other input because its values reach an elevated command. @returns {Promise<Record<string, Entry>>} */
  async all() {
    /** @type {unknown} */
    let data;
    try {
      data = JSON.parse(await readFile(this.file, 'utf8'));
    } catch {
      return {};
    }
    if (typeof data !== 'object' || !data) return {};
    return Object.fromEntries(
      Object.entries(data).filter(
        ([id, e]) =>
          GUID.test(id) &&
          Array.isArray(e?.servers) &&
          e.servers.length <= 6 &&
          e.servers.every((/** @type {unknown} */ s) => typeof s === 'string' && isIP(s)) &&
          typeof e.saved === 'string',
      ),
    );
  }
  /** @param {Record<string, Entry>} data */
  async #write(data) {
    await mkdir(this.dir, { recursive: true });
    await writeFile(`${this.file}.tmp`, JSON.stringify(data, null, 2));
    await rename(`${this.file}.tmp`, this.file);
  }
  /** The first saved state wins, so repeated changes still restore the original. @param {string} id @param {string[]} servers */
  async keep(id, servers) {
    const data = await this.all();
    if (!data[id]) {
      data[id] = { servers, saved: new Date().toISOString() };
      await this.#write(data);
    }
    return data[id];
  }
  /** @param {string} id */
  async drop(id) {
    const data = await this.all();
    delete data[id];
    await this.#write(data);
  }
}
