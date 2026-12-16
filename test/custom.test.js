import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/api.js';
import { memoryStore } from '../lib/store-memory.js';
import { supabaseStore } from '../lib/store-supabase.js';
import { createRoom, joinRoom, act, viewFor } from '../lib/rooms.js';
import { runBots, botsBusy, countVotes } from '../lib/bots.js';
import { ROLES, SETUPS, MANY, isEvil, deckError, deckWarnings } from '../public/roles.js';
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
// Menjalankan latihan sampai selesai. Orang sungguhan menekan apa pun yang bisa ditekan saat bot diam.
function playOut(room) {
  const g = room.game, player = room.practice === 'player', me = room.players[0].id, who = player ? { id: me } : host;
  let now = Date.now(), steps = 0;
  while (g.phase !== 'end') {
    assert(++steps < 5000, `macet di ${g.phase}/${g.step?.k}`);
    if (botsBusy(room, now)) { runBots(room, now); now += 2500; continue; }
    const v = viewFor(room, who), s = v.step, owed = g.phase === 'result' && g.result.revenge && !g.result.revenge.target;
    if (owed) act(room, who, { type: 'revenge', id: player ? any(g.ids.filter(i => g.p[i].alive)) : v.hint.ids[0] });
    else if (player) {
      if (g.phase === 'vote') act(room, who, { type: 'vote', id: v.me.canVote && Math.random() < 0.8 ? any(g.ids.filter(i => g.p[i].alive)) : 'skip' });
      else if (s?.type === 'pick' && !s.done) act(room, who, { type: 'point', ids: [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count) });
      else if (s?.type === 'ghosts' && !s.mine) act(room, who, { type: 'curse', id: any(s.targets) });
      else act(room, who, { type: 'go' });
    } else if (['roles', 'result'].includes(g.phase)) act(room, host, { type: 'night' });
    else if (g.phase === 'day') act(room, host, { type: 'openVote' });
    else if (g.phase === 'vote') { assert(v.hint.picks); act(room, host, { type: 'execute', id: countVotes(g, v.hint.picks).dead }); }
    else {
      if (s.type === 'pick' && !s.done) act(room, host, { type: 'pick', ids: v.hint.ids });
      if (s.type === 'narrator' && !s.done) act(room, host, { type: 'pick', ids: [any(s.targets)] });
      act(room, host, { type: 'next' });
    }
  }
}

test('susunan bawaan lolos pemeriksaan dan tidak memunculkan peringatan jumlah Gelap', () => {
  for (const level of Object.values(SETUPS)) for (const [n, d] of Object.entries(level)) {
    assert.equal(deckError(d, +n), '');
    assert(!deckWarnings(d).some(w => w.startsWith('Gelap')), d);
  }
});

test('susunan yang salah ditolak', () => {
  for (const [deck, size] of [['DPTCW', 5], ['XXDPT', 5], ['XDDPT', 5], ['XKDPT', 5], ['XRMDP', 5], ['XDPT', 5], ['XDPTCW', 5], ['XDPT?', 5], ['', 5]]) assert.notEqual(deckError(deck, size), '', deck);
  assert.equal(deckError('XWWWW', 5), '');
  assert.equal(deckError('XAAWWWW', 7), '');
  const room = createRoom();
  for (const m of [{ size: 4, deck: 'XWWW' }, { size: 13, deck: 'X' + 'W'.repeat(12) }, { size: 'x', deck: 'XWWWW' }, {}]) assert.throws(() => act(room, host, { type: 'custom', ...m }));
  assert.equal(room.level, 'rendah');
});

test('susunan sendiri: karakter yang dibagikan persis yang dipilih, ruang dibatasi jumlahnya', () => {
  const room = createRoom();
  act(room, host, { type: 'custom', size: 6, deck: 'XAWWWL', bloodMoon: true });
  for (let i = 0; i < 5; i++) joinRoom(room, 'N' + i);
  assert.throws(() => act(room, host, { type: 'deal' }), /untuk 6 pemain/);
  joinRoom(room, 'N5');
  assert.throws(() => joinRoom(room, 'N6'), /penuh/);
  assert.throws(() => act(room, host, { type: 'custom', size: 5, deck: 'XWWWW' }), /Sudah ada 6/);
  const id = { id: room.players[0].id }, v = viewFor(room, id);
  assert(!('custom' in v) && !('level' in v), 'susunan tidak boleh terlihat pemain');
  assert.throws(() => act(room, id, { type: 'custom', size: 6, deck: 'XWWWWW' }));
  const seats = new Set();
  for (let i = 0; i < 60; i++) {
    act(room, host, { type: 'deal' });
    const g = room.game;
    assert.equal(g.ids.map(x => g.p[x].role).sort().join(''), [...'XAWWWL'].sort().join(''));
    assert.equal(g.bloodMoon, true);
    seats.add(g.ids.findIndex(x => g.p[x].role === 'X'));
  }
  assert(seats.size > 3, 'karakter harus diacak');
});

test('1.500 latihan narator dengan susunan acak selalu selesai', () => {
  for (let i = 0; i < 1500; i++) {
    const n = 5 + i % 8, room = createRoom('narrator');
    act(room, host, { type: 'custom', size: n, deck: randomDeck(n), bloodMoon: i % 2 === 0 });
    assert.equal(room.players.length, n);
    act(room, host, { type: 'deal' });
    playOut(room);
    assert(['terang', 'gelap'].includes(room.game.winner));
  }
});

test('1.500 latihan pemain selalu selesai, dengan role yang dipilih', () => {
  for (let i = 0; i < 1500; i++) {
    const room = createRoom('player', 'Ayu'), me = { id: room.players[0].id }, n = 5 + i % 8, level = i % 2 ? 'rendah' : 'menengah', want = any([...SETUPS[level][n]]);
    act(room, me, { type: 'bots', n }); act(room, me, { type: 'level', level }); act(room, me, { type: 'want', role: want });
    act(room, me, { type: 'go' });
    assert.equal(room.players[0].name, 'Ayu'); assert.equal(room.players[0].id, me.id); assert.equal(room.players.length, n);
    assert.equal(viewFor(room, me).me.role, want);
    assert(!('roles' in viewFor(room, me)) && !JSON.stringify(viewFor(room, me)).includes(room.host));
    playOut(room);
    assert(['terang', 'gelap'].includes(room.game.winner));
  }
});

test('hitungan vote: Lurah 2, fitnah tambah 1, seri dan Lewati berarti tidak ada yang mati', () => {
  const room = createRoom('narrator'); act(room, host, { type: 'custom', size: 6, deck: 'LWWWXF' }); act(room, host, { type: 'deal' });
  const g = room.game, L = g.ids.find(i => g.p[i].role === 'L'), [a, b, c, d] = g.ids.filter(i => i !== L);
  assert.equal(countVotes(g, { [L]: a, [a]: b }).dead, a);
  assert.equal(countVotes(g, { [L]: a, [a]: b, [c]: b }).dead, null);
  g.slandered = b; assert.equal(countVotes(g, { [L]: a, [a]: b, [c]: b }).dead, b);
  g.slandered = null; g.cursed = L; assert.equal(countVotes(g, { [L]: a, [a]: b }).dead, null);
  assert.equal(countVotes(g, { [a]: b, [c]: 'skip', [d]: 'skip' }).dead, null);
});

test('bot hanya ada di ruang latihan, dan ruang latihan tidak bisa dimasuki', () => {
  for (const kind of ['narrator', 'player']) assert.throws(() => joinRoom(createRoom(kind), 'Tamu'), /latihan/);
  const room = createRoom('narrator');
  act(room, host, { type: 'bots', n: 12 });
  assert.equal(new Set(room.players.map(p => p.name)).size, 12);
  assert.throws(() => act(room, host, { type: 'bots', n: 13 }));
  const same = createRoom('player', 'bimo'); act(same, { id: same.players[0].id }, { type: 'bots', n: 12 });
  assert.equal(new Set(same.players.map(p => p.name.toLowerCase())).size, 12);
  const real = createRoom();
  assert.throws(() => act(real, host, { type: 'bots', n: 8 }));
  for (let i = 0; i < 6; i++) joinRoom(real, 'N' + i);
  act(real, host, { type: 'deal' });
  assert.equal(runBots(real, Date.now() + 1e6), false);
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

test('latihan pemain lewat API: pemainnya bisa menutup ruangnya sendiri', async () => {
  const call = client(memoryStore()), { code, token } = await call('create', { practice: 'player', name: 'Ayu' });
  const { view } = await call('state', { code }, token);
  assert.equal(view.host, false); assert.equal(view.practice, 'player'); assert.equal(view.players[0].name, 'Ayu');
  assert.equal((await call('act', { code, type: 'go' }, token)).view.phase, 'roles');
  assert.equal((await call('act', { code, type: 'close' }, token)).view.phase, 'gone');
});
