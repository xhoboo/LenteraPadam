import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, joinRoom, whoIs, act, viewFor } from '../lib/rooms.js';
import { isEvil } from '../public/roles.js';

const any = a => a[Math.floor(Math.random() * a.length)];
function setup(n) {
  const room = createRoom(), host = { host: true };
  for (let i = 0; i < n; i++) joinRoom(room, 'Nama' + i);
  act(room, host, { type: 'level', level: 'menengah' });
  act(room, host, { type: 'apply' }); act(room, host, { type: 'deal' });
  return { room, host };
}

test('pemain tidak pernah menerima rahasia orang lain', () => {
  for (let round = 0; round < 300; round++) {
    const { room, host } = setup(5 + round % 8), g = room.game;
    for (let t = 0; t < 400 && !g.winner; t++) {
      for (const p of room.players) {
        const v = viewFor(room, { id: p.id }), me = g.p[p.id], awake = g.step?.actors.includes(p.id), text = JSON.stringify(v);
        for (const k of ['roles', 'log', 'effects', 'decoys', 'level', 'bloodMoon', 'ghostVotes', 'claims', 'vote', 'last', 'hint', 'tally', 'voice']) assert(!(k in v), `${k} bocor`);
        assert(!text.includes(room.host) && !room.players.some(q => text.includes(q.token)), 'token bocor');
        assert.equal('role' in v.me, g.phase === 'roles', 'role hanya tampil saat dibagikan');
        assert.equal('decoys' in v.me, g.phase === 'roles' && me.role === 'X', 'kedok hanya untuk Sang Gelap');
        assert.equal(!!v.step, !!awake, 'langkah orang lain bocor');
        if (v.step) assert(!['detail', 'picks', 'actors'].some(k => k in v.step) && (g.step.type === 'ghosts' || !('targets' in v.step)));
        if (v.step?.lines && !isEvil(me.role)) assert.equal(me.role, 'K');
        if (g.phase === 'night') { assert(!v.announce && !v.result); if (g.victim) assert(v.players.find(q => q.id === g.victim).alive, 'korban bocor sebelum fajar'); }
      }
      if (g.phase === 'roles' || (g.phase === 'result' && !(g.result.revenge && !g.result.revenge.target))) act(room, host, { type: 'night' });
      else if (g.phase === 'result') act(room, host, { type: 'revenge', id: any(g.ids.filter(i => g.p[i].alive)) });
      else if (g.phase === 'day') act(room, host, { type: 'openVote' });
      else if (g.phase === 'vote') act(room, host, { type: 'execute', id: any(g.ids.filter(i => g.p[i].alive)) });
      else {
        const s = g.step, ids = s.targets && [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count);
        if (['pick', 'narrator'].includes(s.type)) { assert.throws(() => act(room, { id: s.actors[0] }, { type: 'pick', ids })); act(room, host, { type: 'pick', ids }); if (s.k === 'J') assert(!viewFor(room, { id: s.actors[0] }).step.answer, 'jawaban Pemburu Jejak bocor ke HP-nya'); }
        if (s.type === 'ghosts') s.actors.forEach(a => act(room, { id: a }, { type: 'curse', id: any(s.targets) }));
        act(room, host, { type: 'next' });
      }
    }
    assert(g.winner);
  }
});

test('narator bisa membuka role di HP satu pemain saja, dan tertutup sendiri', () => {
  const { room, host } = setup(7), g = room.game; act(room, host, { type: 'night' });
  const [a, b] = g.ids;
  act(room, host, { type: 'show', id: a });
  assert.equal(viewFor(room, { id: a }).me.role, g.p[a].role); assert(!('role' in viewFor(room, { id: b }).me));
  g.show.until = Date.now() - 1; assert(!('role' in viewFor(room, { id: a }).me));
  assert.throws(() => act(room, { id: b }, { type: 'show', id: a }));
});

test('tombol siap, dan kembali belum siap untuk game berikutnya', () => {
  const { room, host } = setup(5), id = room.players[0].id;
  assert.throws(() => act(room, { id }, { type: 'ready' }));
  act(room, host, { type: 'lobby' }); act(room, { id }, { type: 'ready' });
  assert.equal(viewFor(room, host).players[0].ready, true);
  act(room, host, { type: 'apply' }); act(room, host, { type: 'deal' }); act(room, host, { type: 'lobby' }); assert.equal(room.players[0].ready, false);
});

test('pemain tidak bisa memakai perintah narator', () => {
  const { room } = setup(7);
  for (const type of ['night', 'next', 'pick', 'openVote', 'execute', 'spend', 'show', 'revenge', 'deal', 'lobby', 'kick', 'claim', 'level', 'custom', 'apply', 'bots']) assert.throws(() => act(room, { id: room.players[0].id }, { type, id: room.players[1].id, level: 'rendah' }));
});

test('masuk ulang dengan nama sama butuh izin narator', () => {
  const { room, host } = setup(5), p = room.players[0], old = p.token;
  assert.throws(() => joinRoom(room, 'Orang Asing'));
  const r = joinRoom(room, 'nama0');
  assert.equal(whoIs(room, r.token).pending, p.id);
  assert.equal(viewFor(room, whoIs(room, r.token)).phase, 'pending');
  assert.throws(() => act(room, whoIs(room, r.token), { type: 'ready' }));
  act(room, host, { type: 'claim', id: p.id, ok: true });
  assert.equal(whoIs(room, r.token).id, p.id);
  assert.equal(whoIs(room, old), null);
});

test('level dan pemain dengan nama bawaan JavaScript ditolak', () => {
  const room = createRoom(), host = { host: true };
  for (const level of ['toString', '__proto__', 'constructor', 'custom']) assert.throws(() => act(room, host, { type: 'level', level }));
  assert.equal(room.level, 'rendah');
  for (let i = 0; i < 5; i++) joinRoom(room, 'N' + i);
  act(room, host, { type: 'apply' }); act(room, host, { type: 'deal' });
  for (const id of ['__proto__', 'constructor', 'toString']) assert.throws(() => act(room, host, { type: 'show', id }));
});

test('ketukan ganda: Bagikan karakter tidak mengacak ulang, Lanjut tidak melompat', () => {
  const { room, host } = setup(7), first = JSON.stringify(room.game.p);
  assert.throws(() => act(room, host, { type: 'deal' }), /sudah dibagikan/);
  assert.equal(JSON.stringify(room.game.p), first);
  act(room, host, { type: 'deal', again: true });
  act(room, host, { type: 'night' });
  const at = room.game.stepNo;
  act(room, host, { type: 'next', at });
  assert.throws(() => act(room, host, { type: 'next', at }), /sudah dilewati/);
  assert.equal(room.game.stepNo, at + 1);
});

test('id pemain selalu unik', () => {
  const room = createRoom();
  for (let i = 0; i < 20; i++) joinRoom(room, 'N' + i);
  assert.equal(new Set(room.players.map(p => p.id)).size, 20);
});

test('nama kembar dan ruang penuh ditolak', () => {
  const room = createRoom();
  joinRoom(room, ' Ayu '); assert.throws(() => joinRoom(room, 'AYU')); assert.throws(() => joinRoom(room, '   '));
  for (let i = 0; i < 19; i++) joinRoom(room, 'P' + i);
  assert.throws(() => joinRoom(room, 'Telat'));
});
