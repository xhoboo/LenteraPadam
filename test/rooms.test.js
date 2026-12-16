import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, joinRoom, whoIs, act, viewFor } from '../lib/rooms.js';
import { isEvil } from '../public/roles.js';

const any = a => a[Math.floor(Math.random() * a.length)];
function setup(n) {
  const room = createRoom(), host = { host: true };
  for (let i = 0; i < n; i++) joinRoom(room, 'Nama' + i);
  act(room, host, { type: 'level', level: 'menengah' });
  act(room, host, { type: 'deal' });
  return { room, host };
}

test('pemain tidak pernah menerima rahasia orang lain', () => {
  for (let round = 0; round < 300; round++) {
    const { room, host } = setup(5 + round % 8), g = room.game;
    for (let t = 0; t < 400 && !g.winner; t++) {
      for (const p of room.players) {
        const v = viewFor(room, { id: p.id }), me = g.p[p.id];
        for (const k of ['roles', 'log', 'effects', 'decoys', 'level', 'bloodMoon', 'ghostVotes', 'claims', 'ready']) assert(!(k in v), `${k} bocor`);
        assert(!JSON.stringify(v).includes(room.host) && !room.players.some(q => JSON.stringify(v).includes(q.token)), 'token bocor');
        if (!isEvil(me.role)) assert(!v.me.allies);
        else if (v.me.allies) Object.entries(v.me.allies).forEach(([id, r]) => assert(r === '?' || g.p[id].role === 'X'));
        if (v.step) assert(g.step.actors.includes(p.id) && !('detail' in v.step), 'langkah orang lain bocor');
        if (g.phase === 'night' && g.victim) assert(v.players.find(q => q.id === g.victim).alive, 'korban bocor sebelum fajar');
      }
      if (['roles', 'result'].includes(g.phase) && !(g.result?.revenge && !g.result.revenge.target)) act(room, host, { type: 'night' });
      else if (g.phase === 'result') act(room, { id: g.result.revenge.by }, { type: 'revenge', id: any(g.ids.filter(i => g.p[i].alive)) });
      else if (g.phase === 'day') act(room, host, { type: 'openVote' });
      else if (g.phase === 'vote') { for (const p of room.players) if (viewFor(room, { id: p.id }).me.canVote) act(room, { id: p.id }, { type: 'vote', id: any(g.ids.filter(i => g.p[i].alive)) }); act(room, host, { type: 'closeVote' }); }
      else if (g.phase === 'night') {
        const s = g.step, ids = s.targets && [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count);
        if (s.type === 'pick') act(room, { id: s.actors[0] }, { type: 'pick', ids });
        if (s.type === 'narrator') { assert.throws(() => act(room, { id: s.actors[0] }, { type: 'pick', ids })); act(room, host, { type: 'pick', ids }); }
        if (s.type === 'ghosts') s.actors.forEach(a => act(room, { id: a }, { type: 'curse', id: any(s.targets) }));
        act(room, host, { type: 'next' });
      }
    }
    assert(g.winner);
  }
});

test('pemain tidak bisa memakai perintah narator', () => {
  const { room } = setup(7);
  for (const type of ['night', 'next', 'openVote', 'closeVote', 'deal', 'lobby', 'kick', 'claim', 'level']) assert.throws(() => act(room, { id: room.players[0].id }, { type, id: room.players[1].id, level: 'rendah' }));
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

test('nama kembar dan ruang penuh ditolak', () => {
  const room = createRoom();
  joinRoom(room, ' Ayu '); assert.throws(() => joinRoom(room, 'AYU')); assert.throws(() => joinRoom(room, '   '));
  for (let i = 0; i < 11; i++) joinRoom(room, 'P' + i);
  assert.throws(() => joinRoom(room, 'Telat'));
});
