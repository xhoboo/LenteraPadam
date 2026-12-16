import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../lib/engine.js';
import { SETUPS, isEvil } from '../public/roles.js';

// Id pemain sama dengan huruf karakternya: D, P, X. Karakter ganda: W1, W2, K1, K2.
function make(deck) {
  const seen = {};
  const players = [...deck].map(r => {
    seen[r] = (seen[r] || 0) + 1;
    const id = 'WK'.includes(r) ? r + seen[r] : r;
    return { id, name: id };
  });
  return E.newGame(players, 'menengah', Math.random, deck);
}
const good = () => 0.9, bad = () => 0.1; // hasil koin racun
function play(g, c = {}, rnd) {
  const s = g.step;
  if (s.type === 'ghosts') Object.entries(c.arwah || {}).forEach(([a, t]) => E.ghostPick(g, a, t));
  else if (s.type !== 'info' && !s.done) E.pick(g, s.actors[0], c[s.k] || s.targets.slice(0, s.count), rnd);
  E.advance(g);
}
function night(g, c, rnd) { E.startNight(g); for (let i = 0; g.phase === 'night'; i++) { assert(i < 30); play(g, c, rnd); } }
function nightTo(g, k, c, rnd) { E.startNight(g); for (let i = 0; g.step.k !== k; i++) { assert(i < 30); play(g, c, rnd); } }
function vote(g, picks = {}) { E.openVote(g); Object.entries(picks).forEach(([a, t]) => E.castVote(g, a, t)); E.closeVote(g); }
const allFor = (voters, t) => Object.fromEntries(voters.map(v => [v, t]));

test('setup cocok dengan jumlah pemain dan selalu punya 2 kedok', () => {
  const evil = { 5: 1, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 3, 12: 4 };
  for (const lv of ['rendah', 'menengah']) for (let n = 5; n <= 12; n++) {
    const s = SETUPS[lv][n];
    assert.equal(s.length, n);
    assert.equal([...s].filter(isEvil).length, evil[n]);
    const g = E.newGame([...s].map((_, i) => ({ id: 'p' + i, name: 'p' + i })), lv);
    assert.equal(g.decoys.length, 2);
    assert(g.decoys.every(r => !s.includes(r) && !isEvil(r)));
  }
});

test('malam pertama aman, kecuali Malam Merah', () => {
  let g = make('DPTSWXR'); night(g); assert.equal(g.announce.dead, null);
  g = make('DPCSX'); night(g, { P: ['D'], X: ['C'] }); assert.equal(g.announce.dead, 'C');
});

test('Penjaga Pintu menahan serangan, tidak boleh orang yang sama', () => {
  const g = make('DPTSWXR'); night(g); vote(g);
  night(g, { R: ['W1'], P: ['D'], X: ['D'] }); assert.equal(g.announce.dead, null); vote(g);
  nightTo(g, 'P', { R: ['W1'] }); assert(!g.step.targets.includes('D'));
});

test('racun: koin buruk menggagalkan penjaga dan membalik Dukun', () => {
  let g = make('DPTSWXR'); night(g); vote(g);
  night(g, { R: ['P'], P: ['D'], X: ['D'] }, bad); assert.equal(g.announce.dead, 'D');
  g = make('DPTSWXR'); nightTo(g, 'D', { R: ['D'] }, bad); E.pick(g, 'D', ['X', 'W1']); assert.equal(g.step.answer, 'Tidak ada Sang Kelam');
  g = make('DPTSWXR'); nightTo(g, 'D', { R: ['D'] }, good); E.pick(g, 'D', ['X', 'W1']); assert.equal(g.step.answer, 'Ada Sang Kelam');
});

test('Juru Telisik kebal racun', () => {
  const g = make('DPTSWXR'); nightTo(g, 'T', { R: ['T'] }, bad);
  E.pick(g, 'T', ['X', 'W1']); assert.equal(g.step.answer, 'Beda kubu');
});

test('Pandai Besi kebal, kecuali saat dikutuk', () => {
  let g = make('DPTCBLXMU'); night(g); vote(g); night(g, { P: ['D'], X: ['B'] }); assert.equal(g.announce.dead, null);
  g = make('DPTCBLXMU'); night(g, { M: ['U'] }); vote(g, allFor(['D', 'P', 'T', 'B', 'L'], 'C')); assert.equal(g.result.executed, 'C');
  night(g, { arwah: { C: 'B' }, M: ['U'], P: ['D'], X: ['B'] }); assert.equal(g.announce.dead, 'B');
});

test('Musang menutupi Sang Kelam, Bayangan terbaca Sang Kelam', () => {
  let g = make('DPTCBLXMU'); nightTo(g, 'T'); E.pick(g, 'T', ['U', 'D']); assert.equal(g.step.answer, 'Satu kubu');
  g = make('DPTCBLXMU'); nightTo(g, 'D'); E.pick(g, 'D', ['X', 'U']); assert.equal(g.step.answer, 'Tidak ada Sang Kelam');
  g = make('DPTCJSXRY'); nightTo(g, 'D', { R: ['S'] }); E.pick(g, 'D', ['Y', 'C']); assert.equal(g.step.answer, 'Ada Sang Kelam');
});

test('Kawan Lama hanya bisa diberi teman Terang', () => {
  const g = make('DPTCBLXMU'); nightTo(g, 'C');
  assert(g.step.targets.every(id => !isEvil(g.p[id].role)));
  assert.throws(() => E.pick(g, 'C', ['U']));
});

test('Saksi bangun semalam setelah mati dan bisa diracuni', () => {
  const start = () => { const g = make('DPTSWXR'); night(g); vote(g); night(g, { R: ['W1'], P: ['D'], X: ['S'] }); assert.equal(g.announce.dead, 'S'); vote(g); return g; };
  let g = start(); night(g, { R: ['W1'], P: ['T'], X: ['W1'], S: ['X', 'R'] }, good);
  assert.deepEqual(g.announce.saksi, { ids: ['X', 'R'], yes: true });
  g = start(); night(g, { R: ['S'], P: ['T'], X: ['W1'], S: ['X', 'R'] }, bad);
  assert.equal(g.announce.saksi.yes, false);
});

test('Saksi yang dieksekusi tidak punya kekuatan', () => {
  const g = make('DPTSWXR'); night(g); vote(g, allFor(['D', 'P', 'T', 'W1'], 'S')); assert.equal(g.result.executed, 'S');
  night(g, { R: ['W1'], P: ['D'], X: ['W1'] }); assert.equal(g.announce.saksi, null);
});

test('kutukan arwah: Sang Kelam kebal, yang lain dilewati', () => {
  const start = () => { const g = make('DPTSWXR'); night(g); vote(g, allFor(['D', 'P', 'T', 'S'], 'W1')); return g; };
  let g = start(); nightTo(g, 'X', { arwah: { W1: 'X' }, R: ['D'], P: ['D'] });
  assert.equal(g.cursed, 'X'); E.pick(g, 'X', ['T']); assert.equal(g.victim, 'T');
  g = start(); E.startNight(g); play(g, { arwah: { W1: 'R' } }); assert.equal(g.step.k, 'P');
});

test('korban malam itu tidak bangun lagi', () => {
  const g = make('DPTSWXR'); night(g); vote(g);
  nightTo(g, 'X', { R: ['W1'], P: ['T'] }); E.pick(g, 'X', ['D']); E.advance(g);
  assert.equal(g.phase, 'day'); assert.equal(g.p.D.alive, false);
});

test('vote: seri, dan suara fitnah ikut dihitung', () => {
  const g = make('DPTJCKKWXRF'); night(g, { F: ['D'] }); vote(g, { ...allFor(['P', 'T', 'J', 'C', 'K1'], 'D'), ...allFor(['D', 'K2', 'W1', 'X', 'R', 'F'], 'P') });
  if (g.p.P.alive && g.p.D.alive) { assert.equal(g.result.totals.D, 6); assert.equal(g.result.reason, 'seri'); }
});

test('Lurah dihitung 2, yang dibungkam tidak bisa vote, yang diam dianggap Lewati', () => {
  const g = make('DPTCBLXMU'); night(g, { M: ['D'] });
  E.openVote(g); assert.throws(() => E.castVote(g, 'D', 'X'));
  E.castVote(g, 'L', 'X'); E.closeVote(g);
  assert.equal(g.result.totals.X, 2); assert.equal(g.result.skip, 7); assert.equal(g.result.executed, null);
});

test('suara arwah hanya sekali', () => {
  const g = make('DPTCJSWXRU'); night(g); vote(g, allFor(['D', 'P', 'T', 'C', 'J', 'S'], 'W1'));
  night(g, { R: ['T'], P: ['D'], X: ['D'] }); E.openVote(g);
  assert.throws(() => E.castVote(g, 'W1', 'skip'));
  E.castVote(g, 'W1', 'R'); E.closeVote(g); assert.equal(g.p.W1.ghostVote, false);
  night(g, { R: ['T'], P: ['T'], X: ['T'] }); E.openVote(g); assert.throws(() => E.castVote(g, 'W1', 'R'));
});

test('Pendendam membawa Sang Kelam berarti Terang menang', () => {
  const g = make('DPTSXV'); night(g); vote(g, allFor(['D', 'P', 'T', 'S'], 'V'));
  assert.throws(() => E.startNight(g)); E.revenge(g, 'V', 'X'); assert.equal(g.winner, 'terang');
});

test('syarat menang', () => {
  let g = make('DPTSXV'); night(g); vote(g, allFor(['D', 'P', 'T', 'S'], 'X')); assert.equal(g.winner, 'terang');
  g = make('DPCSX'); night(g, { X: ['C'], P: ['D'] }); vote(g, allFor(['D', 'P', 'X'], 'S')); assert.equal(g.winner, null);
  night(g, { P: ['X'], X: ['D'] }); assert.equal(g.winner, 'gelap'); // tinggal 2 pemain
});

test('4.000 game acak selalu selesai tanpa macet', () => {
  const any = a => a[Math.floor(Math.random() * a.length)], wins = { terang: 0, gelap: 0 };
  for (let i = 0; i < 4000; i++) {
    const n = 5 + i % 8, g = E.newGame(Array.from({ length: n }, (_, j) => ({ id: 'p' + j, name: 'N' + j })), i % 16 < 8 ? 'rendah' : 'menengah');
    for (let t = 0; !g.winner; t++) {
      assert(t < 500);
      if (g.phase === 'roles') E.startNight(g);
      else if (g.phase === 'night') {
        const s = g.step;
        if (s.type === 'ghosts') s.actors.forEach(a => E.ghostPick(g, a, any(s.targets)));
        else if (s.type !== 'info') E.pick(g, s.actors[0], [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count));
        E.advance(g);
      } else if (g.phase === 'day') E.openVote(g);
      else if (g.phase === 'vote') { g.ids.filter(x => E.canVote(g, x)).forEach(x => E.castVote(g, x, any(E.living(g)))); E.closeVote(g); }
      else if (g.result.revenge && !g.result.revenge.target) E.revenge(g, g.result.revenge.by, any(E.living(g)));
      else E.startNight(g);
    }
    wins[g.winner]++;
  }
  assert(wins.terang > 0 && wins.gelap > 0);
});
