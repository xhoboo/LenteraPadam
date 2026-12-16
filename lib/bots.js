// Pemain bot untuk latihan. Tidak ada proses yang terus menyala: tiap kali HP bertanya, bot maju
// sedikit kalau jedanya sudah lewat. Latihan narator: bot hanya "menunjuk", narator yang mengklik.
// Latihan pemain: narator ikut dijalankan otomatis, dan menunggu hanya saat giliran pemainnya.
import { randomBytes } from 'node:crypto';
import * as E from './engine.js';
import { isEvil } from '../public/roles.js';

const NAMES = ['Bimo', 'Citra', 'Dodi', 'Eka', 'Fajar', 'Gita', 'Hana', 'Indra', 'Joko', 'Kirana', 'Lestari', 'Maya'];
const THINK = 1300, STEP = 2300;
const any = a => a[Math.floor(Math.random() * a.length)];
const some = (a, n) => [...a].sort(() => Math.random() - 0.5).slice(0, n);

// me: nama orang sungguhan di latihan pemain. Dia selalu duduk paling depan.
export function botPlayers(n, me = null) {
  const names = me ? [me, ...NAMES.filter(x => x.toLowerCase() !== me.toLowerCase())] : NAMES;
  return names.slice(0, n).map(name => ({ id: randomBytes(4).toString('hex'), name, token: randomBytes(18).toString('base64url'), ready: true }));
}
export const human = room => (room.practice === 'player' ? room.players[0].id : null);

const evil = (g, id) => isEvil(g.p[id].role);
const good = (g, ids) => { const l = ids.filter(id => !evil(g, id)); return l.length ? l : ids; };
const aim = (g, id, ids) => (evil(g, id) ? good(g, ids) : ids);
const keyOf = g => [g.phase, g.night, g.step?.k, g.step?.done, g.result?.revenge?.target].join('/');

// Suara bot hari ini. lean: pilihan pemain sungguhan, yang diikuti sebagian bot.
function botVotes(g, skip, lean) {
  const al = E.living(g), a = any(al), b = any(good(g, al)), out = {};
  for (const id of g.ids) {
    // Arwah menyimpan suara terakhirnya sampai pemain hidup tinggal sedikit.
    if (id === skip || (g.p[id].alive ? g.muted === id : !g.p[id].ghostVote || al.length > 5)) continue;
    const r = Math.random(), follow = lean && lean !== 'skip' && Math.random() < 0.35;
    let t = evil(g, id) ? (r < 0.75 ? b : any(good(g, al))) : follow ? lean : r < 0.55 ? a : r < 0.8 ? b : r < 0.92 ? any(al) : 'skip';
    if (t === id) t = any(al.filter(x => x !== id));
    if (t === 'skip' && !g.p[id].alive) t = a;
    out[id] = t;
  }
  return out;
}

// Menghitung vote seperti narator: Lurah 2 suara, fitnah tambah 1, seri atau kalah dari Lewati berarti tidak ada yang mati.
export function countVotes(g, picks) {
  const totals = {};
  for (const [id, t] of Object.entries(picks)) totals[t] = (totals[t] || 0) + (g.p[id].alive && g.p[id].role === 'L' && E.works(g, id) ? 2 : 1);
  if (g.slandered && g.p[g.slandered].alive) totals[g.slandered] = (totals[g.slandered] || 0) + 1;
  const { skip = 0, ...rest } = totals, m = Math.max(0, ...Object.values(rest)), top = Object.keys(rest).filter(t => rest[t] === m);
  return { totals: rest, skip, dead: m > skip && top.length === 1 ? top[0] : null };
}

// Pemain sungguhan menunjuk seseorang saat vote di latihan pemain.
export function practiceVote(room, target) {
  const g = room.game, me = human(room), al = E.living(g), can = g.p[me].alive ? g.muted !== me : g.p[me].ghostVote;
  if (g.phase !== 'vote') throw new E.RuleError('Vote belum dibuka.');
  if (target !== 'skip' && (!can || !al.includes(target))) throw new E.RuleError('Pilihan tidak valid.');
  const picks = botVotes(g, me, target);
  if (can && (target !== 'skip' || g.p[me].alive)) picks[me] = target;
  Object.keys(picks).filter(id => !g.p[id].alive).forEach(id => E.spendGhostVote(g, id));
  const c = countVotes(g, picks);
  E.execute(g, c.dead);
  room.tally = { picks, totals: c.totals, skip: c.skip };
}

// Apa yang sedang ditunggu dari bot. null berarti giliran orang sungguhan.
function duty(room) {
  const g = room.game, s = g?.step, me = human(room);
  if (!room.practice || !g) return null;
  const owed = g.phase === 'result' && g.result.revenge && !g.result.revenge.target ? g.result.revenge.by : null;
  if (!me) {
    const hinted = room.bot?.key === keyOf(g) && room.bot.hint;
    if (g.phase === 'night' && s.type === 'ghosts') return s.actors.some(id => !s.picks[id]) ? 'arwah' : null;
    if (hinted) return null;
    if (g.phase === 'night' && s.type === 'pick' && !s.done) return 'tunjuk';
    if (g.phase === 'vote') return 'vote';
    return owed ? 'dendam' : null;
  }
  if (g.phase === 'night') {
    const mine = s.actors.includes(me);
    if (s.type === 'ghosts') return s.actors.some(id => id !== me && !s.picks[id]) ? 'arwah' : mine ? null : 'lanjut';
    if (!mine) return 'lanjut';
    return s.type === 'narrator' && !s.done ? 'pilihkan' : null;
  }
  return owed && owed !== me ? 'dendam' : null;
}
// Berapa milidetik lagi sampai bot bergerak. 0 berarti tidak ada yang ditunggu.
export const botsBusy = (room, now = Date.now()) => (duty(room) ? Math.max(1, (room.bot?.at ?? now) - now) : 0);

export function runBots(room, now = Date.now()) {
  const what = duty(room), g = room.game;
  if (!what) return false;
  if (room.bot?.key !== keyOf(g)) { room.bot = { key: keyOf(g), at: now + (what === 'lanjut' ? STEP : THINK), hint: null }; return true; }
  if (now < room.bot.at) return false;
  const s = g.step, choose = () => some(aim(g, s.actors[0], s.targets), s.count);
  room.bot.at = now + THINK;
  switch (what) {
    case 'arwah': s.actors.filter(id => id !== human(room) && !s.picks[id]).forEach(id => E.ghostPick(g, id, any(aim(g, id, s.targets)))); room.bot.at = now + STEP; break;
    case 'tunjuk': room.bot.hint = { ids: choose() }; break;
    case 'vote': room.bot.hint = { picks: botVotes(g) }; break;
    case 'pilihkan': E.pick(g, s.actors[0], choose()); break;
    case 'lanjut':
      if (['pick', 'narrator'].includes(s.type) && !s.done) E.pick(g, s.actors[0], choose());
      E.advance(g);
      break;
    case 'dendam': {
      const t = any(good(g, E.living(g)));
      if (human(room)) E.revenge(g, t); else room.bot.hint = { ids: [t] };
    }
  }
  if (room.bot.key !== keyOf(g)) runBots(room, now); // langsung mulai jeda untuk langkah berikutnya
  return true;
}
export const botHint = room => (room.practice && room.game && room.bot?.key === keyOf(room.game) ? room.bot.hint : null);
