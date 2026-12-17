// Ruang permainan: siapa yang ada di dalam, apa yang boleh dia lakukan, dan apa yang boleh dia lihat.
import { randomBytes, randomInt } from 'node:crypto';
import * as E from './engine.js';
import { ROLES, MIN_PLAYERS, MAX_PLAYERS, SETUPS, isEvil, deckError } from '../public/roles.js';
import { botPlayers, botsBusy, botHint, human, practiceVote } from './bots.js';

const fail = m => { throw new E.RuleError(m); };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // tanpa I dan O supaya mudah dibaca
const token = () => randomBytes(18).toString('base64url');

export function cleanName(v) {
  const name = String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 12).trim();
  if (!name) fail('Isi namamu dulu.');
  return name;
}

const PRACTICE_SIZE = 8;
const SHOW_MS = 15000; // lama role tampil saat narator membukanya untuk pemain yang lupa
// practice: '' ruang biasa, 'narrator' semua pemainnya bot, 'player' semua bot kecuali pemain pertama.
export function createRoom(practice = '', name = '') {
  const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  const players = practice ? botPlayers(PRACTICE_SIZE, practice === 'player' ? cleanName(name || 'Kamu') : null) : [];
  // topic: saluran kabar yang hanya diketahui orang di dalam ruang.
  return { code, host: token(), topic: 'lentera-' + token(), players, level: 'rendah', custom: null, practice, want: '', game: null, claims: [], pingAt: 0 };
}

// Kalau narator mengatur sendiri, ruang penuh sesuai jumlah yang dia pilih.
const capacity = room => (room.level === 'custom' ? room.custom.size : MAX_PLAYERS);

export function joinRoom(room, rawName) {
  if (room.practice) fail('Ini ruang latihan. Minta kode ruang yang lain.');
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
  const p = { id: randomBytes(4).toString('hex'), name, token: token(), ready: false };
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
  if (room.practice) room.players = botPlayers(size);
  else if (room.players.length > size) fail(`Sudah ada ${room.players.length} pemain di ruang ini.`);
  room.custom = { size, deck, bloodMoon: !!m.bloodMoon };
  room.level = 'custom';
}
function deal(room) {
  const mine = room.level === 'custom' && room.custom;
  if (mine && room.players.length !== mine.size) fail(`Susunan ini untuk ${mine.size} pemain.`);
  const set = mine ? mine.deck : SETUPS[room.level][room.players.length];
  if (!set) fail(`Butuh ${MIN_PLAYERS} sampai ${MAX_PLAYERS} pemain.`);
  const deck = E.shuffle([...set]), at = room.want ? deck.indexOf(room.want) : -1;
  if (at > 0) [deck[0], deck[at]] = [deck[at], deck[0]]; // latihan pemain: role yang ingin dicoba
  return E.newGame(room.players, room.level, Math.random, deck, mine ? mine.bloodMoon : undefined);
}
function toLobby(room) {
  room.game = null; room.claims = []; room.tally = null;
  room.players.forEach(p => { p.ready = !!room.practice; });
}

const needGame = room => room.game || fail('Game belum dimulai.');

// Latihan pemain: satu tombol untuk maju, karena narator aslinya tidak ada.
function go(room) {
  const g = room.game;
  if (!g) { room.game = deal(room); return; }
  switch (g.phase) {
    case 'roles': case 'result': return E.startNight(g);
    case 'day': room.tally = null; return E.openVote(g);
    case 'night':
      if (!g.step.actors.includes(human(room)) || (g.step.type === 'ghosts' && !g.step.picks[human(room)])) fail('Belum giliranmu.');
      return E.advance(g);
    default: fail('Belum bisa lanjut.');
  }
}
function practiceAct(room, id, m) {
  const g = room.game;
  switch (m.type) {
    case 'bots': if (g || !SETUPS.rendah[m.n]) fail('Jumlah pemain tidak bisa diubah sekarang.'); { const [me] = room.players; room.players = [me, ...botPlayers(m.n, me.name).slice(1)]; } return true;
    case 'level': if (g || !SETUPS[m.level]) fail('Level tidak bisa diubah sekarang.'); room.level = m.level; return true;
    case 'want': if (g || (m.role && !ROLES[m.role])) fail('Role tidak bisa diubah sekarang.'); room.want = m.role || ''; return true;
    case 'go': go(room); return true;
    case 'point': E.pick(needGame(room), id, m.ids); return true;
    case 'vote': needGame(room); practiceVote(room, m.id); return true;
    case 'revenge': if (needGame(room).result?.revenge?.by !== id) fail('Belum giliranmu.'); E.revenge(g, m.id); return true;
    case 'lobby': toLobby(room); return true;
  }
  return false;
}

export function act(room, who, m) {
  const g = room.game;
  if (who.pending) fail('Tunggu izin narator.');
  if (who.host) {
    switch (m.type) {
      case 'level': if (g || !SETUPS[m.level]) fail('Level tidak bisa diubah sekarang.'); room.level = m.level; return;
      case 'custom': if (g) fail('Susunan tidak bisa diubah saat game berjalan.'); return setCustom(room, m);
      case 'bots': if (g || !room.practice || !SETUPS.rendah[m.n]) fail('Jumlah bot tidak bisa diubah sekarang.'); room.players = botPlayers(m.n); if (room.level === 'custom') room.level = 'rendah'; return;
      case 'kick': if (g) fail('Tidak bisa mengeluarkan pemain saat game berjalan.'); room.players = room.players.filter(p => p.id !== m.id); return;
      case 'deal': if (g && g.phase !== 'roles') fail('Game sudah berjalan.'); room.game = deal(room); return;
      case 'lobby': return toLobby(room);
      case 'night': return E.startNight(needGame(room));
      case 'next': return E.advance(needGame(room));
      case 'pick': { const s = needGame(room).step; if (!s || !s.actors) fail('Tidak ada langkah aktif.'); return E.pick(g, s.actors[0], m.ids); }
      case 'openVote': return E.openVote(needGame(room));
      case 'spend': return E.spendGhostVote(needGame(room), m.id);
      case 'execute': return E.execute(needGame(room), m.id ?? null);
      case 'revenge': return E.revenge(needGame(room), m.id);
      case 'show': if (!needGame(room).p[m.id]) fail('Pemain tidak ditemukan.'); g.show = { id: m.id, until: Date.now() + SHOW_MS }; return;
      case 'claim': {
        const c = room.claims.find(x => x.id === m.id);
        if (c && m.ok) room.players.find(p => p.id === c.id).token = c.token;
        room.claims = room.claims.filter(x => x.id !== m.id);
        return;
      }
    }
  } else {
    const id = who.id;
    if (room.practice && practiceAct(room, id, m)) return;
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
  if (room.practice) { v.practice = room.practice; v.busy = botsBusy(room); }
  if (!g && room.level === 'custom') v.size = room.custom.size;
  if (who.host) { v.level = room.level; v.custom = room.custom; v.claims = room.claims.map(c => c.id); }
  else v.me = { id: who.id };
  if (!g) { if (room.practice === 'player') { v.level = room.level; v.want = room.want; } return v; }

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
    if (room.practice) v.hint = botHint(room);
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
    else Object.assign(v.step, { count: s.count, banned: s.banned, done: s.done, picked: s.k === 'C' ? [] : s.picked, answer: s.answer, immune: g.cursed === who.id });
  }
  if (room.practice === 'player') {
    v.me.alive = me.alive;
    v.voice = g.phase === 'night' ? s.k : null;
    if (awake && s.type === 'pick') v.step.targets = s.targets;
    if (g.phase === 'vote') v.me.canVote = me.alive ? g.muted !== who.id : me.ghostVote;
    if (['result', 'end'].includes(g.phase) && g.result) v.tally = room.tally;
  }
  return v;
}
