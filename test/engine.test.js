import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../lib/engine.js';
import { ROLES, SETUPS, isEvil } from '../public/roles.js';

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
  else if (['pick', 'narrator'].includes(s.type) && !s.done) E.pick(g, s.actors[0], c[s.k] || s.targets.slice(0, s.count), rnd);
  E.advance(g);
}
function night(g, c, rnd) { E.startNight(g); for (let i = 0; g.phase === 'night'; i++) { assert(i < 30); play(g, c, rnd); } }
function nightTo(g, k, c, rnd) { E.startNight(g); for (let i = 0; g.step.k !== k; i++) { assert(i < 30); play(g, c, rnd); } }
const vote = (g, dead = null) => { E.openVote(g); E.execute(g, dead); };

test('setup cocok dengan jumlah pemain dan selalu punya 2 kedok', () => {
  const evil = { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 3, 12: 4, 13: 4, 14: 5, 15: 5, 16: 5, 17: 6, 18: 6, 19: 6, 20: 7 };
  for (const lv of ['rendah', 'menengah']) for (let n = 4; n <= 20; n++) {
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
  g = make('DPTCBLXMU'); night(g, { M: ['U'] }); vote(g, 'C'); assert.equal(g.result.executed, 'C');
  night(g, { arwah: { C: 'B' }, M: ['U'], P: ['D'], X: ['B'] }); assert.equal(g.announce.dead, 'B');
});

test('Musang menutupi Sang Kelam, Bayangan terbaca Sang Kelam', () => {
  let g = make('DPTCBLXMU'); nightTo(g, 'T'); E.pick(g, 'T', ['U', 'D']); assert.equal(g.step.answer, 'Satu kubu');
  g = make('DPTCBLXMU'); nightTo(g, 'D'); E.pick(g, 'D', ['X', 'U']); assert.equal(g.step.answer, 'Tidak ada Sang Kelam');
  g = make('DPTCJSXRY'); nightTo(g, 'D', { R: ['S'] }); E.pick(g, 'D', ['Y', 'C']); assert.equal(g.step.answer, 'Ada Sang Kelam');
});

test('Musang hanya menutupi Sang Kelam, bukan Bayangan Kelam', () => {
  const dukun = ids => { const g = make('DPTWWXUY'); nightTo(g, 'D'); E.pick(g, 'D', ids); return g.step.answer; };
  assert.equal(dukun(['U', 'Y']), 'Ada Sang Kelam');
  assert.equal(dukun(['X', 'U']), 'Tidak ada Sang Kelam');
  assert.equal(dukun(['X', 'Y']), 'Ada Sang Kelam');
  assert.equal(dukun(['U', 'W1']), 'Tidak ada Sang Kelam');
});

test('Penjaga Pintu yang dikutuk boleh menjaga orang yang sama dua malam kemudian', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'W1');
  night(g, { R: ['D'], P: ['D'], X: ['T'] }); assert.equal(g.lastGuard, 'D'); vote(g);
  night(g, { arwah: { W1: 'P', T: 'P' }, R: ['D'], X: ['S'] }); assert.equal(g.lastGuard, null); vote(g);
  nightTo(g, 'P', { R: ['D'] }); assert(g.step.targets.includes('D')); assert.equal(g.step.banned, null);
});

test('perintah dengan kunci bawaan JavaScript ditolak', () => {
  const g = make('DPTSWXR'); night(g); E.openVote(g);
  for (const bad of ['__proto__', 'constructor', 'toString', 5, null, undefined]) if (bad !== null) assert.throws(() => E.execute(g, bad));
  assert.throws(() => E.newGame([...'abcd'].map(id => ({ id, name: id })), 'toString'));
});

test('Lanjut yang datang dua kali tidak melompati langkah', () => {
  const g = make('DPTSWXR'); E.startNight(g);
  const at = g.stepNo; E.advance(g, at);
  assert.throws(() => E.advance(g, at), /sudah dilewati/);
  assert.equal(g.stepNo, at + 1);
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
  const g = make('DPTSWXR'); night(g); vote(g, 'S'); assert.equal(g.result.executed, 'S');
  night(g, { R: ['W1'], P: ['D'], X: ['W1'] }); assert.equal(g.announce.saksi, null);
});

test('kutukan arwah: Sang Kelam kebal, yang lain tetap dipanggil tanpa kekuatan', () => {
  const start = () => { const g = make('DPTSWXR'); night(g); vote(g, 'W1'); return g; };
  let g = start(); nightTo(g, 'X', { arwah: { W1: 'X' }, R: ['D'], P: ['D'] });
  assert.equal(g.cursed, 'X'); E.pick(g, 'X', ['T']); assert.equal(g.victim, 'T');
  g = start(); E.startNight(g); play(g, { arwah: { W1: 'R' } });
  assert.equal(g.step.k, 'R'); assert.equal(g.step.why, 'kutuk'); assert.throws(() => E.pick(g, 'R', ['D']));
  E.advance(g); assert.equal(g.step.k, 'P'); assert.equal(g.poisoned, null);
});

test('karakter yang mati atau baru jadi korban tetap dipanggil', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'P');
  const seen = []; E.startNight(g);
  while (g.phase === 'night') {
    seen.push(g.step.k + (g.step.why ? ':' + g.step.why : '') + (g.step.victim ? ':korban' : ''));
    if (g.step.k === 'D') { E.pick(g, 'D', ['X', 'T']); assert.equal(g.step.answer, 'Ada Sang Kelam', 'korban tetap mendapat jawaban yang benar'); }
    play(g, { R: ['W1'], X: ['D'] });
  }
  assert.deepEqual(seen, ['arwah', 'R', 'P:mati', 'X', 'D:korban']);
  assert.equal(g.announce.dead, 'D');
});

test('Kaum Gelap saling kenal, tetapi tidak tahu siapa Sang Kelam', () => {
  const g = make('DPTJCLKKXRFV'); E.startNight(g);
  assert.equal(g.step.k, 'gelap'); assert.deepEqual(g.step.actors.sort(), ['F', 'R', 'V', 'X']);
  for (const [id, lines] of Object.entries(g.step.lines)) {
    const text = lines.join(' ');
    assert(g.step.actors.filter(o => o !== id).every(o => text.includes(o)), 'semua teman disebut');
    if (id !== 'X') assert.equal(lines[1], 'Sang Kelam ada di antara kalian, tetapi kamu tidak tahu yang mana.');
    assert(!text.includes('Sang Kelam adalah'));
  }
});

test('Peracun: dari pemain mati, hanya korban malam lalu yang bisa dipilih', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'T');
  night(g, { R: ['W1'], P: ['D'], X: ['S'] }); assert.equal(g.announce.dead, 'S'); vote(g);
  nightTo(g, 'R');
  assert(g.step.targets.includes('S') && !g.step.targets.includes('T') && !g.step.targets.includes('R'));
  E.pick(g, 'R', ['S'], bad); E.advance(g);
  while (g.step.k !== 'S') play(g);
  E.pick(g, 'S', ['X', 'D']); assert.equal(g.saksiAnswer.yes, false, 'jawaban Saksi yang diracun terbalik');
});

test('kutukan arwah seri: tidak ada yang kena', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'W1'); night(g, { R: ['D'], X: ['T'] }); vote(g);
  E.startNight(g); assert.equal(g.step.k, 'arwah');
  E.ghostPick(g, 'W1', 'D'); E.ghostPick(g, 'T', 'P'); E.advance(g);
  assert.equal(g.cursed, null);
});

test('tombol terakhir malam dikenali', () => {
  const g = make('DPTSWXR'); E.startNight(g);
  const last = []; while (g.phase === 'night') { last.push(!E.hasNext(g)); play(g); }
  assert.deepEqual(last, [false, false, false, true]);
});

test('garis langkah narator: ke berapa dari berapa', () => {
  const g = make('DPTSWXR'); E.startNight(g);
  const seen = []; while (g.phase === 'night') { const p = E.progress(g); seen.push(`${p.at}/${p.of}`); play(g); }
  assert.deepEqual(seen, ['1/4', '2/4', '3/4', '4/4']);
  assert.equal(E.progress(g), null);
});

test('kubu yang mati dibuka, siang maupun malam', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'R');
  assert.deepEqual(g.result, { executed: 'R', team: 'gelap', revenge: null });
  night(g, { P: ['D'], X: ['W1'] }); assert.equal(g.announce.team, 'terang');
  vote(g); assert.equal(g.result.executed, null); assert.equal(g.result.team, null);
});

test('vote: hanya yang hidup bisa dipilih, dan hanya saat vote dibuka', () => {
  const g = make('DPTSWXR'); night(g); assert.throws(() => E.execute(g, 'D')); vote(g, 'W1');
  night(g, { P: ['D'], X: ['T'] }); E.openVote(g); assert.throws(() => E.execute(g, 'W1')); assert.throws(() => E.execute(g, undefined)); E.execute(g, 'S');
});

test('suara arwah hanya sekali, dan masih bisa dibatalkan sebelum vote ditutup', () => {
  const g = make('DPTCJSWXRU'); night(g); vote(g, 'W1');
  night(g, { R: ['T'], P: ['D'], X: ['S'] }); E.openVote(g);
  assert.deepEqual(g.vote.ghosts, ['S', 'W1']); assert.throws(() => E.spendGhostVote(g, 'D'));
  E.spendGhostVote(g, 'S'); E.spendGhostVote(g, 'S'); E.spendGhostVote(g, 'W1'); E.execute(g, null);
  assert.equal(g.p.W1.ghostVote, false); assert.equal(g.p.S.ghostVote, true);
  night(g, { R: ['T'], P: ['T'], X: ['T'], S: ['X', 'R'] }); E.openVote(g); assert.deepEqual(g.vote.ghosts, ['S']);
});

test('daftar karakter untuk pemain memuat kedok tanpa menandainya', () => {
  for (let i = 0; i < 50; i++) {
    const g = make('DPTSWXR'), r = E.roster(g);
    assert.equal(r.length, 9); assert(g.decoys.every(d => r.includes(d)));
    assert.deepEqual(r, [...r].sort((a, b) => Object.keys(ROLES).indexOf(a) - Object.keys(ROLES).indexOf(b)));
  }
});

test('Pendendam membawa 1 orang, kecuali sedang dikutuk', () => {
  let g = make('DPTSXV'); night(g); vote(g, 'V');
  assert.throws(() => E.startNight(g)); E.revenge(g, 'X'); assert.equal(g.winner, 'terang'); assert.equal(g.result.revenge.team, 'gelap');
  g = make('DPTCJSWXRV'); night(g); vote(g, 'W1'); night(g, { arwah: { W1: 'V' }, R: ['T'], P: ['D'], X: ['D'] }); vote(g, 'V');
  assert.equal(g.result.revenge, null);
});

test('syarat menang', () => {
  let g = make('DPTSXV'); night(g); vote(g, 'X'); assert.equal(g.winner, 'terang');
  g = make('DPCSX'); night(g, { X: ['C'], P: ['D'] }); vote(g, 'S'); assert.equal(g.winner, null);
  night(g, { P: ['X'], X: ['D'] }); assert.equal(g.winner, 'gelap'); // tinggal 2 pemain
});

test('4.000 game acak selalu selesai tanpa macet', () => {
  const any = a => a[Math.floor(Math.random() * a.length)], wins = { terang: 0, gelap: 0 };
  for (let i = 0; i < 4000; i++) {
    const n = 4 + i % 17, g = E.newGame(Array.from({ length: n }, (_, j) => ({ id: 'p' + j, name: 'N' + j })), i % 34 < 17 ? 'rendah' : 'menengah');
    for (let t = 0; !g.winner; t++) {
      assert(t < 500);
      if (g.phase === 'roles') E.startNight(g);
      else if (g.phase === 'night') {
        const s = g.step;
        if (s.type === 'ghosts') s.actors.forEach(a => E.ghostPick(g, a, any(s.targets)));
        else if (['pick', 'narrator'].includes(s.type)) E.pick(g, s.actors[0], [...s.targets].sort(() => Math.random() - 0.5).slice(0, s.count));
        E.advance(g);
      } else if (g.phase === 'day') E.openVote(g);
      else if (g.phase === 'vote') { g.vote.ghosts.forEach(x => Math.random() < 0.3 && E.spendGhostVote(g, x)); E.execute(g, Math.random() < 0.2 ? null : any(E.living(g))); }
      else if (g.result.revenge && !g.result.revenge.target) E.revenge(g, any(E.living(g)));
      else E.startNight(g);
    }
    wins[g.winner]++;
  }
  assert(wins.terang > 0 && wins.gelap > 0);
});
