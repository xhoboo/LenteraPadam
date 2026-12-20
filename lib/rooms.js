// Ruang permainan: siapa yang ada di dalam, apa yang boleh dia lakukan, dan apa yang boleh dia lihat.
import { randomBytes, randomInt } from 'node:crypto';
import * as E from './engine.js';
import { ROLES, MIN_PLAYERS, MAX_PLAYERS, POOLS, deckError, decoyOptions } from '../public/roles.js';

const fail = m => { throw new E.RuleError(m); };
// Kunci dari HP tidak boleh mengenai bawaan JavaScript seperti toString atau __proto__.
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // tanpa I dan O supaya mudah dibaca
const token = () => randomBytes(18).toString('base64url');

export function cleanName(v) {
  const name = String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 12).trim();
  if (!name) fail('Isi namamu dulu.');
  return name;
}

export const SHOW_MS = 15000; // lama role tampil saat narator membukanya untuk pemain yang lupa
export function createRoom() {
  const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  // topic: saluran kabar yang hanya diketahui orang di dalam ruang.
  return { code, host: token(), topic: 'lentera-' + token(), players: [], level: 'rendah', custom: null, applied: null, game: null, claims: [], pingAt: 0 };
}

// Kalau narator mengatur sendiri, ruang penuh sesuai jumlah yang dia pilih.
const capacity = room => (room.level === 'custom' ? room.custom.size : MAX_PLAYERS);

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
  if (room.players.length >= capacity(room)) fail('Ruang sudah penuh.');
  let id;
  do id = randomBytes(4).toString('hex'); while (room.players.some(p => p.id === id));
  const p = { id, name, token: token(), ready: false };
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

function setCustom(room, m) {
  const size = Number(m.size), deck = String(m.deck ?? '');
  if (!Number.isInteger(size) || size < MIN_PLAYERS || size > MAX_PLAYERS) fail(`Jumlah pemain harus ${MIN_PLAYERS} sampai ${MAX_PLAYERS}.`);
  const bad = deckError(deck, size);
  if (bad) fail(bad);
  if (room.players.length > size) fail(`Sudah ada ${room.players.length} pemain di ruang ini.`);
  // Kedok dipilih narator. Yang belum dipilih diisi acak dari sisa karakter, supaya pemain melihat daftar yang sama dengan saat dimainkan.
  const options = decoyOptions(deck), want = Math.min(2, options.length);
  const decoys = [...new Set(Array.isArray(m.decoys) ? m.decoys : [])].filter(r => own(ROLES, r) && options.includes(r)).slice(0, want);
  for (const r of E.shuffle(options.filter(x => !decoys.includes(x)))) if (decoys.length < want) decoys.push(r);
  room.custom = { size, deck, bloodMoon: !!m.bloodMoon, decoys };
  room.level = 'custom';
}
// Pengaturan yang sedang dipilih narator. Pemain hanya melihat yang sudah diterapkan.
const settings = room => (room.level === 'custom' ? { level: 'custom', custom: room.custom } : { level: room.level });
const fresh = room => !!room.applied && JSON.stringify(room.applied) === JSON.stringify(settings(room));
function deal(room) {
  if (!fresh(room)) fail(room.applied ? 'Pengaturan ruang berubah. Terapkan dulu.' : 'Terapkan pengaturan ruang dulu.');
  const mine = room.level === 'custom' && room.custom;
  if (mine && room.players.length !== mine.size) fail(`Susunan ini untuk ${mine.size} pemain.`);
  if (mine) return E.newGame(room.players, room.level, Math.random, E.shuffle([...mine.deck]), mine.bloodMoon, mine.decoys);
  // Rendah dan menengah: susunannya diacak seimbang tiap kali dibagikan.
  if (!own(POOLS, room.level)) fail('Level tidak dikenal.');
  return E.newGame(room.players, room.level);
}
function toLobby(room) {
  room.game = null; room.claims = [];
  room.players.forEach(p => { p.ready = false; });
}

const needGame = room => room.game || fail('Game belum dimulai.');

export function act(room, who, m) {
  const g = room.game;
  if (who.pending) fail('Tunggu izin narator.');
  if (who.host) {
    switch (m.type) {
      case 'level': if (g || !own(POOLS, m.level)) fail('Level tidak bisa diubah sekarang.'); room.level = m.level; return;
      case 'custom': if (g) fail('Susunan tidak bisa diubah saat game berjalan.'); return setCustom(room, m);
      case 'apply': if (g) fail('Pengaturan tidak bisa diubah saat game berjalan.'); room.applied = JSON.parse(JSON.stringify(settings(room))); return;
      case 'kick': if (g) fail('Tidak bisa mengeluarkan pemain saat game berjalan.'); room.players = room.players.filter(p => p.id !== m.id); return;
      // again: acak ulang yang sengaja. Tanpa itu, ketukan ganda pada Bagikan karakter tidak mengacak ulang.
      case 'deal': if (g && (g.phase !== 'roles' || !m.again)) fail('Karakter sudah dibagikan.'); room.game = deal(room); return;
      case 'lobby': return toLobby(room);
      case 'night': return E.startNight(needGame(room));
      case 'next': return E.advance(needGame(room), Number.isInteger(m.at) ? m.at : null);
      case 'pick': { const s = needGame(room).step; if (!s || !s.actors) fail('Tidak ada langkah aktif.'); return E.pick(g, s.actors[0], m.ids); }
      case 'openVote': return E.openVote(needGame(room));
      case 'spend': return E.spendGhostVote(needGame(room), m.id);
      case 'execute': return E.execute(needGame(room), m.id ?? null);
      case 'revenge': return E.revenge(needGame(room), m.id);
      case 'show': if (!own(needGame(room).p, m.id)) fail('Pemain tidak ditemukan.'); g.show = { id: m.id, until: Date.now() + SHOW_MS }; return;
      case 'claim': {
        const c = room.claims.find(x => x.id === m.id);
        if (c && m.ok) room.players.find(p => p.id === c.id).token = c.token;
        room.claims = room.claims.filter(x => x.id !== m.id);
        return;
      }
    }
  } else {
    const id = who.id;
    // Selama permainan, pemain tidak mengendalikan apa pun. Satu-satunya pengecualian: arwah memilih kutukan.
    switch (m.type) {
      case 'leave': if (g) fail('Game sedang berjalan.'); room.players = room.players.filter(p => p.id !== id); return;
      case 'ready': if (g) fail('Game sedang berjalan.'); { const p = room.players.find(x => x.id === id); p.ready = !p.ready; } return;
      case 'curse': return E.ghostPick(needGame(room), id, m.id);
    }
  }
  fail('Perintah tidak dikenal.');
}

// Satu-satunya jalan data keluar dari server. Pemain hanya menerima yang boleh dia ketahui.
export function viewFor(room, who, online = () => true) {
  const g = room.game;
  if (who.pending) return { code: room.code, phase: 'pending', players: [] };
  const v = { code: room.code, host: !!who.host, phase: g ? g.phase : 'lobby', players: room.players.map(p => ({ id: p.id, name: p.name, alive: g ? g.p[p.id].alive : true, online: online(p.id), ready: !!p.ready })) };
  if (!g && room.applied?.custom) v.size = room.applied.custom.size;
  // applied: pengaturan yang sudah diterapkan narator, untuk ruang tunggu pemain.
  if (!g) v.applied = room.applied;
  if (who.host) { v.level = room.level; v.custom = room.custom; v.fresh = fresh(room); v.claims = room.claims.map(c => c.id); }
  else v.me = { id: who.id };
  if (!g) return v;

  v.night = g.night;
  if (['day', 'end'].includes(g.phase)) v.announce = g.announce;
  if (['result', 'end'].includes(g.phase)) v.result = g.result;
  if (['day', 'end'].includes(g.phase)) v.roster = E.roster(g);
  if (g.phase === 'end') { v.winner = g.winner; v.roles = Object.fromEntries(g.ids.map(id => [id, g.p[id].role])); }

  const s = g.step;
  if (who.host) {
    v.roles = Object.fromEntries(g.ids.map(id => [id, g.p[id].role]));
    Object.assign(v, { bloodMoon: g.bloodMoon, decoys: g.decoys, log: g.log, step: s, vote: g.vote, last: g.phase === 'night' && !E.hasNext(g), progress: E.progress(g) });
    v.effects = { cursed: g.cursed, poisoned: g.poisoned, poisonBad: g.poisonBad, muted: g.muted, slandered: g.slandered, guard: g.guard, victim: g.victim, saksi: g.saksi?.id ?? null };
    v.ghostVotes = g.ids.filter(id => !g.p[id].alive && g.p[id].ghostVote);
    return v;
  }

  // Role hanya dikirim saat memang sedang ditampilkan di layarnya.
  const me = g.p[who.id], left = g.show?.id === who.id ? g.show.until - Date.now() : 0, awake = s?.actors.includes(who.id);
  if (g.phase === 'roles' || left > 0) { v.me.role = me.role; if (me.role === 'X') v.me.decoys = g.decoys; }
  if (left > 0) v.me.showFor = left;
  if (awake) {
    v.step = { k: s.k, type: s.type };
    if (s.type === 'info') v.step.lines = s.lines[who.id];
    else if (s.type === 'ghosts') Object.assign(v.step, { targets: s.targets, mine: s.picks[who.id] ?? null });
    else if (s.type === 'skip') v.step.why = s.why;
    // Jawaban Pemburu Jejak hanya disampaikan narator dengan isyarat, tidak lewat HP.
    else Object.assign(v.step, { count: s.count, banned: s.banned, done: s.done, picked: s.k === 'C' ? [] : s.picked, answer: s.k === 'J' ? null : s.answer, immune: g.cursed === who.id });
  }
  return v;
}
