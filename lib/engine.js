// Aturan Lentera Padam. Modul ini tidak tahu apa pun soal jaringan atau tampilan.
import { ROLES, POOLS, STEPS, WAKES, isEvil, randomSetup, MIN_PLAYERS, MAX_PLAYERS } from '../public/roles.js';

export class RuleError extends Error {}
const fail = m => { throw new RuleError(m); };
export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const FIRST = ['gelap', 'kembar', 'R', 'M', 'F', 'T', 'C'];
const LATER = ['arwah', 'R', 'M', 'F', 'P', 'X', 'S', 'D', 'J'];

// Tanpa deck, susunannya diacak seimbang dari kelompok karakter level itu, termasuk Malam Merah.
export function newGame(players, level, rnd = Math.random, deck = null, bloodMoon = false) {
  const n = players.length, pool = Object.hasOwn(POOLS, level) ? POOLS[level] : null;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`Butuh ${MIN_PLAYERS} sampai ${MAX_PLAYERS} pemain.`);
  if (!deck && !pool) fail('Level tidak dikenal.');
  let roles = deck && [...deck];
  if (!deck) { const s = randomSetup(n, level, rnd); roles = shuffle(s.deck, rnd); bloodMoon = s.bloodMoon; }
  const g = {
    level, bloodMoon, night: 0, phase: 'roles',
    ids: players.map(x => x.id), names: Object.fromEntries(players.map(x => [x.id, x.name])), p: {},
    queue: [], step: null, lastGuard: null, lastVictim: null, saksi: null,
    announce: null, vote: null, result: null, winner: null, show: null, log: [],
  };
  g.ids.forEach((id, i) => { g.p[id] = { role: roles[i], alive: true, ghostVote: true }; });
  // Kedok: karakter Terang berkekuatan yang tidak dimainkan, dan memang mungkin ada di level ini. Kalau tidak, kedoknya ketahuan bohong.
  const unused = [...(pool ? pool.terang : Object.keys(ROLES).join(''))].filter(r => !isEvil(r) && !'KW'.includes(r) && !roles.includes(r));
  g.decoys = shuffle(unused, rnd).slice(0, 2);
  clearEffects(g);
  return g;
}

function clearEffects(g) {
  g.cursed = g.poisoned = g.muted = g.slandered = g.guard = g.victim = g.saksiAnswer = null;
  g.poisonBad = false;
}
const nm = (g, id) => g.names[id];
const holder = (g, r) => g.ids.find(id => g.p[id].role === r);
export const living = g => g.ids.filter(id => g.p[id].alive);
const isAlive = (g, id) => typeof id === 'string' && Object.hasOwn(g.p, id) && g.p[id].alive;
const poisonFails = (g, id) => g.poisoned === id && g.poisonBad;
export const works = (g, id) => g.cursed !== id && !poisonFails(g, id);
export const teamOf = (g, id) => (isEvil(g.p[id].role) ? 'gelap' : 'terang');
// Semua karakter yang mungkin ada menurut pemain: yang dimainkan, ditambah kedok Sang Kelam. Urutannya tetap, jadi kedoknya tidak ketahuan.
export const roster = g => Object.keys(ROLES).flatMap(r => [...g.ids.map(id => g.p[id].role), ...g.decoys].filter(x => x === r));
const teamName = (g, id) => (teamOf(g, id) === 'gelap' ? 'Kubu Gelap' : 'Kubu Terang');
const log = (g, text) => g.log.push({ night: g.night, day: g.phase !== 'night', text });

function checkWin(g) {
  const al = living(g), evil = al.filter(id => isEvil(g.p[id].role)).length;
  if (!g.p[holder(g, 'X')].alive) g.winner = 'terang';
  else if (evil > al.length - evil || al.length <= 2) g.winner = 'gelap';
  if (g.winner) { g.phase = 'end'; g.step = null; log(g, g.winner === 'terang' ? 'Terang menang.' : 'Gelap menang.'); }
  return !!g.winner;
}

// ---------- Malam ----------
export function startNight(g) {
  if (g.phase !== 'roles' && g.phase !== 'result') fail('Belum waktunya malam.');
  if (g.phase === 'result' && g.result.revenge && !g.result.revenge.target) fail('Tunggu pilihan Pendendam.');
  g.night++;
  g.phase = 'night';
  clearEffects(g);
  g.vote = g.result = g.announce = null;
  g.queue = g.night === 1 ? [...FIRST, ...(g.bloodMoon ? ['P', 'X'] : []), 'D'] : [...LATER];
  g.stepNo = 0;
  advance(g);
}

function targetsFor(g, k, actor) {
  const others = living(g).filter(id => id !== actor);
  // Korban malam lalu selalu muncul untuk Peracun, supaya Saksi bisa diracuni tanpa membocorkan siapa dia.
  if (k === 'R' && g.lastVictim) return [...others, g.lastVictim];
  if (k === 'P') return others.filter(id => id !== g.lastGuard);
  if (k === 'C') return others.filter(id => !isEvil(g.p[id].role));
  return others;
}

// type: info (hanya melihat), ghosts (arwah memilih di HP), pick (narator mengklik yang ditunjuk pemain),
// narrator (narator yang memilih), skip (dipanggil, tetapi tidak ada kekuatan yang jalan; lihat why).
function makeStep(g, k) {
  if (k === 'gelap') {
    // Semua Gelap saling kenal, tetapi tidak ada yang diberi tahu siapa Sang Kelam.
    const actors = g.ids.filter(id => isEvil(g.p[id].role));
    return { k, type: 'info', actors, lines: Object.fromEntries(actors.map(id => {
      const mates = actors.filter(o => o !== id).map(o => nm(g, o));
      if (!mates.length) return [id, ['Kamu sendirian di Kubu Gelap.']];
      return [id, [`Teman Gelapmu: ${mates.join(', ')}.`, g.p[id].role === 'X' ? 'Mereka tidak tahu kamu Sang Kelam.' : 'Sang Kelam ada di antara kalian, tetapi kamu tidak tahu yang mana.']];
    })) };
  }
  if (k === 'kembar') {
    const [a, b] = g.ids.filter(id => g.p[id].role === 'K');
    return a ? { k, type: 'info', actors: [a, b], lines: { [a]: [`Kembaranmu adalah ${nm(g, b)}.`], [b]: [`Kembaranmu adalah ${nm(g, a)}.`] } } : null;
  }
  if (k === 'arwah') {
    const actors = g.ids.filter(id => !g.p[id].alive);
    return actors.length ? { k, type: 'ghosts', actors, targets: living(g), picks: {} } : null;
  }
  let actor;
  if (k === 'S') {
    if (!g.saksi || g.saksi.due !== g.night) return null;
    actor = g.saksi.id;
  } else {
    actor = holder(g, k);
    if (!actor) return null;
    // Role yang tidak bisa jalan tetap dipanggil, supaya pemain lain tidak bisa menebak role yang sudah mati.
    // Korban malam ini tetap memilih dan mendapat jawaban seperti biasa, jadi dia baru tahu dirinya mati saat pagi.
    // Pemburu Jejak yang baru dibunuh malam ini tidak mendapat jawaban. Narator memberi isyarat bahwa dia sudah mati.
    const why = !g.p[actor].alive ? 'mati' : k === 'J' && g.victim === actor ? 'korban' : g.cursed === actor && k !== 'X' ? 'kutuk' : '';
    if (why) return { k, type: 'skip', why, actors: [actor] };
  }
  const targets = targetsFor(g, k, actor), count = STEPS[k].count;
  if (targets.length < count) return null;
  return { k, type: k === 'C' ? 'narrator' : 'pick', actors: [actor], victim: actor === g.victim, targets, count, banned: k === 'P' && g.lastGuard && g.p[g.lastGuard].alive ? g.lastGuard : null, done: false, picked: [], answer: null, detail: '' };
}
// Masih ada yang harus dibangunkan sesudah langkah ini?
export const hasNext = g => g.queue.some(k => makeStep(g, k));
// Langkah ke berapa dari berapa, untuk garis langkah di layar narator.
export const progress = g => (g.phase === 'night' && g.step && g.stepNo ? { at: g.stepNo, of: g.stepNo + g.queue.filter(k => makeStep(g, k)).length } : null);

// at: langkah yang sedang dilihat narator. Kalau sudah berbeda, perintahnya datang dua kali, jadi ditolak.
export function advance(g, at) {
  if (g.phase !== 'night') fail('Sekarang bukan malam.');
  if (at != null && at !== g.stepNo) fail('Langkah ini sudah dilewati.');
  const s = g.step;
  if (s?.type === 'ghosts') closeCurse(g, s);
  else if (s && ['pick', 'narrator'].includes(s.type) && !s.done) fail('Langkah ini belum selesai.');
  g.step = null;
  while (g.queue.length) {
    const k = g.queue.shift(), st = makeStep(g, k);
    // Larangan Penjaga Pintu hanya untuk dua malam berturut-turut. Kalau malam ini dia tidak menjaga, larangannya hilang.
    if (k === 'P' && (!st || st.type === 'skip')) g.lastGuard = null;
    if (!st) continue;
    g.step = st;
    g.stepNo = (g.stepNo || 0) + 1;
    if (st.why === 'korban') log(g, `${ROLES[st.k].name} (${nm(g, st.actors[0])}) adalah korban malam ini, kekuatannya tidak jalan.`);
    if (st.why === 'kutuk') log(g, `${ROLES[st.k].name} (${nm(g, st.actors[0])}) terkena kutukan, kekuatannya tidak jalan.`);
    return;
  }
  dawn(g);
}

export function ghostPick(g, id, target) {
  const s = g.step;
  if (!s || s.type !== 'ghosts' || !s.actors.includes(id)) fail('Belum giliranmu.');
  if (!s.targets.includes(target)) fail('Pilihan tidak valid.');
  s.picks[id] = target;
}

function closeCurse(g, s) {
  const count = {};
  Object.values(s.picks).forEach(t => { count[t] = (count[t] || 0) + 1; });
  const m = Math.max(0, ...Object.values(count)), top = Object.keys(count).filter(t => count[t] === m);
  if (top.length === 1) { g.cursed = top[0]; log(g, `Arwah mengutuk ${nm(g, top[0])}.`); }
  else log(g, 'Kutukan arwah tidak mengenai siapa pun.');
}

// Apakah Sang Kelam terbaca di antara ids. Bayangan Kelam terbaca sebagai Sang Kelam. Musang hanya menutupi
// Sang Kelam yang dipilih bersamanya, bukan Bayangan Kelam.
function readsKelam(g, ids) {
  const has = r => ids.some(id => g.p[id].role === r && (r === 'X' || works(g, id)));
  return (has('X') && !has('U')) || has('Y');
}

export function pick(g, actor, ids, rnd = Math.random) {
  const s = g.step;
  if (!s || !['pick', 'narrator'].includes(s.type) || s.actors[0] !== actor) fail('Belum giliranmu.');
  if (s.done) fail('Pilihan sudah dikunci.');
  if (!Array.isArray(ids) || ids.length !== s.count || new Set(ids).size !== ids.length || ids.some(i => !s.targets.includes(i))) fail('Pilihan tidak valid.');
  const k = s.k, t = ids[0], names = ids.map(i => nm(g, i)).join(' dan ');
  const flip = v => (poisonFails(g, actor) ? !v : v);
  let answer = null, detail = '';
  // Korban malam ini: pilihannya tidak berpengaruh apa pun, tetapi jawaban untuk HP-nya tetap dihitung.
  if (s.victim && 'RMFP'.includes(k)) detail = 'Tidak berpengaruh, dia sudah dibunuh.';
  else switch (k) {
    case 'R':
      g.poisoned = t;
      g.poisonBad = rnd() < 0.5;
      detail = 'TC'.includes(g.p[t].role) ? 'Korban kebal.' : g.poisonBad ? 'Racunnya aktif: kekuatannya gagal.' : 'Racunnya gagal: kekuatannya tetap normal.';
      break;
    case 'M': g.muted = t; break;
    case 'F': g.slandered = t; break;
    case 'P':
      g.lastGuard = t;
      if (poisonFails(g, actor)) detail = 'Penjagaan gagal karena racun.'; else g.guard = t;
      break;
    case 'X':
      if (g.guard === t) detail = 'Gagal, rumahnya dijaga.';
      else if (g.p[t].role === 'B' && works(g, t)) detail = 'Gagal, dia Pandai Besi.';
      else { g.victim = t; detail = 'Dia mati saat fajar.'; }
      break;
    case 'T': {
      const camp = i => isEvil(g.p[i].role) && !(g.p[i].role === 'U' && works(g, i));
      answer = camp(ids[0]) === camp(ids[1]) ? 'Satu kubu' : 'Beda kubu';
      break;
    }
    case 'C': answer = `${nm(g, t)} pasti Terang`; break;
    case 'D': answer = flip(readsKelam(g, ids)) ? 'Ada Sang Kelam' : 'Tidak ada Sang Kelam'; break;
    case 'J': answer = flip(WAKES.includes(g.p[t].role)) ? 'Dia bangun' : 'Dia tidur'; break;
    case 'S': g.saksiAnswer = { ids: [...ids], yes: flip(readsKelam(g, ids)) }; break;
  }
  if ('DJS'.includes(k) && poisonFails(g, actor)) detail = 'Jawabannya terbalik karena racun.';
  Object.assign(s, { done: true, picked: [...ids], answer, detail });
  log(g, `${ROLES[k].name} (${nm(g, actor)}): ${names}.${answer && k !== 'C' ? ` ${answer}.` : ''}${detail ? ` ${detail}` : ''}`);
}

// ---------- Siang ----------
function dawn(g) {
  g.phase = 'day';
  const v = g.victim, a = g.saksiAnswer;
  g.lastVictim = v;
  g.saksi = null;
  if (v) {
    g.p[v].alive = false;
    if (g.p[v].role === 'S') g.saksi = { id: v, due: g.night + 1 };
  }
  const muted = g.muted && g.p[g.muted].alive ? g.muted : null;
  g.announce = { dead: v, team: v && teamOf(g, v), muted, saksi: a };
  const text = [v ? `${nm(g, v)} mati. Dia ${teamName(g, v)}.` : 'Tidak ada korban.'];
  if (muted) text.push(`${nm(g, muted)} dibungkam.`);
  if (a) text.push(`Saksi: Sang Kelam ${a.yes ? 'ada' : 'tidak ada'} di antara ${a.ids.map(i => nm(g, i)).join(' dan ')}.`);
  log(g, text.join(' '));
  checkWin(g);
}

// Vote dilakukan tatap muka. Narator yang menghitung, lalu mengklik nama yang mati.
export function openVote(g) {
  if (g.phase !== 'day') fail('Belum waktunya vote.');
  g.phase = 'vote';
  g.vote = { ghosts: g.ids.filter(id => !g.p[id].alive && g.p[id].ghostVote), used: [] };
}

// Tandai atau batalkan: arwah ini memakai suara terakhirnya.
export function spendGhostVote(g, id) {
  if (g.phase !== 'vote') fail('Vote belum dibuka.');
  const { ghosts, used } = g.vote;
  if (!ghosts.includes(id)) fail('Suara terakhirnya sudah terpakai.');
  g.vote.used = used.includes(id) ? used.filter(x => x !== id) : [...used, id];
}

// target null berarti tidak ada yang mati (seri, atau kota memilih lewat).
export function execute(g, target) {
  if (g.phase !== 'vote') fail('Vote belum dibuka.');
  if (target !== null && !isAlive(g, target)) fail('Pilihan tidak valid.');
  const { used } = g.vote;
  used.forEach(id => { g.p[id].ghostVote = false; });
  if (used.length) log(g, `Suara terakhir arwah terpakai: ${used.map(id => nm(g, id)).join(', ')}.`);
  g.phase = 'result';
  g.vote = null;
  g.result = { executed: target, team: target && teamOf(g, target), revenge: null };
  log(g, target ? `${nm(g, target)} mati karena vote. Dia ${teamName(g, target)}.` : 'Tidak ada yang mati karena vote.');
  if (!target) return;
  g.p[target].alive = false;
  if (!checkWin(g) && g.p[target].role === 'V' && works(g, target)) g.result.revenge = { by: target, target: null, team: null };
}

export function revenge(g, target) {
  const r = g.phase === 'result' && g.result.revenge;
  if (!r || r.target) fail('Tidak ada dendam yang harus dipilih.');
  if (!isAlive(g, target)) fail('Pilihan tidak valid.');
  Object.assign(r, { target, team: teamOf(g, target) });
  g.p[target].alive = false;
  log(g, `${nm(g, r.by)} adalah Pendendam dan membawa ${nm(g, target)}. Dia ${teamName(g, target)}.`);
  checkWin(g);
}
