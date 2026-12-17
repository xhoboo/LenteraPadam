import test from 'node:test';
import assert from 'node:assert/strict';
import { debugScreens } from '../lib/debug.js';
import { handle } from '../lib/api.js';
import { memoryStore } from '../lib/store-memory.js';

test('halaman debug: semua skenario bisa dimainkan, kode layar unik', () => {
  const { groups, screens } = debugScreens();
  assert(screens.length > 100);
  assert.equal(new Set(screens.map(s => s.id)).size, screens.length);
  for (const s of screens) {
    assert(groups.some(g => g.code === s.group), s.id);
    assert(s.view || s.role === 'semua', `${s.id} tanpa data`);
  }
  // Layar pemain tidak boleh berisi karakter pemain lain, kecuali saat game selesai.
  for (const s of screens.filter(x => x.role === 'pemain' && x.view?.phase !== 'end')) assert(!('roles' in s.view), s.id);
});

test('halaman debug lewat API hanya GET', async () => {
  const store = memoryStore();
  const ok = await handle(new Request('http://x/api/debug'), store);
  assert.equal(ok.status, 200);
  assert((await ok.json()).screens.length > 100);
  assert.equal((await handle(new Request('http://x/api/debug', { method: 'POST', body: '{}' }), store)).status, 404);
});
