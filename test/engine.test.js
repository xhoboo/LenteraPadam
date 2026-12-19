import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../lib/engine.js';
import { ROLES, POOLS, FAIR, TESTED_MAX, isEvil, deckError, gelapRange, randomSetup, terangChance, usualGelap } from '../public/roles.js';
import { TESTED } from '../public/tested.js';

// Id pemain sama dengan huruf karakternya: D, P, X. Karakter ganda: W1, W2, K1, K2.
// Malam Merah mengikuti ukuran seperti aturan lama, supaya tes skenario tetap sama.
function make(deck, red = [5, 8, 11, 13, 16, 19].includes(deck.length)) {
  const seen = {};
  const players = [...deck].map(r => {
    seen[r] = (seen[r] || 0) + 1;
    const id = 'WK'.includes(r) ? r + seen[r] : r;
    return { id, name: id };
  });
  return E.newGame(players, 'menengah', Math.random, deck, red);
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

const people = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'p' + i }));
const LEVELS = ['rendah', 'menengah'];

test('susunan acak: jumlah pas, Gelap dalam rentang, karakter dari levelnya, seimbang, 2 kedok', () => {
  for (const lv of LEVELS) for (let n = 4; n <= 20; n++) for (let i = 0; i < 40; i++) {
    const { deck, bloodMoon } = randomSetup(n, lv), p = terangChance(deck, bloodMoon);
    assert.equal(deckError(deck, n), '', deck);
    assert(gelapRange(n).includes([...deck].filter(isEvil).length), deck);
    assert([...deck].every(r => (POOLS[lv].terang + POOLS[lv].gelap).includes(r)), `${lv} ${deck}`);
    assert(p >= FAIR[0] && p <= FAIR[1], `${lv} ${n} ${deck} ${p}`);
    // Untuk 4 sampai 8 pemain, ini sudah dipastikan saat tested.js dibuat dari simulasi.
    if (bloodMoon && n > TESTED_MAX) assert(terangChance(deck, false) > FAIR[1], 'Malam Merah hanya kalau tanpanya Terang terlalu kuat');
    const g = E.newGame(people(n), lv), roles = g.ids.map(id => g.p[id].role);
    assert.equal(roles.length, n);
    assert.equal(g.decoys.length, 2);
    assert(g.decoys.every(r => POOLS[lv].terang.includes(r) && !'KW'.includes(r) && !roles.includes(r)), `${lv} ${g.decoys}`);
  }
});

test('kedok dan susunan berganti-ganti, termasuk di ukuran yang dulu kedoknya selalu sama', () => {
  for (const lv of LEVELS) for (const n of [8, 10, 13, 16, 20]) {
    const pairs = new Set(), decks = new Set();
    for (let i = 0; i < 150; i++) {
      const g = E.newGame(people(n), lv), deck = g.ids.map(id => g.p[id].role).sort().join('');
      pairs.add([...g.decoys].sort().join('')); decks.add(deck);
    }
    assert(pairs.size >= 4, `${lv} ${n}: kedok cuma ${[...pairs]}`);
    assert(decks.size >= 8, `${lv} ${n}: susunan cuma ${decks.size} macam`);
  }
  // Jumlah Gelap ikut berubah, setidaknya di sebagian besar ukuran. usualGelap memakai angka acak tetap, jadi tes ini tidak untung-untungan.
  for (const lv of LEVELS) {
    const varies = [];
    for (let n = 5; n <= 20; n++) {
      const k = usualGelap(n, lv);
      assert(k.every(x => gelapRange(n).includes(x)), `${lv} ${n}: ${k}`);
      if (k.length > 1) varies.push(n);
    }
    assert(varies.length >= 8, `${lv}: jumlah Gelap hanya berubah di ${varies}`);
  }
});

test('4 sampai 8 pemain: hanya susunan yang sudah diuji satu per satu', () => {
  const list = new Map(TESTED.split(' ').map(x => { const [, d, red, p] = /^([A-Z]+)(!?)(\d+)$/.exec(x); return [d, { red: red === '!', p: Number(p) }]; }));
  for (const [d, t] of list) {
    assert(d.length >= 4 && d.length <= TESTED_MAX && deckError(d, d.length) === '', d);
    assert(t.p >= 45 && t.p <= 55, d);
    assert.equal(terangChance(d, t.red), t.p / 100);
  }
  for (const lv of LEVELS) for (let n = 4; n <= TESTED_MAX; n++) for (let i = 0; i < 50; i++) {
    const { deck, bloodMoon } = randomSetup(n, lv), t = list.get(deck);
    assert(t, `${lv} ${n}: ${deck} belum diuji`);
    assert.equal(bloodMoon, t.red, deck);
  }
});

test('karakter level menengah tidak keluar di level rendah', () => {
  for (let i = 0; i < 300; i++) {
    const g = E.newGame(people(4 + i % 17), 'rendah');
    assert(!g.ids.some(id => 'SJRFYV'.includes(g.p[id].role)));
    assert(!g.decoys.some(r => 'SJ'.includes(r)));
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

test('karakter yang mati atau baru jadi korban tetap dipanggil, korban tanpa jawaban', () => {
  const g = make('DPTSWXR'); night(g); vote(g, 'P');
  const seen = []; E.startNight(g);
  while (g.phase === 'night') {
    seen.push(g.step.k + (g.step.why ? ':' + g.step.why : ''));
    if (g.step.k === 'D') { assert.equal(g.step.type, 'skip'); assert.throws(() => E.pick(g, 'D', ['X', 'T']), 'Dukun yang jadi korban tidak memilih'); }
    play(g, { R: ['W1'], X: ['D'] });
  }
  assert.deepEqual(seen, ['arwah', 'R', 'P:mati', 'X', 'D:korban']);
  assert.equal(g.announce.dead, 'D');
  // Malam Merah: Dukun bangun sesudah Sang Kelam sejak malam 1.
  const red = make('DPTWWXR', true); nightTo(red, 'D', { P: ['T'], X: ['D'] });
  assert.equal(red.step.why, 'korban');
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

test('Pemburu Jejak yang jadi korban malam ini tidak mendapat jawaban', () => {
  const g = make('DPJWWXR');
  night(g, { X: ['W1'] }); vote(g);
  nightTo(g, 'J', { X: ['J'] });
  assert.equal(g.step.type, 'skip'); assert.equal(g.step.why, 'korban');
  assert(!('answer' in g.step)); assert.throws(() => E.pick(g, 'J', ['X']));
  // Dikutuk sekaligus dibunuh: tetap diberi tahu sebagai korban.
  const h = make('DPJWWXR');
  night(h); vote(h, 'W1');
  E.startNight(h); E.ghostPick(h, 'W1', 'J'); E.advance(h);
  for (let i = 0; h.step.k !== 'J'; i++) { assert(i < 30); play(h, { X: ['J'] }); }
  assert.equal(h.step.why, 'korban');
  E.advance(h); assert.equal(h.phase, 'day'); assert.equal(h.announce.dead, 'J');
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
