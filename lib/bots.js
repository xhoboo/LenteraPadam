// Pemain bot untuk latihan narator. Tidak ada proses yang terus menyala: tiap kali HP narator bertanya,
// bot maju sedikit kalau jedanya sudah lewat, supaya terasa seperti menunggu orang sungguhan.
import { randomBytes } from 'node:crypto';
import * as E from './engine.js';
import { isEvil } from '../public/roles.js';

const NAMES = ['Bimo', 'Citra', 'Dodi', 'Eka', 'Fajar', 'Gita', 'Hana', 'Indra', 'Joko', 'Kirana', 'Lestari', 'Maya'];
const THINK = 1400, BEAT = 900;
const any = a => a[Math.floor(Math.random() * a.length)];
const some = (a, n) => [...a].sort(() => Math.random() - 0.5).slice(0, n);

export const botPlayers = n => NAMES.slice(0, n).map(name => ({ id: randomBytes(4).toString('hex'), name, token: randomBytes(18).toString('base64url') }));

// Siapa yang masih ditunggu narator.
function waiting(room) {
  const g = room.practice && room.game;
  if (!g) return [];
  const s = g.step;
  if (g.phase === 'roles') return g.ids.filter(id => !g.p[id].ready);
  if (g.phase === 'night' && s?.type === 'pick') return s.done ? [] : s.actors;
  if (g.phase === 'night' && s?.type === 'ghosts') return s.actors.filter(id => !s.picks[id]);
  // Arwah menyimpan suara terakhirnya sampai pemain hidup tinggal sedikit.
  if (g.phase === 'vote') return g.ids.filter(id => E.canVote(g, id) && !g.vote.picks[id] && (g.p[id].alive || E.living(g).length <= 5));
  if (g.phase === 'result' && g.result.revenge && !g.result.revenge.target) return [g.result.revenge.by];
  return [];
}
export const botsBusy = room => waiting(room).length > 0;

export function runBots(room, now = Date.now()) {
  const who = waiting(room), g = room.game;
  if (!who.length) return false;
  const evil = id => isEvil(g.p[id].role), good = ids => { const l = ids.filter(id => !evil(id)); return l.length ? l : ids; };
  const key = `${g.phase}/${g.night}/${g.step?.k ?? ''}`;
  if (room.bot?.key !== key) {
    const al = E.living(g);
    // Dua nama yang ramai dibicarakan hari itu, supaya suaranya tidak menyebar rata.
    room.bot = { key, at: now + THINK, a: any(al), b: any(good(al)) };
    return true;
  }
  if (now < room.bot.at) return false;
  room.bot.at = now + BEAT;

  if (g.phase === 'roles') some(who, 3).forEach(id => { g.p[id].ready = true; });
  else if (g.phase === 'night') {
    const s = g.step, aim = id => (evil(id) ? good(s.targets) : s.targets);
    if (s.type === 'pick') E.pick(g, who[0], some(aim(who[0]), s.count));
    else some(who, 2).forEach(id => E.ghostPick(g, id, any(aim(id))));
  } else if (g.phase === 'vote') {
    const al = E.living(g), { a, b } = room.bot;
    for (const id of some(who, 3)) {
      const r = Math.random();
      let t = evil(id) ? (r < 0.75 ? b : any(good(al))) : r < 0.55 ? a : r < 0.75 ? b : r < 0.9 ? any(al) : 'skip';
      if (t === id) t = any(al.filter(x => x !== id));
      E.castVote(g, id, t === 'skip' && !g.p[id].alive ? a : t);
    }
  } else E.revenge(g, who[0], any(good(E.living(g))));
  return true;
}
