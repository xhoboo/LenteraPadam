import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/api.js';
import { memoryStore } from '../lib/store-memory.js';
import { supabaseStore } from '../lib/store-supabase.js';
import { createRoom, joinRoom, act, viewFor } from '../lib/rooms.js';
import { ROLES, MANY, isEvil, deckError, deckWarnings, fillRest, randomSetup, terangChance } from '../public/roles.js';
import { fakeSupabase, SECRET, PUBLIC } from '../dev/fake-supabase.js';

const any = a => a[Math.floor(Math.random() * a.length)];
const host = { host: true };
const client = store => async (action, body = {}, token = '') => {
  const res = await handle(new Request('http://x/api/' + action, { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify(body) }), store);
  return { status: res.status, ...(await res.json()) };
};
function randomDeck(n) {
  for (;;) {
    let d = 'X';
    while (d.length < n) { const r = any(Object.keys(ROLES)); if (r === 'K' ? !d.includes('K') && d.length + 2 <= n : MANY.includes(r) || !d.includes(r)) d += r === 'K' ? 'KK' : r; }
    if (!deckError(d, n)) return d;
  }
}
// Memainkan game sampai selesai. Narator mengklik pilihan acak, seperti pemain yang menunjuk sembarang.
function playOut(room) {
  const g = room.game, alive = () => g.ids.filter(i => g.p[i].alive);
  let steps = 0;
  while (g.phase !== 'end') {
    assert(++steps < 5000, `macet di ${g.phase}/${g.step?.k}`);
    const s = g.step, owed = g.phase === 'result' && g.result.revenge && !g.result.revenge.target;
    if (owed) act(room, host, { type: 'revenge', id: any(alive()) });
    else if (['roles', 'result'].includes(g.phase)) act(room, host, { type: 'night' });
    else if (g.phase === 'day') act(room, host, { type: 'openVote' });
    else if (g.phase === 'vote') {
      g.vote.ghosts.filter(() => Math.random() < 0.3).forEach(id => act(room, host, { type: 'spend', id }));
      act(room, host, { type: 'execute', id: Math.random() < 0.8 ? any(alive()) : null });
    } else {
      if (s.type === 'ghosts') s.actors.forEach(id => act(room, { id }, { type: 'curse', id: any(s.targets) }));
      if (['pick', 'narrator'].includes(s.type) && !s.done) act(room, host, { type: 'pick', ids: [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count) });
      act(room, host, { type: 'next' });
    }
  }
}

test('susunan acak lolos pemeriksaan dan tidak memunculkan peringatan', () => {
  for (const level of ['rendah', 'menengah']) for (let n = 4; n <= 20; n++) for (let i = 0; i < 10; i++) {
    const { deck, bloodMoon } = randomSetup(n, level);
    assert.equal(deckError(deck, n), '');
    assert.deepEqual(deckWarnings(deck, bloodMoon), [], deck);
  }
});

test('perkiraan peluang: Gelap lebih banyak menurunkan peluang Terang, ada peringatan kalau berat sebelah', () => {
  assert(terangChance('DPTCWWWXAA') < terangChance('DPTCWWWWXA'));
  assert(terangChance('DPTCWWXA', true) < terangChance('DPTCWWXA', false));
  assert(deckWarnings('DWWWWWWXAAAAA').some(w => w.includes('Gelap bisa terlalu kuat')));
  assert(deckWarnings('DPTCBLKKSJWXA').some(w => w.includes('Terang bisa terlalu kuat')));
});

test('susunan yang salah ditolak', () => {
  for (const [deck, size] of [['DPTCW', 5], ['XXDPT', 5], ['XDDPT', 5], ['XKDPT', 5], ['XRMDP', 5], ['XDPT', 5], ['XDPTCW', 5], ['XDPT?', 5], ['', 5]]) assert.notEqual(deckError(deck, size), '', deck);
  assert.equal(deckError('XWWWW', 5), '');
  assert.equal(deckError('XAAWWWW', 7), '');
  const room = createRoom();
  for (const m of [{ size: 3, deck: 'XWW' }, { size: 21, deck: 'X' + 'W'.repeat(20) }, { size: 'x', deck: 'XWWWW' }, {}]) assert.throws(() => act(room, host, { type: 'custom', ...m }));
  assert.equal(room.level, 'rendah');
});

test('susunan sendiri: karakter yang dibagikan persis yang dipilih, ruang dibatasi jumlahnya', () => {
  const room = createRoom();
  act(room, host, { type: 'custom', size: 6, deck: 'XAWWWL', bloodMoon: true });
  for (let i = 0; i < 5; i++) joinRoom(room, 'N' + i);
  assert.throws(() => act(room, host, { type: 'deal' }), /Terapkan/);
  act(room, host, { type: 'apply' });
  assert.throws(() => act(room, host, { type: 'deal' }), /untuk 6 pemain/);
  joinRoom(room, 'N5');
  assert.throws(() => joinRoom(room, 'N6'), /penuh/);
  assert.throws(() => act(room, host, { type: 'custom', size: 5, deck: 'XWWWW' }), /Sudah ada 6/);
  const id = { id: room.players[0].id }, v = viewFor(room, id);
  assert(!('custom' in v) && !('level' in v) && !('fresh' in v), 'susunan yang belum diterapkan tidak boleh terlihat pemain');
  assert.equal(v.applied.custom.deck, 'XAWWWL', 'pemain melihat susunan yang sudah diterapkan');
  assert.throws(() => act(room, id, { type: 'custom', size: 6, deck: 'XWWWWW' }));
  const seats = new Set();
  for (let i = 0; i < 60; i++) {
    act(room, host, { type: 'deal', again: i > 0 });
    const g = room.game;
    assert.equal(g.ids.map(x => g.p[x].role).sort().join(''), [...'XAWWWL'].sort().join(''));
    assert.equal(g.bloodMoon, true);
    seats.add(g.ids.findIndex(x => g.p[x].role === 'X'));
  }
  assert(seats.size > 3, 'karakter harus diacak');
});

test('1.500 game dengan susunan acak selalu selesai', () => {
  for (let i = 0; i < 1500; i++) {
    const n = 4 + i % 17, room = createRoom();
    for (let j = 0; j < n; j++) joinRoom(room, 'N' + j);
    act(room, host, { type: 'custom', size: n, deck: randomDeck(n), bloodMoon: i % 2 === 0 });
    act(room, host, { type: 'apply' }); act(room, host, { type: 'deal' });
    assert(!('roles' in viewFor(room, { id: room.players[0].id })));
    playOut(room);
    assert(['terang', 'gelap'].includes(room.game.winner));
  }
});

test('isi sisanya: Antek sampai jumlah Gelap biasa, sisanya Warga', () => {
  assert.deepEqual(fillRest('XD', 20), { antek: 6, warga: 12 });
  assert.deepEqual(fillRest('XRMFYUVD', 20), { antek: 0, warga: 12 });
  assert.deepEqual(fillRest('XDPT', 4), { antek: 0, warga: 0 });
  for (let n = 4; n <= 20; n++) {
    const { antek, warga } = fillRest('XD', n), deck = 'XD' + 'A'.repeat(antek) + 'W'.repeat(warga);
    assert.equal(deck.length, n); assert.equal(deckError(deck, n), '', deck);
  }
});

test('ruang biasa tidak punya pemain bawaan', () => {
  const room = createRoom();
  assert.equal(room.players.length, 0);
  assert.throws(() => act(room, host, { type: 'bots', n: 8 }));
});

for (const kind of ['memori', 'supabase']) test(`${kind}: menutup ruang mengeluarkan semua orang, hanya narator yang bisa`, async () => {
  const fake = kind === 'supabase' ? await fakeSupabase({ delay: 5 }) : null;
  try {
    const call = client(fake ? supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }) : memoryStore());
    const { code, token } = await call('create'), p = await call('join', { code, name: 'Ayu' });
    assert.equal((await call('act', { code, type: 'close' }, p.token)).status, 400);
    assert.equal((await call('act', { code, type: 'close' }, 'palsu')).status, 401);
    assert.equal((await call('state', { code }, p.token)).status, 200);
    assert.equal((await call('act', { code, type: 'close' }, token)).view.phase, 'gone');
    assert.equal((await call('state', { code }, p.token)).status, 404);
    assert.equal((await call('join', { code, name: 'Budi' })).status, 404);
  } finally { fake?.close(); }
});

test('Terapkan: pemain hanya melihat pengaturan yang diterapkan, dan Bagikan dikunci kalau pengaturan berubah', () => {
  const room = createRoom(), id = () => ({ id: room.players[0].id });
  for (let i = 0; i < 6; i++) joinRoom(room, 'N' + i);
  assert.equal(viewFor(room, id()).applied, null);
  assert.equal(viewFor(room, host).fresh, false);
  act(room, host, { type: 'level', level: 'menengah' });
  act(room, host, { type: 'apply' });
  assert.deepEqual(viewFor(room, id()).applied, { level: 'menengah' });
  assert.equal(viewFor(room, host).fresh, true);
  act(room, host, { type: 'level', level: 'rendah' });
  assert.equal(viewFor(room, host).fresh, false);
  assert.deepEqual(viewFor(room, id()).applied, { level: 'menengah' }, 'pemain tetap melihat yang lama sampai diterapkan');
  assert.throws(() => act(room, host, { type: 'deal' }), /Terapkan/);
  act(room, host, { type: 'apply' });
  act(room, host, { type: 'deal' });
  assert.equal(room.game.level, 'rendah');
  assert(!('applied' in viewFor(room, id())), 'pengaturan tidak dikirim lagi saat game berjalan');
});

test('kedok pilihan narator dipakai saat dimainkan, sisanya diacak dari karakter yang tidak dipakai', () => {
  const room = createRoom();
  for (let i = 0; i < 6; i++) joinRoom(room, 'N' + i);
  act(room, host, { type: 'custom', size: 6, deck: 'XAWWDL', decoys: ['C', 'T'] });
  assert.deepEqual(room.custom.decoys, ['C', 'T']);
  act(room, host, { type: 'apply' }); act(room, host, { type: 'deal' });
  assert.deepEqual(room.game.decoys, ['C', 'T']);
  // Karakter yang dimainkan, karakter Gelap, dan Warga tidak bisa jadi kedok. Yang kurang diisi acak.
  act(room, host, { type: 'lobby' });
  act(room, host, { type: 'custom', size: 6, deck: 'XAWWDL', decoys: ['D', 'R', 'W', 'toString', 'B'] });
  assert.equal(room.custom.decoys.length, 2);
  assert.equal(room.custom.decoys[0], 'B');
  for (const r of room.custom.decoys) assert(!'DLXAWKR'.includes(r), r);
  // Kalau tersisa kurang dari 2 karakter Terang, kedoknya sebanyak yang ada.
  act(room, host, { type: 'custom', size: 13, deck: 'XWDPTCSJBLKKW' });
  assert.deepEqual(room.custom.decoys, []);
});
