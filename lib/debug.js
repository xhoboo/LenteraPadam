// Halaman /debug: semua layar narator dan pemain, dalam semua keadaan yang bisa terjadi.
// Layarnya dibuat dengan memainkan beberapa cerita memakai mesin game yang asli, jadi isinya sama dengan game sungguhan.
import * as E from './engine.js';
import { createRoom, joinRoom, act, viewFor } from './rooms.js';
import { ROLES, countRoles } from '../public/roles.js';

// Susunan tetap untuk galeri, supaya layarnya selalu sama. Game sungguhan memakai susunan acak.
const DECK = { r4: 'DPWX', r8: 'DPTCWWXU', m8: 'DPTJSWXR', m20: 'DPTJCLKKWWWWWXRFVMYU' };

const NAMES = ['Ayu', 'Bimo', 'Citra', 'Dodi', 'Eka', 'Fajar', 'Gita', 'Hana', 'Indra', 'Joko', 'Kirana', 'Lestari', 'Maya', 'Nanda', 'Oki', 'Putri', 'Rudi', 'Sari', 'Tono', 'Umi'];
const id = name => 'p' + NAMES.indexOf(name);
const ids = names => names.map(id);
const fork = x => JSON.parse(JSON.stringify(x));
const HOST = { host: true };

function makeRoom(n, o = {}) {
  const room = createRoom();
  room.code = 'QHRX';
  NAMES.slice(0, n).forEach(name => joinRoom(room, name));
  room.players.forEach((p, i) => { p.id = 'p' + i; p.ready = i < (o.ready ?? n); });
  if (o.level) room.level = o.level;
  return room;
}
// Karakter dibagikan berurutan sesuai nama: huruf pertama untuk Ayu, kedua untuk Bimo, dan seterusnya.
function startGame(room, deck, bloodMoon = false) {
  let i = 0;
  const rnd = () => [0.3, 0.7, 0.1, 0.9][i++ % 4];
  room.game = E.newGame(room.players, room.level, rnd, [...deck], bloodMoon);
  return room.game;
}
// Mengerjakan langkah yang sedang aktif. choose: nama yang ditunjuk per karakter. racun < 0.5 berarti racunnya aktif.
function doStep(g, choose = {}) {
  const s = g.step;
  if (s.type === 'ghosts') Object.entries(choose.arwah || {}).forEach(([a, t]) => E.ghostPick(g, id(a), id(t)));
  else if (['pick', 'narrator'].includes(s.type) && !s.done) {
    const want = choose[s.k] ? ids(choose[s.k]) : s.targets.slice(0, s.count);
    E.pick(g, s.actors[0], want, () => choose.racun ?? 0.9);
  }
}
// Maju sampai giliran karakter k (belum dikerjakan).
function to(g, k, choose) {
  while (g.step?.k !== k) {
    if (g.phase !== 'night') throw new Error(`Langkah ${k} tidak ditemukan.`);
    doStep(g, choose); E.advance(g);
  }
}
function finishNight(g, choose) { while (g.phase === 'night') { doStep(g, choose); E.advance(g); } }
const pick = (g, names, racun = 0.9) => E.pick(g, g.step.actors[0], ids(names), () => racun);

export function debugScreens() {
  const groups = [], screens = [];
  let cur = '';
  const count = {};
  const section = (code, title, note = '') => { cur = code; groups.push({ code, title, note }); };
  const at = code => { cur = code; }; // menambah layar ke kelompok yang sudah ada
  // who: 'host', nama pemain, atau { pending: nama }. o.ui: keadaan tampilan (sel memakai nama). o.offline: nama yang terputus.
  const snap = (label, room, who, o = {}) => {
    const w = who === 'host' ? HOST : who?.pending ? { pending: id(who.pending) } : who ? { id: id(who) } : null;
    const off = ids(o.offline || []);
    const view = room && w ? fork(viewFor(room, w, pid => !off.includes(pid))) : null;
    const ui = { ...o.ui };
    if (ui.sel) ui.sel = ids(ui.sel);
    if (ui.who) ui.who = id(ui.who);
    count[cur] = (count[cur] || 0) + 1;
    screens.push({ id: `${cur}-${count[cur]}`, group: cur, role: o.role || (who === 'host' ? 'narator' : 'pemain'), n: o.n ?? room?.players.length ?? 0, label, view, ui, online: o.online ?? true, home: !!o.home });
  };
  const role = (room, name) => ROLES[room.game.p[id(name)].role].name;

  // ---------- Halaman awal dan ruang tunggu ----------
  section('A', 'Halaman awal dan ruang tunggu');
  snap('Halaman awal', null, null, { home: true, role: 'semua' });
  snap('Halaman awal, dibuka dari tautan ruang (kode sudah terisi)', null, null, { home: true, role: 'semua', ui: { code: 'QHRX' } });
  snap('Sedang Menyalakan Lentera: memuat ruang, sebelum jawaban server datang', null, null, { role: 'semua' });
  snap('Ruang tunggu, belum ada pemain, pengaturan belum diterapkan', makeRoom(0), 'host');
  snap('Ruang tunggu, 3 pemain, 1 belum siap, Citra terputus', makeRoom(3, { ready: 2 }), 'host', { offline: ['Citra'] });
  const lobby5 = makeRoom(5);
  act(lobby5, HOST, { type: 'apply' });
  snap('Ruang tunggu penuh, semua siap, level rendah sudah diterapkan (5 pemain)', lobby5, 'host');
  snap('Ruang tunggu, Bimo diklik untuk dikeluarkan', lobby5, 'host', { ui: { sel: ['Bimo'] } });
  const lobby12 = makeRoom(12, { ready: 9 });
  act(lobby12, HOST, { type: 'apply' }); act(lobby12, HOST, { type: 'level', level: 'menengah' });
  snap('Ruang tunggu 12 pemain, 3 belum siap, level diganti ke menengah sesudah diterapkan (Bagikan dikunci)', lobby12, 'host');
  const custom = makeRoom(6, { ready: 4 });
  act(custom, HOST, { type: 'custom', size: 8, deck: DECK.m8, bloodMoon: true, decoys: ['C', 'L'] });
  act(custom, HOST, { type: 'apply' });
  snap('Ruang tunggu, susunan atur sendiri untuk 8 pemain dengan kedok, sudah diterapkan, baru 6 masuk', custom, 'host');
  const lobbyP = makeRoom(5, { ready: 2 });
  snap('Pemain di ruang tunggu, belum menekan Siap, narator belum menerapkan pengaturan', lobbyP, 'Citra');
  snap('Pemain di ruang tunggu, sudah Siap', lobbyP, 'Ayu');
  snap('Pemain di ruang atur sendiri: susunan dan kedok yang diterapkan (6 dari 8 pemain)', custom, 'Bimo');
  snap('Pemain di ruang tunggu, level menengah sudah diterapkan', (() => { const r = makeRoom(5, { ready: 3 }); act(r, HOST, { type: 'level', level: 'menengah' }); act(r, HOST, { type: 'apply' }); return r; })(), 'Dodi');
  snap('Karakter Singkat (popup dari halaman awal)', null, null, { home: true, role: 'semua', ui: { sheet: 'brief' } });

  // ---------- Cerita 1: 12 pemain, level menengah ----------
  // Ayu Dukun, Bimo Penjaga Pintu, Citra Juru Telisik, Dodi Pemburu Jejak, Eka Kawan Lama, Fajar Lurah,
  // Gita dan Hana Si Kembar, Indra Sang Gelap, Joko Peracun, Kirana Pemfitnah, Lestari Pendendam.
  const r1 = makeRoom(12, { level: 'menengah' }), g1 = startGame(r1, 'DPTJCLKKXRFV');
  // Cerita 2: 12 pemain dengan karakter sisanya. Ayu Saksi, Bimo Pandai Besi, Citra Dukun, Dodi Warga, Eka Pembungkam,
  // Fajar Sang Gelap, Gita Bayangan Gelap, Hana Musang, Indra Antek, Joko Penjaga Pintu, Kirana Warga, Lestari Juru Telisik.
  const r2 = makeRoom(12, { level: 'menengah' }), g2 = startGame(r2, 'SBDWMXYUAPWT');
  // Cerita 3: 5 pemain, Malam Darah. Ayu Dukun, Bimo Penjaga Pintu, Citra Kawan Lama, Dodi Warga, Eka Sang Gelap.
  const r3 = makeRoom(5), g3 = startGame(r3, 'DPCWX', true);

  section('P', 'Persiapan: karakter dibagikan', 'Layar pemain di sini juga yang muncul saat narator menekan "Tampilkan di HP".');
  snap('Narator, karakter sudah dibagikan (Malam Darah)', r3, 'host');
  snap('Narator, karakter sudah dibagikan', r1, 'host');
  const shown = new Set();
  for (const room of [r1, r2]) for (const name of NAMES.slice(0, room.players.length)) {
    const r = room.game.p[id(name)].role;
    if (shown.has(r)) continue;
    shown.add(r);
    snap(`Pemain: ${ROLES[r].name}${r === 'X' ? ' (dengan kedok)' : ''}`, room, name);
  }

  // ---------- Malam 1 ----------
  section('M', 'Malam 1', 'Urutan mengikuti langkah narator. Layar pemain yang tidak dibangunkan selalu "Tidurlah".');
  E.startNight(g3);
  snap('Narator, Kaum Gelap hanya 1 orang', r3, 'host');
  snap('Pemain: Sang Gelap sendirian di Kubu Gelap', r3, 'Eka');
  to(g3, 'C');
  snap('Narator, Kawan Lama: narator yang memilih', r3, 'host');
  pick(g3, ['Ayu']);
  to(g3, 'P');
  snap('Narator, Penjaga Pintu di Malam Darah', r3, 'host');
  pick(g3, ['Ayu']); E.advance(g3);
  snap('Narator, Sang Gelap di Malam Darah, belum menunjuk', r3, 'host');
  pick(g3, ['Dodi']);
  snap('Narator, Sang Gelap sudah membunuh', r3, 'host');
  to(g3, 'D');
  pick(g3, ['Eka', 'Bimo']);
  snap('Narator, langkah terakhir malam (tombol Mulai sesi siang)', r3, 'host');
  snap('Pemain: Dukun mendapat jawaban', r3, 'Ayu');

  E.startNight(g1);
  snap('Narator, Kaum Gelap (nama dan karakter)', r1, 'host');
  snap('Pemain: Sang Gelap di Kaum Gelap', r1, 'Indra');
  snap('Pemain: Gelap lain di Kaum Gelap', r1, 'Joko');
  snap('Pemain yang tidak dibangunkan', r1, 'Ayu');
  E.advance(g1);
  snap('Narator, Si Kembar', r1, 'host');
  snap('Pemain: Si Kembar', r1, 'Gita');
  E.advance(g1);
  snap('Narator, Peracun belum menunjuk', r1, 'host');
  snap('Narator, Peracun: 1 nama sudah diklik', r1, 'host', { ui: { sel: ['Ayu'] } });
  snap('Pemain: Peracun dibangunkan', r1, 'Joko');
  for (const [target, racun, label] of [['Citra', 0.1, 'korbannya kebal'], ['Ayu', 0.9, 'racunnya gagal']]) {
    const alt = fork(r1); pick(alt.game, [target], racun);
    snap(`Narator, Peracun selesai: ${label}`, alt, 'host');
    if (target === 'Citra') { to(alt.game, 'T', { F: ['Fajar'] }); snap('Narator, Juru Telisik diracun, tetapi kebal', alt, 'host'); }
  }
  pick(g1, ['Ayu'], 0.1);
  snap('Narator, Peracun selesai: racunnya aktif', r1, 'host');
  snap('Pemain: Peracun sesudah menunjuk', r1, 'Joko');
  E.advance(g1);
  snap('Pemain: Pemfitnah dibangunkan', r1, 'Kirana');
  pick(g1, ['Fajar']); E.advance(g1);
  snap('Narator, Juru Telisik: 1 dari 2 nama diklik', r1, 'host', { ui: { sel: ['Ayu'] } });
  snap('Pemain: Juru Telisik dibangunkan (tunjuk 2)', r1, 'Citra');
  pick(g1, ['Indra', 'Joko']);
  snap('Narator, Juru Telisik selesai', r1, 'host');
  snap('Pemain: Juru Telisik mendapat jawaban', r1, 'Citra');
  E.advance(g1);
  snap('Narator, Kawan Lama: narator memilih, Kubu Gelap tidak bisa dipilih', r1, 'host');
  snap('Pemain: Kawan Lama menunggu narator', r1, 'Eka');
  pick(g1, ['Bimo']);
  snap('Narator, Kawan Lama selesai', r1, 'host');
  snap('Pemain: Kawan Lama mendapat jawaban', r1, 'Eka');
  E.advance(g1);
  snap('Narator, Dukun diracun (racun aktif), belum menunjuk', r1, 'host');
  snap('Pemain: Dukun dibangunkan', r1, 'Ayu');
  pick(g1, ['Indra', 'Bimo']);
  snap('Narator, Dukun selesai, jawabannya terbalik karena racun', r1, 'host');
  snap('Pemain: Dukun mendapat jawaban (terbalik, dia tidak tahu)', r1, 'Ayu');

  E.startNight(g2);
  to(g2, 'M');
  snap('Narator, Pembungkam', r2, 'host');
  pick(g2, ['Dodi']);
  to(g2, 'T');
  pick(g2, ['Hana', 'Fajar']);
  snap('Narator, Juru Telisik memilih Musang dan Sang Gelap', r2, 'host');
  to(g2, 'D');
  { const alt = fork(r2); pick(alt.game, ['Gita', 'Bimo']); snap('Narator, Dukun memilih Bayangan Gelap', alt, 'host'); }
  pick(g2, ['Fajar', 'Hana']);
  snap('Narator, Dukun memilih Sang Gelap bersama Musang', r2, 'host');
  finishNight(g2);

  // ---------- Siang ----------
  section('S', 'Siang');
  E.advance(g3);
  snap('Narator, ada yang mati', r3, 'host');
  snap('Pemain, ada yang mati', r3, 'Ayu');
  finishNight(g1);
  snap('Narator, tidak ada yang mati', r1, 'host');
  snap('Pemain, tidak ada yang mati', r1, 'Bimo');
  snap('Narator, ada yang dibungkam', r2, 'host');
  snap('Pemain, ada yang dibungkam', r2, 'Kirana');

  // ---------- Vote ----------
  section('V', 'Vote');
  E.openVote(g3);
  snap('Narator, vote', r3, 'host');
  snap('Narator, vote: 1 nama diklik', r3, 'host', { ui: { sel: ['Citra'] } });
  snap('Pemain, vote', r3, 'Ayu');
  E.openVote(g1);
  snap('Narator, vote dengan catatan Lurah dan fitnah', r1, 'host');
  snap('Narator, vote: 1 nama diklik', r1, 'host', { ui: { sel: ['Lestari'] } });
  E.openVote(g2);
  snap('Narator, vote: yang dibungkam tidak boleh vote', r2, 'host');

  // ---------- Hasil vote ----------
  section('H', 'Hasil vote');
  const terangWin = fork(r3);
  E.execute(terangWin.game, id('Eka'));
  E.execute(g3, id('Citra'));
  snap('Narator, yang mati Kubu Terang', r3, 'host');
  snap('Pemain, yang mati Kubu Terang', r3, 'Ayu');
  { const alt = fork(r1); E.execute(alt.game, null); snap('Narator, tidak ada yang mati', alt, 'host'); snap('Pemain, tidak ada yang mati', alt, 'Bimo'); }
  { const alt = fork(r1); E.execute(alt.game, id('Kirana')); snap('Narator, yang mati Kubu Gelap', alt, 'host'); }
  E.execute(g1, id('Lestari'));
  snap('Narator, Pendendam mati, belum memilih', r1, 'host');
  snap('Narator, Pendendam: 1 nama diklik', r1, 'host', { ui: { sel: ['Eka'] } });
  snap('Pemain, menunggu pilihan Pendendam', r1, 'Bimo');
  E.revenge(g1, id('Eka'));
  snap('Narator, Pendendam membawa 1 orang', r1, 'host');
  snap('Pemain, Pendendam membawa 1 orang', r1, 'Bimo');
  E.execute(g2, null);

  // ---------- Malam 2 dan seterusnya ----------
  section('N', 'Malam 2 dan seterusnya');
  E.startNight(g1);
  snap('Narator, arwah belum memilih', r1, 'host');
  snap('Pemain: arwah memilih kutukan', r1, 'Lestari');
  E.ghostPick(g1, id('Lestari'), id('Dodi'));
  snap('Narator, arwah: hasil sementara', r1, 'host');
  snap('Pemain: arwah sudah memilih', r1, 'Lestari');
  { const alt = fork(r1); E.ghostPick(alt.game, id('Eka'), id('Ayu')); snap('Narator, arwah seri: tidak ada yang dikutuk', alt, 'host'); }
  {
    const alt = fork(r1), ga = alt.game;
    E.ghostPick(ga, id('Lestari'), id('Indra')); E.ghostPick(ga, id('Eka'), id('Indra'));
    snap('Narator, arwah mengutuk Sang Gelap (kebal)', alt, 'host');
    to(ga, 'X', { R: ['Fajar'], F: ['Citra'], P: ['Fajar'] });
    snap('Narator, Sang Gelap dikutuk, tetapi kebal', alt, 'host');
    snap('Pemain: Sang Gelap dikutuk, tetapi kebal', alt, 'Indra');
  }
  E.ghostPick(g1, id('Eka'), id('Dodi'));
  snap('Narator, arwah: Dodi dikutuk', r1, 'host');
  E.advance(g1);
  snap('Narator, Peracun (ada catatan siapa yang dikutuk)', r1, 'host');
  { const alt = fork(r1); pick(alt.game, ['Bimo'], 0.1); to(alt.game, 'P', { F: ['Citra'] }); snap('Narator, Penjaga Pintu diracun, racun aktif', alt, 'host'); }
  pick(g1, ['Bimo'], 0.9);
  to(g1, 'P', { F: ['Citra'] });
  snap('Narator, Penjaga Pintu diracun, racun gagal', r1, 'host');
  snap('Pemain: Penjaga Pintu dibangunkan', r1, 'Bimo');
  pick(g1, ['Fajar']); E.advance(g1);
  snap('Narator, Sang Gelap belum menunjuk', r1, 'host');
  snap('Pemain: Sang Gelap dibangunkan', r1, 'Indra');
  { const alt = fork(r1); pick(alt.game, ['Fajar']); snap('Narator, Sang Gelap gagal: rumahnya dijaga', alt, 'host'); }
  { const alt = fork(r2); E.startNight(alt.game); to(alt.game, 'X', { M: ['Kirana'], P: ['Citra'] }); pick(alt.game, ['Bimo']); snap('Narator, Sang Gelap gagal: dia Pandai Besi', alt, 'host'); }
  pick(g1, ['Ayu']);
  snap('Narator, Sang Gelap membunuh', r1, 'host');
  E.advance(g1);
  snap('Narator, Dukun adalah korban malam ini: beri isyarat bahwa dia mati', r1, 'host');
  snap('Pemain: Dukun korban malam ini, diminta melihat narator', r1, 'Ayu');
  snap('Narator, catatan: Dukun korban malam ini', r1, 'host', { ui: { sheet: 'log' } });
  E.advance(g1);
  snap('Narator, Pemburu Jejak dikutuk arwah', r1, 'host');
  snap('Pemain: dikutuk arwah', r1, 'Dodi');
  g1.show = { id: id('Gita'), until: Date.now() + 15000 };
  snap('Pemain: karakternya ditampilkan narator di tengah malam', r1, 'Gita');
  g1.show = null;
  // Malam 3 cerita 1, sesudah Kirana (Pemfitnah) mati karena vote.
  const night2 = fork(r1), nightJ = fork(r1);
  E.advance(g1); E.openVote(g1); E.execute(g1, id('Kirana'));
  E.startNight(g1);
  ['Lestari', 'Eka', 'Ayu', 'Kirana'].forEach(a => E.ghostPick(g1, id(a), id('Citra')));
  snap('Narator, semua arwah sudah memilih (4 arwah)', r1, 'host');
  E.advance(g1);
  snap('Narator, Peracun: korban semalam ikut di daftar', r1, 'host');
  const poisonJ = fork(r1); // Pemburu Jejak diracun. Layarnya ditaruh paling akhir supaya kode layar lain tidak bergeser.
  pick(g1, ['Fajar']); E.advance(g1);
  snap('Narator, karakter sudah mati tetap dipanggil', r1, 'host');
  snap('Pemain: arwah yang karakternya dipanggil', r1, 'Kirana');
  E.advance(g1);
  snap('Narator, Penjaga Pintu: ada yang dijaga malam lalu dan yang sudah mati', r1, 'host');
  snap('Pemain: Penjaga Pintu tidak boleh menjaga orang yang sama', r1, 'Bimo');
  pick(g1, ['Gita']); E.advance(g1);
  const jAlive = fork(r1); // Sang Gelap belum memilih
  pick(g1, ['Dodi']); E.advance(g1);
  E.advance(g1); // Dukun sudah mati
  snap('Narator, Pemburu Jejak adalah korban malam ini: beri isyarat bahwa dia mati', r1, 'host');
  const jVictim = fork(r1);
  pick(jAlive.game, ['Hana']); E.advance(jAlive.game); E.advance(jAlive.game);
  const jBefore = fork(jAlive); // Pemburu Jejak belum menunjuk
  pick(jAlive.game, ['Indra']);
  snap('Narator, Pemburu Jejak selesai', jAlive, 'host');
  snap('Pemain: Pemburu Jejak sesudah menunjuk, jawabannya dari narator', jAlive, 'Dodi');
  // Saksi di cerita 2: mati malam 2, bangun malam 3.
  E.startNight(g2); finishNight(g2, { M: ['Kirana'], P: ['Citra'], X: ['Ayu'] });
  E.openVote(g2); E.execute(g2, null);
  E.startNight(g2); to(g2, 'S', { M: ['Dodi'], P: ['Bimo'], X: ['Lestari'] });
  snap('Narator, Saksi bangun semalam setelah mati', r2, 'host');
  snap('Pemain: Saksi dibangunkan', r2, 'Ayu');
  pick(g2, ['Fajar', 'Joko']);
  snap('Pemain: Saksi sesudah menunjuk', r2, 'Ayu');
  // Malam 2 cerita 3: 5 pemain.
  E.startNight(g3);
  snap('Narator, arwah (5 pemain)', r3, 'host');
  snap('Pemain: arwah memilih kutukan (5 pemain)', r3, 'Dodi');
  E.ghostPick(g3, id('Dodi'), id('Bimo')); E.ghostPick(g3, id('Citra'), id('Bimo'));
  E.advance(g3);
  snap('Narator, Penjaga Pintu dikutuk arwah', r3, 'host');
  E.advance(g3);
  snap('Narator, Sang Gelap (5 pemain)', r3, 'host');
  pick(g3, ['Ayu']); E.advance(g3);
  snap('Narator, Dukun korban malam ini (5 pemain)', r3, 'host');

  // ---------- Siang lanjutan ----------
  section('T', 'Siang lanjutan');
  finishNight(g2, { D: ['Bimo', 'Dodi'] });
  snap('Narator, pesan terakhir Saksi', r2, 'host');
  snap('Pemain, pesan terakhir Saksi', r2, 'Kirana');
  E.advance(night2.game);
  snap('Narator, Kubu Terang mati malam ini', night2, 'host');
  snap('Pemain, Kubu Terang mati malam ini', night2, 'Fajar');
  E.openVote(night2.game);
  snap('Narator, vote dengan suara terakhir arwah', night2, 'host');
  E.spendGhostVote(night2.game, id('Lestari'));
  snap('Narator, vote: 1 arwah memakai suaranya', night2, 'host');

  // ---------- Selesai ----------
  section('E', 'Selesai');
  finishNight(g3, { D: ['Bimo', 'Eka'] });
  snap('Narator, Gelap menang (sisa 2 pemain)', r3, 'host');
  snap('Pemain, Gelap menang', r3, 'Bimo');
  snap('Narator, Terang menang', terangWin, 'host');
  snap('Pemain, Terang menang', terangWin, 'Ayu');
  { const alt = fork(night2); E.execute(alt.game, id('Indra')); snap('Narator, Terang menang (12 pemain)', alt, 'host'); }

  // ---------- Lembar narator ----------
  section('L', 'Lembar dari bawah');
  snap('Narator, daftar pemain dengan tanda keadaan', night2, 'host', { ui: { sheet: 'people' } });
  snap('Narator, daftar pemain: nama diklik', night2, 'host', { ui: { sheet: 'people', who: 'Gita' } });
  snap('Narator, daftar pemain: akhiri game?', night2, 'host', { ui: { sheet: 'people', sure: true } });
  snap('Narator, catatan', night2, 'host', { ui: { sheet: 'log' } });
  snap('Narator, semua karakter', night2, 'host', { ui: { sheet: 'roles' } });
  snap('Narator, tutup ruang?', lobby5, 'host', { ui: { sheet: 'exit' } });
  const draft = (size, deck, blood, decoys = []) => ({ sheet: 'setup', draft: { size, c: countRoles(deck), blood, decoys } });
  snap('Narator, atur sendiri: contoh level rendah, 1 kedok dipilih', lobby5, 'host', { ui: draft(8, DECK.r8, true, ['L']) });
  snap('Narator, atur sendiri: susunan belum lengkap', lobby5, 'host', { ui: draft(8, 'XD', false) });
  snap('Narator, atur sendiri: ada peringatan', lobby5, 'host', { ui: draft(6, 'XRWWWW', false) });

  // ---------- Sambungan ----------
  section('K', 'Sambungan dan masuk kembali');
  snap('Narator, sedang menyambung ulang', nightJ, 'host', { online: false });
  snap('Pemain, sedang menyambung ulang', nightJ, 'Bimo', { online: false });
  snap('Pemain, sedang menyambung ulang saat dibangunkan', nightJ, 'Dodi', { online: false });
  const back = fork(night2);
  back.claims.push({ id: id('Bimo'), token: 'contoh' });
  snap('Narator, ada pemain yang ingin masuk kembali', back, 'host');
  snap('Pemain, menunggu izin narator', back, { pending: 'Bimo' });

  // ---------- 4 dan 20 pemain: layar yang sama, diselipkan ke kelompok fasenya ----------
  // 4 pemain, rendah: Ayu Dukun, Bimo Penjaga Pintu, Citra Warga, Dodi Sang Gelap.
  {
    const r = makeRoom(4), lab = '(4 pemain)';
    at('A'); snap(`Ruang tunggu penuh ${lab}`, r, 'host'); snap(`Pemain di ruang tunggu ${lab}`, r, 'Bimo');
    const g = startGame(r, DECK.r4);
    at('P'); snap(`Narator, karakter sudah dibagikan ${lab}`, r, 'host');
    E.startNight(g);
    at('M'); snap(`Narator, Kaum Gelap ${lab}`, r, 'host'); snap(`Pemain: Sang Gelap sendirian ${lab}`, r, 'Dodi');
    E.advance(g);
    snap(`Narator, Dukun ${lab}`, r, 'host'); snap(`Pemain: Dukun dibangunkan ${lab}`, r, 'Ayu');
    pick(g, ['Bimo', 'Dodi']); E.advance(g);
    at('S'); snap(`Narator, tidak ada yang mati ${lab}`, r, 'host'); snap(`Pemain, siang ${lab}`, r, 'Bimo');
    E.openVote(g);
    at('V'); snap(`Narator, vote ${lab}`, r, 'host');
    const win = fork(r);
    E.execute(g, id('Citra'));
    at('H'); snap(`Narator, yang mati Kubu Terang ${lab}`, r, 'host'); snap(`Pemain, yang mati Kubu Terang ${lab}`, r, 'Ayu');
    E.startNight(g);
    at('N'); snap(`Narator, arwah ${lab}`, r, 'host'); snap(`Pemain: arwah memilih kutukan ${lab}`, r, 'Citra');
    to(g, 'X', { P: ['Ayu'] });
    snap(`Narator, Sang Gelap ${lab}`, r, 'host');
    finishNight(g, { X: ['Bimo'] });
    at('E'); snap(`Narator, Gelap menang ${lab}`, r, 'host'); snap(`Pemain, Gelap menang ${lab}`, r, 'Ayu');
    E.execute(win.game, id('Dodi'));
    snap(`Narator, Terang menang ${lab}`, win, 'host');
  }
  // 20 pemain, menengah, tanpa Malam Darah. Ayu Dukun, Bimo Penjaga Pintu, Citra Juru Telisik, Dodi Pemburu Jejak, Eka Kawan Lama,
  // Fajar Lurah, Gita dan Hana Si Kembar, Indra sampai Maya Warga, Nanda Sang Gelap, Oki Peracun, Putri Pemfitnah,
  // Rudi Pendendam, Sari Pembungkam, Tono Bayangan Gelap, Umi Musang.
  {
    const r = makeRoom(20, { ready: 17, level: 'menengah' }), lab = '(20 pemain)';
    at('A'); snap(`Ruang tunggu, 17 dari 20 siap ${lab}`, r, 'host'); snap(`Pemain di ruang tunggu ${lab}`, r, 'Umi');
    r.players.forEach(p => { p.ready = true; });
    const g = startGame(r, DECK.m20);
    at('P'); snap(`Narator, karakter sudah dibagikan ${lab}`, r, 'host'); snap(`Pemain: Sang Gelap dengan kedok ${lab}`, r, 'Nanda');
    E.startNight(g);
    at('M'); snap(`Narator, Kaum Gelap ${lab}`, r, 'host'); snap(`Pemain: Gelap lain di Kaum Gelap ${lab}`, r, 'Umi');
    to(g, 'R');
    snap(`Narator, Peracun ${lab}`, r, 'host'); snap(`Pemain: Peracun dibangunkan ${lab}`, r, 'Oki');
    to(g, 'T', { R: ['Ayu'], M: ['Fajar'], F: ['Citra'] });
    snap(`Narator, Juru Telisik ${lab}`, r, 'host'); snap(`Pemain: Juru Telisik dibangunkan ${lab}`, r, 'Citra');
    finishNight(g, { T: ['Umi', 'Bimo'], C: ['Gita'], D: ['Nanda', 'Indra'] });
    at('S'); snap(`Narator, tidak ada yang mati ${lab}`, r, 'host'); snap(`Pemain, siang ${lab}`, r, 'Joko');
    E.openVote(g);
    at('V'); snap(`Narator, vote dengan catatan ${lab}`, r, 'host');
    const win = fork(r);
    E.execute(g, id('Rudi'));
    at('H'); snap(`Narator, Pendendam belum memilih ${lab}`, r, 'host');
    E.revenge(g, id('Joko'));
    snap(`Narator, Pendendam membawa 1 orang ${lab}`, r, 'host'); snap(`Pemain, Pendendam membawa 1 orang ${lab}`, r, 'Kirana');
    E.startNight(g);
    at('N'); snap(`Narator, 2 arwah ${lab}`, r, 'host'); snap(`Pemain: arwah memilih kutukan ${lab}`, r, 'Joko');
    to(g, 'X', { R: ['Bimo'], M: ['Citra'], F: ['Dodi'], P: ['Eka'] });
    snap(`Narator, Sang Gelap ${lab}`, r, 'host', { ui: { sel: ['Indra'] } });
    at('L'); snap(`Narator, daftar pemain ${lab}`, r, 'host', { ui: { sheet: 'people' } });
    E.execute(win.game, id('Nanda'));
    at('E'); snap(`Narator, Terang menang ${lab}`, win, 'host'); snap(`Pemain, Terang menang ${lab}`, win, 'Ayu');
  }
  at('L');
  snap('Narator, atur sendiri: 20 pemain, ada tombol isi sisanya', lobby5, 'host', { n: 20, ui: draft(20, 'XRMDPTCJ', false) });
  snap('Narator, atur sendiri: 20 pemain sesudah diisi', lobby5, 'host', { n: 20, ui: draft(20, 'XRMDPTCJ' + 'A'.repeat(4) + 'W'.repeat(8), false) });
  snap('Narator, atur sendiri: 4 pemain', lobby5, 'host', { n: 4, ui: draft(4, DECK.r4, false) });
  at('N');
  pick(poisonJ.game, ['Dodi'], 0.1); to(poisonJ.game, 'J', { P: ['Gita'], X: ['Hana'] });
  snap('Narator, Pemburu Jejak diracun: jawabannya kebalikan dari daftar yang bangun', poisonJ, 'host');
  pick(poisonJ.game, ['Indra']);
  snap('Narator, Pemburu Jejak diracun, selesai', poisonJ, 'host');
  snap('Pemain: Pemburu Jejak korban malam ini', jVictim, 'Dodi');
  snap('Narator, Pemburu Jejak belum menunjuk: daftar yang bangun malam ini', jBefore, 'host');
  snap('Pemain: Pemburu Jejak dibangunkan', jBefore, 'Dodi');

  return { groups, screens };
}
