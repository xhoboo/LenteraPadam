// Penyimpanan di memori dan satu file, hanya untuk mencoba di komputer sendiri.
import { readFileSync } from 'node:fs';
import { writeFile, rename } from 'node:fs/promises';

const TTL = 12 * 3600e3, MAX = 500, SEEN = 60e3;

export function memoryStore(file) {
  const rows = new Map(), seen = new Map();
  if (file) try { for (const [code, r] of JSON.parse(readFileSync(file, 'utf8'))) rows.set(code, r); } catch { /* belum ada simpanan */ }
  let saving = null;
  const save = () => {
    if (file) saving ??= setTimeout(async () => {
      saving = null;
      try { await writeFile(file + '.tmp', JSON.stringify([...rows])); await rename(file + '.tmp', file); } catch (e) { console.error('Gagal menyimpan:', e.message); }
    }, 400);
  };
  return {
    live: null,
    async ping() {},
    async check() { return { siap: true, lokal: true }; },
    async create(room) {
      for (const [c, r] of rows) if (Date.now() - r.at > TTL) { rows.delete(c); seen.delete(c); }
      if (rows.size >= MAX) return 'full';
      if (rows.has(room.code)) return 'taken';
      rows.set(room.code, { data: JSON.stringify(room), version: 1, at: Date.now() });
      save();
      return 'ok';
    },
    async read(code) { const r = rows.get(code); return r ? { room: JSON.parse(r.data), version: r.version } : null; },
    async write(code, room, version) {
      if (rows.get(code)?.version !== version) return false;
      rows.set(code, { data: JSON.stringify(room), version: version + 1, at: Date.now() });
      save();
      return true;
    },
    async remove(code) { rows.delete(code); seen.delete(code); save(); },
    async touch(code, who) {
      if (!seen.has(code)) seen.set(code, new Map());
      const s = seen.get(code).set(who, Date.now());
      return [...s].filter(([, t]) => Date.now() - t < SEEN).map(([id]) => id);
    },
  };
}
