// Ruang permainan: siapa yang ada di dalam, apa yang boleh dia lakukan, dan apa yang boleh dia lihat.
import { randomBytes, randomInt } from 'node:crypto';
import * as E from './engine.js';
import { MAX_PLAYERS, SETUPS, isEvil } from '../public/roles.js';

const fail = m => { throw new E.RuleError(m); };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // tanpa I dan O supaya mudah dibaca
const token = () => randomBytes(18).toString('base64url');

export function cleanName(v) {
  const name = String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 12).trim();
  if (!name) fail('Isi namamu dulu.');
  return name;
}

export function createRoom() {
  const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  // topic: saluran kabar yang hanya diketahui orang di dalam ruang.
  return { code, host: token(), topic: 'lentera-' + token(), players: [], level: 'rendah', game: null, claims: [], pingAt: 0 };
}

export function joinRoom(room, rawName) {
  const name = cleanName(rawName);
  const same = room.players.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (room.game) {
    // Pemain yang kehilangan HP atau browsernya bisa kembali, tetapi narator harus mengizinkan.
    if (!same) fail('Game sudah berjalan. Kalau kamu pemainnya, tulis nama yang sama persis.');
    room.claims = room.claims.filter(c => c.id !== same.id);
    const t = token();
    room.claims.push({ id: same.id, token: t });
    return { token: t, pending: true };
  }
  if (same) fail('Nama itu sudah dipakai di ruang ini.');
  if (room.players.length >= MAX_PLAYERS) fail('Ruang sudah penuh.');
  const p = { id: randomBytes(4).toString('hex'), name, token: token() };
  room.players.push(p);
  return { token: p.token };
}

export function whoIs(room, t) {
  if (!t) return null;
  if (t === room.host) return { host: true };
  const p = room.players.find(x => x.token === t);
  if (p) return { id: p.id };
  const c = room.claims.find(x => x.token === t);
  return c ? { pending: c.id } : null;
}

const needGame = room => room.game || fail('Game belum dimulai.');

// Tidak ada server yang terus menyala, jadi vote yang waktunya habis ditutup oleh permintaan pertama sesudahnya.
export function settle(room) {
  const g = room.game;
  if (g?.phase !== 'vote' || !g.vote.closesAt || Date.now() < g.vote.closesAt) return false;
  E.closeVote(g);
  return true;
}

export function act(room, who, m) {
  const g = room.game;
  if (who.pending) fail('Tunggu izin narator.');
  if (who.host) {
    switch (m.type) {
      case 'level': if (g || !SETUPS[m.level]) fail('Level tidak bisa diubah sekarang.'); room.level = m.level; return;
      case 'kick': if (g) fail('Tidak bisa mengeluarkan pemain saat game berjalan.'); room.players = room.players.filter(p => p.id !== m.id); return;
      case 'deal': if (g && g.phase !== 'roles') fail('Game sudah berjalan.'); room.game = E.newGame(room.players, room.level); return;
      case 'lobby': room.game = null; room.claims = []; return;
      case 'night': return E.startNight(needGame(room));
      case 'next': return E.advance(needGame(room));
      case 'pick': { const s = needGame(room).step; if (!s || !s.actors) fail('Tidak ada langkah aktif.'); return E.pick(g, s.actors[0], m.ids); }
      case 'openVote': return E.openVote(needGame(room));
      case 'countdown': if (needGame(room).phase !== 'vote') fail('Vote belum dibuka.'); g.vote.closesAt = Date.now() + 10000; return;
      case 'cancelCountdown': if (needGame(room).phase === 'vote') g.vote.closesAt = null; return;
      case 'closeVote': return E.closeVote(needGame(room));
      case 'revenge': { const r = needGame(room).result?.revenge; if (!r) fail('Tidak ada dendam.'); return E.revenge(g, r.by, m.id); }
      case 'claim': {
        const c = room.claims.find(x => x.id === m.id);
        if (c && m.ok) room.players.find(p => p.id === c.id).token = c.token;
        room.claims = room.claims.filter(x => x.id !== m.id);
        return;
      }
    }
  } else {
    const id = who.id;
    switch (m.type) {
      case 'leave': if (g) fail('Game sedang berjalan.'); room.players = room.players.filter(p => p.id !== id); return;
      case 'ready': needGame(room).p[id].ready = true; return;
      case 'pick': if (needGame(room).step?.type !== 'pick') fail('Belum giliranmu.'); return E.pick(g, id, m.ids);
      case 'curse': return E.ghostPick(needGame(room), id, m.id);
      case 'vote': return E.castVote(needGame(room), id, m.id);
      case 'revenge': return E.revenge(needGame(room), id, m.id);
    }
  }
  fail('Perintah tidak dikenal.');
}

// Satu-satunya jalan data keluar dari server. Pemain hanya menerima yang boleh dia ketahui.
export function viewFor(room, who, online = () => true) {
  const g = room.game;
  const v = { code: room.code, host: !!who.host, phase: g ? g.phase : 'lobby', players: room.players.map(p => ({ id: p.id, name: p.name, alive: g ? g.p[p.id].alive : true, online: online(p.id) })) };
  if (who.pending) return { code: room.code, phase: 'pending', players: [] };
  if (who.host) { v.level = room.level; v.claims = room.claims.map(c => c.id); }
  else v.me = { id: who.id };
  if (!g) return v;

  Object.assign(v, { night: g.night, announce: g.announce, history: g.history, winner: g.winner, result: g.result });
  if (g.vote && g.phase === 'vote') v.vote = { picks: g.vote.picks, closesIn: g.vote.closesAt ? Math.max(0, g.vote.closesAt - Date.now()) : null, muted: g.muted };
  if (g.phase === 'end') { v.roles = Object.fromEntries(g.ids.map(id => [id, g.p[id].role])); v.log = g.log; }

  const s = g.step;
  if (who.host) {
    v.bloodMoon = g.bloodMoon; v.decoys = g.decoys; v.log = g.log; v.step = s; v.ready = g.ids.filter(id => g.p[id].ready);
    v.roles = Object.fromEntries(g.ids.map(id => [id, g.p[id].role]));
    v.effects = { cursed: g.cursed, poisoned: g.poisoned, poisonBad: g.poisonBad, muted: g.muted, slandered: g.slandered, guard: g.guard, victim: g.victim, saksi: g.saksi?.id ?? null };
    v.ghostVotes = g.ids.filter(id => !g.p[id].alive && g.p[id].ghostVote);
    return v;
  }

  const me = g.p[who.id];
  Object.assign(v.me, { role: me.role, alive: me.alive, ghostVote: me.ghostVote, ready: me.ready, notes: me.notes, cursed: g.cursed === who.id, canVote: E.canVote(g, who.id) });
  if (s && s.actors.includes(who.id)) {
    if (s.type === 'ghosts') v.step = { k: s.k, type: s.type, targets: s.targets, picks: s.picks };
    else if (s.type === 'info') v.step = { k: s.k, type: s.type };
    else if (s.type === 'narrator') v.step = s.done ? { k: s.k, type: 'info' } : null;
    else v.step = { k: s.k, type: s.type, count: s.count, targets: s.targets, done: s.done, picked: s.picked, answer: s.answer };
  }
  if (isEvil(me.role) && g.night > 0) v.me.allies = Object.fromEntries(g.ids.filter(id => id !== who.id && isEvil(g.p[id].role)).map(id => [id, g.p[id].role === 'X' ? 'X' : '?']));
  return v;
}
