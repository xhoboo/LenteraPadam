// Aturan Lentera Padam. Modul ini tidak tahu apa pun soal jaringan atau tampilan.
import { ROLES, SETUPS, BLOOD_MOON, STEPS, isEvil, MIN_PLAYERS, MAX_PLAYERS } from '../public/roles.js';

export class RuleError extends Error {}
const fail = m => { throw new RuleError(m); };
export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const FIRST = ['gelap', 'kembar', 'R', 'M', 'F', 'T', 'C'];
const LATER = ['arwah', 'R', 'M', 'F', 'P', 'X', 'S', 'D', 'J'];
const WAKES = 'DPJXRMF'; // karakter yang bangun mulai malam kedua

export function newGame(players, level, rnd = Math.random, deck = null, bloodMoon = BLOOD_MOON.includes(players.length)) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`Butuh ${MIN_PLAYERS} sampai ${MAX_PLAYERS} pemain.`);
  if (!deck && !SETUPS[level]) fail('Level tidak dikenal.');
  const roles = deck ? [...deck] : shuffle(SETUPS[level][n], rnd);
  const g = {
    level, bloodMoon, night: 0, phase: 'roles',
    ids: players.map(x => x.id), names: Object.fromEntries(players.map(x => [x.id, x.name])), p: {},
    queue: [], step: null, lastGuard: null, lastVictim: null, saksi: null,
    announce: null, vote: null, result: null, winner: null, history: [], log: [],
  };
  g.ids.forEach((id, i) => { g.p[id] = { role: roles[i], alive: true, ghostVote: true, ready: false, notes: [] }; });
  const unused = Object.keys(ROLES).filter(r => !isEvil(r) && r !== 'K' && !roles.includes(r));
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
const poisonFails = (g, id) => g.poisoned === id && g.poisonBad;
const works = (g, id) => g.cursed !== id && !poisonFails(g, id);
const note = (g, id, text) => g.p[id].notes.push({ night: g.night, text });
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

function makeStep(g, k) {
  if (k === 'gelap') return { k, type: 'info', actors: g.ids.filter(id => isEvil(g.p[id].role)) };
  if (k === 'kembar') {
    const actors = g.ids.filter(id => g.p[id].role === 'K');
    return actors.length ? { k, type: 'info', actors } : null;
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
    if (!actor || !g.p[actor].alive || actor === g.victim) return null;
    if (g.cursed === actor && k !== 'X') { log(g, `${ROLES[k].name} (${nm(g, actor)}) terkena kutukan dan dilewati.`); return null; }
  }
  const targets = targetsFor(g, k, actor), count = STEPS[k].count;
  if (targets.length < count) return null;
  return { k, type: k === 'C' ? 'narrator' : 'pick', actors: [actor], targets, count, done: false, picked: [], answer: null, detail: '' };
}

export function advance(g) {
  if (g.phase !== 'night') fail('Sekarang bukan malam.');
  const s = g.step;
  if (s) {
    if (s.type === 'ghosts') closeCurse(g, s);
    else if (s.type !== 'info' && !s.done) fail('Langkah ini belum selesai.');
  }
  g.step = null;
  while (g.queue.length) {
    const st = makeStep(g, g.queue.shift());
    if (st) { g.step = st; if (st.type === 'info') giveInfo(g, st); return; }
  }
  dawn(g);
}

function giveInfo(g, s) {
  if (s.k === 'kembar') {
    const [a, b] = s.actors;
    note(g, a, `Kembaranmu adalah ${nm(g, b)}.`);
    note(g, b, `Kembaranmu adalah ${nm(g, a)}.`);
    return;
  }
  const x = holder(g, 'X');
  for (const id of s.actors) {
    const mates = s.actors.filter(o => o !== id && o !== x).map(o => nm(g, o));
    if (id !== x) note(g, id, `Sang Kelam adalah ${nm(g, x)}.`);
    if (mates.length) note(g, id, `Teman Gelap: ${mates.join(', ')}.`);
    if (id === x && g.decoys.length) note(g, id, `Kedokmu: ${g.decoys.map(r => ROLES[r].name).join(' atau ')}. ${g.decoys.length > 1 ? 'Keduanya tidak' : 'Karakter itu tidak'} dipakai di game ini.`);
  }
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

// Apakah Sang Kelam terbaca di antara ids, setelah tipuan Musang dan Bayangan Kelam.
function readsKelam(g, ids) {
  if (ids.some(id => g.p[id].role === 'U' && works(g, id))) return false;
  return ids.some(id => g.p[id].role === 'X' || (g.p[id].role === 'Y' && works(g, id)));
}

export function pick(g, actor, ids, rnd = Math.random) {
  const s = g.step;
  if (!s || !['pick', 'narrator'].includes(s.type) || s.actors[0] !== actor) fail('Belum giliranmu.');
  if (s.done) fail('Pilihan sudah dikunci.');
  if (!Array.isArray(ids) || ids.length !== s.count || new Set(ids).size !== ids.length || ids.some(i => !s.targets.includes(i))) fail('Pilihan tidak valid.');
  const k = s.k, t = ids[0], names = ids.map(i => nm(g, i)).join(' dan ');
  const flip = v => (poisonFails(g, actor) ? !v : v);
  let answer = null, detail = '';
  switch (k) {
    case 'R':
      g.poisoned = t;
      g.poisonBad = rnd() < 0.5;
      detail = 'TC'.includes(g.p[t].role) ? 'Korban kebal.' : g.poisonBad ? 'Koin buruk: kekuatannya gagal.' : 'Koin baik: kekuatannya tetap normal.';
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
  note(g, actor, k === 'C' ? `${answer}.` : answer ? `${names}. ${answer}.` : `Kamu memilih ${names}.`);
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
  g.announce = { dead: v, muted, saksi: a };
  const text = [v ? `${nm(g, v)} mati.` : 'Tidak ada korban.'];
  if (muted) text.push(`${nm(g, muted)} dibungkam.`);
  if (a) text.push(`Saksi: Sang Kelam ${a.yes ? 'ada' : 'tidak ada'} di antara ${a.ids.map(i => nm(g, i)).join(' dan ')}.`);
  g.history.push({ title: `Pagi ${g.night}`, text: text.join(' ') });
  log(g, text.join(' '));
  checkWin(g);
}

export function openVote(g) {
  if (g.phase !== 'day') fail('Belum waktunya vote.');
  g.phase = 'vote';
  g.vote = { picks: {}, closesAt: null };
}

export const canVote = (g, id) => (g.p[id].alive ? g.muted !== id : g.p[id].ghostVote);

export function castVote(g, id, target) {
  if (g.phase !== 'vote') fail('Vote sudah ditutup.');
  if (!canVote(g, id)) fail('Kamu tidak bisa vote.');
  if (target === null) { delete g.vote.picks[id]; return; }
  if (target === 'skip' ? !g.p[id].alive : !(g.p[target] && g.p[target].alive)) fail('Pilihan tidak valid.');
  g.vote.picks[id] = target;
}

export function closeVote(g) {
  if (g.phase !== 'vote') fail('Vote belum dibuka.');
  const { picks } = g.vote, totals = {};
  let skip = 0;
  const add = (t, n) => { totals[t] = (totals[t] || 0) + n; };
  for (const id of g.ids) {
    if (!canVote(g, id)) continue;
    const me = g.p[id], t = picks[id];
    if (!me.alive) { if (t) { add(t, 1); me.ghostVote = false; } continue; }
    const weight = me.role === 'L' && works(g, id) ? 2 : 1;
    if (t && t !== 'skip') add(t, weight); else skip += weight; // yang tidak memilih dianggap Lewati
  }
  if (g.slandered && g.p[g.slandered].alive) add(g.slandered, 1);
  const m = Math.max(0, ...Object.values(totals)), top = Object.keys(totals).filter(t => totals[t] === m);
  const executed = m > skip && top.length === 1 ? top[0] : null;
  g.phase = 'result';
  g.result = { totals, skip, picks: { ...picks }, executed, reason: executed ? null : skip > m || m === 0 ? 'lewati' : 'seri', revenge: null };
  const list = Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([id, c]) => `${nm(g, id)} ${c}`);
  if (skip) list.push(`Lewati ${skip}`);
  const text = `${list.join(', ') || 'Tidak ada suara'}. ${executed ? `${nm(g, executed)} dieksekusi.` : 'Tidak ada eksekusi.'}`;
  g.history.push({ title: `Vote ${g.night}`, text });
  log(g, text);
  if (!executed) return;
  g.p[executed].alive = false;
  if (!checkWin(g) && g.p[executed].role === 'V' && works(g, executed)) g.result.revenge = { by: executed, target: null };
}

export function revenge(g, id, target) {
  const r = g.phase === 'result' && g.result.revenge;
  if (!r || r.target || r.by !== id) fail('Belum giliranmu.');
  if (!g.p[target] || !g.p[target].alive) fail('Pilihan tidak valid.');
  r.target = target;
  g.p[target].alive = false;
  const text = `${nm(g, id)} ternyata Pendendam dan membawa ${nm(g, target)}.`;
  g.history.push({ title: `Dendam ${g.night}`, text });
  log(g, text);
  checkWin(g);
}
