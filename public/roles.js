// Data permainan. Dipakai bersama oleh server dan tampilan.
import { TESTED } from './tested.js';

// desc: aturan persis. brief: satu kalimat untuk pemula (halaman awal). tip: catatan tambahan (halaman /karakter).
export const ROLES = {
  D: { name: 'Dukun', team: 'terang', wake: 'Tiap malam', desc: 'Pilih 2 pemain. Kamu tahu apakah Sang Kelam ada di antara mereka.',
    brief: 'Tiap malam menunjuk 2 orang, lalu tahu apakah Sang Kelam ada di antara mereka.',
    tip: 'Paling ditakuti Gelap. Hati-hati: Bayangan Kelam ikut terbaca sebagai Sang Kelam, dan Musang bisa menyembunyikan Sang Kelam. Kalau kamu dibunuh malam itu, narator memberi isyarat bahwa kamu sudah mati, dan kamu tidak mendapat jawaban.' },
  P: { name: 'Penjaga Pintu', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain, tidak boleh sama dua malam berturut-turut. Sang Kelam tidak bisa membunuhnya malam itu.',
    brief: 'Mulai malam 2, melindungi 1 orang supaya tidak bisa dibunuh Sang Kelam malam itu.',
    tip: 'Tidak bisa menjaga diri sendiri, dan tidak boleh menjaga orang yang sama dua malam berturut-turut.' },
  T: { name: 'Juru Telisik', team: 'terang', wake: 'Malam 1 saja', desc: 'Pilih 2 pemain. Kamu tahu apakah mereka satu kubu. Kebal dari Peracun.',
    brief: 'Malam pertama, menunjuk 2 orang lalu tahu apakah mereka satu kubu atau beda kubu.',
    tip: 'Racun tidak mempan padamu. Tetapi Musang terbaca sebagai Terang, jadi jawabanmu bisa menipu.' },
  C: { name: 'Kawan Lama', team: 'terang', wake: 'Malam 1 saja', desc: 'Kamu diberi tahu 1 pemain yang pasti Terang. Kebal dari Peracun.',
    brief: 'Malam pertama, narator memberitahunya 1 orang yang pasti orang baik.',
    tip: 'Racun tidak mempan padamu. Satu orang itu bisa kamu percaya penuh.' },
  S: { name: 'Saksi', team: 'terang', wake: 'Semalam setelah mati', desc: 'Kalau kamu mati di malam hari, malam berikutnya kamu memilih 2 pemain. Paginya seluruh kota tahu apakah Sang Kelam ada di antara mereka.',
    brief: 'Kalau dibunuh di malam hari, malam berikutnya dia menunjuk 2 orang. Paginya semua orang tahu apakah Sang Kelam ada di antara mereka.',
    tip: 'Selama hidup kamu tidak bangun. Kekuatanmu muncul hanya kalau kamu dibunuh Sang Kelam, bukan kalau mati karena vote.' },
  J: { name: 'Pemburu Jejak', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain. Narator memberi tahumu langsung apakah karakternya bangun malam itu.',
    brief: 'Mulai malam 2, membuntuti 1 orang. Narator memberi tahunya langsung apakah orang itu bangun malam itu.',
    tip: 'Yang bangun belum tentu jahat, karena Dukun dan Penjaga Pintu juga bangun. Tetapi yang mengaku Warga lalu ketahuan bangun patut dicurigai. Kalau kamu dibunuh malam itu, narator memberi isyarat bahwa kamu sudah mati, dan kamu tidak mendapat jawaban.' },
  B: { name: 'Pandai Besi', team: 'terang', wake: 'Tidak bangun', desc: 'Sang Kelam tidak bisa membunuhmu.',
    brief: 'Tidak bangun di malam hari, tetapi tidak bisa dibunuh Sang Kelam.',
    tip: 'Kebalmu hilang kalau malam itu kamu dikutuk arwah atau racunnya bekerja padamu.' },
  K: { name: 'Si Kembar', team: 'terang', wake: 'Malam 1 saja', desc: 'Ada dua Si Kembar. Kalian saling mengenal, dan keduanya pasti Terang.',
    brief: 'Dua orang yang malam pertama saling dikenalkan. Keduanya pasti orang baik.',
    tip: 'Kalian bisa saling membela. Tetapi kalau terlalu cepat mengaku, Sang Kelam tahu siapa yang tidak perlu dikhawatirkan.' },
  L: { name: 'Lurah', team: 'terang', wake: 'Tidak bangun', desc: 'Suaramu dihitung 2 selama kamu hidup.',
    brief: 'Tidak bangun di malam hari. Saat vote, suaranya dihitung 2.',
    tip: 'Suaramu paling berat. Jangan sampai Gelap memakaimu untuk mengusir orang baik.' },
  W: { name: 'Warga', team: 'terang', wake: 'Tidak bangun', desc: 'Kamu tidak punya kekuatan khusus. Andalkan telinga dan suaramu.',
    brief: 'Tidak punya kekuatan. Tugasnya mendengar, menimbang, lalu vote dengan benar.',
    tip: 'Kubu Terang paling banyak berisi Warga. Pertanyaan yang tepat sering lebih berguna dari kekuatan.' },
  X: { name: 'Sang Kelam', team: 'gelap', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain: dia mati. Kamu kebal dari Kutukan Arwah. Kalau kamu mati, Gelap kalah.',
    brief: 'Pemimpin kubu Gelap. Mulai malam 2, tiap malam memilih 1 orang untuk dibunuh. Kalau dia mati, Gelap kalah.',
    tip: 'Teman Gelapmu tidak tahu kamu Sang Kelam. Kutukan arwah tidak mempan padamu. HP-mu menunjukkan sampai 2 karakter Terang yang tidak dimainkan siapa pun, jadi kamu aman mengaku sebagai salah satunya.' },
  R: { name: 'Peracun', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Sampai senja berikutnya, kekuatannya 50% normal dan 50% gagal atau salah. Dia tidak tahu.',
    brief: 'Tiap malam meracuni 1 orang. Kekuatannya bisa gagal atau memberi jawaban terbalik, dan dia tidak sadar.',
    tip: 'Racunnya hanya bekerja separuh kemungkinan, sampai senja berikutnya. Juru Telisik dan Kawan Lama kebal.' },
  M: { name: 'Pembungkam', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok dia tidak bisa vote, tetapi tetap boleh bicara.',
    brief: 'Tiap malam memilih 1 orang yang besok tidak boleh vote. Dia masih boleh bicara.',
    tip: 'Paginya semua orang tahu siapa yang dibungkam, jadi pilih orang yang suaranya paling berbahaya bagimu.' },
  F: { name: 'Pemfitnah', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok narator diam-diam menambah 1 suara untuknya. Dia tidak tahu.',
    brief: 'Tiap malam memilih 1 orang. Besok, narator diam-diam menambah 1 suara vote untuk orang itu.',
    tip: 'Orang itu tidak tahu dirinya difitnah. Satu suara tambahan sering cukup untuk membuat orang baik kalah vote.' },
  Y: { name: 'Bayangan Kelam', team: 'gelap', wake: 'Malam 1 saja', desc: 'Dukun dan Saksi membacamu sebagai Sang Kelam.',
    brief: 'Tidak punya aksi. Kalau diperiksa Dukun atau Saksi, dia terlihat seperti Sang Kelam.',
    tip: 'Gunanya menarik tuduhan menjauh dari Sang Kelam yang asli.' },
  U: { name: 'Musang', team: 'gelap', wake: 'Malam 1 saja', desc: 'Juru Telisik membacamu sebagai Terang. Kalau kamu dipilih bersama Sang Kelam oleh Dukun atau Saksi, dia tidak terbaca.',
    brief: 'Juru Telisik melihatnya sebagai orang baik. Kalau Dukun atau Saksi memeriksanya bersama Sang Kelam, Sang Kelam tidak ketahuan.',
    tip: 'Berdirilah dekat Sang Kelam: ikut membela dia membuat kalian sering diperiksa berdua.' },
  V: { name: 'Pendendam', team: 'gelap', wake: 'Malam 1 saja', desc: 'Kalau kamu mati karena vote, pilih 1 pemain untuk ikut mati.',
    brief: 'Kalau mati karena vote, dia boleh membawa 1 orang ikut mati.',
    tip: 'Orang-orang jadi ragu memilihmu. Kalau tetap dipilih, bawa orang yang paling berbahaya bagi Gelap.' },
  A: { name: 'Antek', team: 'gelap', wake: 'Malam 1 saja', desc: 'Kamu tidak punya kekuatan khusus. Lindungi Sang Kelam.',
    brief: 'Tidak punya kekuatan. Tugasnya menjaga Sang Kelam tetap hidup: membela dan mengalihkan tuduhan.',
    tip: 'Kamu tidak tahu yang mana Sang Kelam di antara temanmu, jadi lindungi semuanya.' },
};

// Ringkasan kubu untuk pemula, dipakai halaman awal dan /karakter.
export const TEAMS = {
  terang: { name: 'Terang', who: 'Orang baik. Jumlahnya lebih banyak, tetapi tidak tahu siapa kawan dan siapa lawan.', win: 'Menang kalau Sang Kelam mati.' },
  gelap: { name: 'Gelap', who: 'Penjahat yang menyamar. Mereka saling kenal dan boleh berbohong sesuka hati.', win: 'Menang kalau jumlahnya lebih banyak dari Terang, atau pemain hidup tinggal 2.' },
};

export const isEvil = r => ROLES[r].team === 'gelap';
// Karakter yang bangun mulai malam kedua. Ini juga yang dianggap "bangun" oleh Pemburu Jejak.
export const WAKES = 'DPJXRMF';

// ---------- Susunan acak yang seimbang ----------
// Karakter yang bisa keluar di tiap level. Si Kembar selalu sepasang, Warga dan Antek boleh banyak.
export const POOLS = {
  rendah: { terang: 'DPTCBLKW', gelap: 'XMUA' },
  menengah: { terang: 'DPTCSJBLKW', gelap: 'XRMFYUVA' },
};
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 20;
// Jumlah Gelap yang biasa (sekitar 35%). Saat diacak, boleh kurang atau lebih 1, asal tetap lebih sedikit dari Terang.
export const GELAP = { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 3, 12: 4, 13: 4, 14: 5, 15: 5, 16: 5, 17: 6, 18: 6, 19: 6, 20: 7 };
export const gelapRange = n => [GELAP[n] - 1, GELAP[n], GELAP[n] + 1].filter(k => k >= 1 && k < n - k);

// Peluang Terang dihitung dengan tiga cara, dari yang paling teliti:
// - 4 sampai 8 pemain: tiap susunan yang mungkin sudah disimulasikan satu per satu (tested.js).
// - 9 dan 10 pemain: bobot sendiri untuk tiap ukuran, termasuk pengaruh Malam Merah pada tiap karakter.
// - 11 sampai 20 pemain: bobot bersama dari simulasi 136.000 game dengan susunan acak.
// Angka positif membantu Terang, negatif membantu Gelap. Warga bernilai 0, dan Sang Kelam selalu ada.
// Bobot bersama: [bobot di 12 pemain, perubahan per 8 pemain lebih banyak].
const WEIGHTS = {
  size: { 4: -0.58, 5: 0.06, 6: 0.75, 7: 1.03, 8: 1.47, 9: 1.68, 10: 1.98, 11: 2.22, 12: 2.46, 13: 2.61, 14: 2.83, 15: 3, 16: 3.09, 17: 3.13, 18: 3.18, 19: 3.09, 20: 2.98 },
  role: {
    D: [1.02, 0.27], // Dukun
    P: [0.29, 0.1], // Penjaga Pintu
    T: [0.46, -0.38], // Juru Telisik
    C: [0.43, -0.17], // Kawan Lama
    S: [0.06, 0.16], // Saksi
    J: [0.27, 0.23], // Pemburu Jejak
    B: [0.19, -0.04], // Pandai Besi
    L: [0.34, 0.17], // Lurah
    K: [0.25, -0.2], // Si Kembar (tiap orang)
    R: [-1.83, 0.46], // Peracun
    M: [-2.05, 0.76], // Pembungkam
    F: [-2.04, 0.73], // Pemfitnah
    Y: [-1.71, 0.48], // Bayangan Kelam
    U: [-1.86, 0.92], // Musang
    V: [-1.72, 0.58], // Pendendam
    A: [-1.61, 0.61], // Antek
  },
  red: [-0.62, 0.04], // Malam Merah
  // Bobot per ukuran untuk 4 sampai 10 pemain. Di 4 sampai 8 pemain hanya dipakai untuk susunan yang tidak ada di tested.js.
  small: {
    4: { base: -0.76, red: -0.33,
      role: { D: 0.66, P: 0.14, T: 0.91, C: 0.61, S: -0.15, J: 0, B: 0.28, L: 0.06, K: 0.62, R: 0, M: 0, F: 0, Y: 0, U: 0, V: 0, A: 0 },
      redRole: { D: -0.36, P: 0.09, T: 0.13, C: 0.3, S: 0.05, J: 0.01, B: -0.07, L: 0.19, K: 0.25, R: 0, M: 0, F: 0, Y: 0, U: 0, V: 0, A: 0 } },
    5: { base: 0.06, red: -0.93,
      role: { D: 1.21, P: 0.17, T: 0.95, C: 0.79, S: -0.08, J: 0.14, B: 0.29, L: 0.4, K: 0.56, R: -2.55, M: -4.03, F: -3.53, Y: -2.41, U: -3.19, V: -2.62, A: -2.38 },
      redRole: { D: -0.72, P: 0.25, T: -0.12, C: -0.24, S: 0.02, J: -0.08, B: 0.1, L: -0.29, K: -0.2, R: 0.84, M: 1.08, F: 1.03, Y: 0.57, U: 1.22, V: 1.1, A: 0.71 } },
    6: { base: 0.16, red: -0.35,
      role: { D: 1.41, P: 0.14, T: 0.82, C: 0.66, S: -0.01, J: 0.12, B: 0.24, L: 0.15, K: 0.42, R: -1.93, M: -1.96, F: -1.87, Y: -2.06, U: -2.32, V: -1.68, A: -1.7 },
      redRole: { D: -0.57, P: 0.22, T: 0.07, C: -0.04, S: 0.01, J: 0.05, B: 0.07, L: 0.04, K: 0.01, R: -0.21, M: -0.63, F: -0.6, Y: -0.07, U: -0.2, V: -0.68, A: -0.34 } },
    7: { base: 1.09, red: -0.84,
      role: { D: 1.33, P: 0.19, T: 0.67, C: 0.61, S: -0.02, J: 0.21, B: 0.26, L: 0.42, K: 0.43, R: -2.55, M: -2.92, F: -2.83, Y: -2.5, U: -2.9, V: -2.47, A: -2.36 },
      redRole: { D: -0.43, P: 0.17, T: 0.06, C: -0.05, S: 0.09, J: -0.03, B: -0.02, L: -0.18, K: -0.08, R: 0.28, M: 0.52, F: 0.42, Y: 0.36, U: 0.45, V: 0.47, A: 0.25 } },
    8: { base: 1.18, red: -0.35,
      role: { D: 1.36, P: 0.16, T: 0.54, C: 0.58, S: 0.04, J: 0.27, B: 0.22, L: 0.47, K: 0.38, R: -2.36, M: -2.41, F: -2.41, Y: -2.19, U: -2.38, V: -2.06, A: -2.04 },
      redRole: { D: -0.48, P: 0.15, T: 0.05, C: -0.09, S: 0.07, J: -0.02, B: -0.02, L: -0.16, K: -0.04, R: 0.15, M: -0.09, F: -0.03, Y: 0.11, U: -0.05, V: -0.27, A: 0.01 } },
    9: { base: 2.05, red: -0.42,
      role: { D: 1.13, P: 0.2, T: 0.37, C: 0.43, S: 0.05, J: 0.23, B: 0.22, L: 0.41, K: 0.31, R: -2.35, M: -2.52, F: -2.45, Y: -2.15, U: -2.42, V: -2.2, A: -2.04 },
      redRole: { D: -0.21, P: 0.13, T: 0.07, C: 0.02, S: 0.01, J: -0.03, B: -0.04, L: -0.05, K: -0.02, R: 0, M: -0.06, F: -0.12, Y: -0.19, U: -0.06, V: -0.07, A: -0.17 } },
    10: { base: 1.96, red: -0.41,
      role: { D: 1.17, P: 0.18, T: 0.32, C: 0.48, S: 0.03, J: 0.26, B: 0.15, L: 0.42, K: 0.3, R: -2.07, M: -2.16, F: -2.18, Y: -1.87, U: -2.08, V: -1.75, A: -1.77 },
      redRole: { D: -0.29, P: 0.11, T: 0.06, C: -0.02, S: 0.09, J: 0.04, B: 0.04, L: -0.08, K: -0.03, R: -0.01, M: -0.08, F: -0.11, Y: -0.04, U: -0.02, V: -0.23, A: -0.08 } },
  },
};
// Susunan 4 sampai 8 pemain yang sudah diuji: susunan -> { bloodMoon, p }.
export const TESTED_MAX = 8;
let tested = null;
function testedSetups() {
  if (!tested) {
    tested = new Map();
    for (const item of TESTED.split(' ')) { const [, deck, red, p] = /^([A-Z]+)(!?)(\d+)$/.exec(item); tested.set(deck, { bloodMoon: red === '!', p: Number(p) / 100 }); }
  }
  return tested;
}
// Perkiraan peluang Terang menang, 0 sampai 1.
export function terangChance(deck, bloodMoon = false) {
  const n = deck.length, known = n <= TESTED_MAX && testedSetups().get([...deck].sort().join(''));
  if (known && known.bloodMoon === bloodMoon) return known.p;
  const own = WEIGHTS.small[n];
  if (own) {
    let x = own.base;
    for (const r of deck) x += (own.role[r] ?? 0) + (bloodMoon ? own.redRole[r] ?? 0 : 0);
    if (bloodMoon) x += own.red;
    return 1 / (1 + Math.exp(-x));
  }
  const t = (n - 12) / 8, at = ([a, b]) => a + b * t;
  let x = WEIGHTS.size[n] ?? WEIGHTS.size[n < MIN_PLAYERS ? MIN_PLAYERS : MAX_PLAYERS];
  for (const r of deck) if (WEIGHTS.role[r]) x += at(WEIGHTS.role[r]);
  if (bloodMoon) x += at(WEIGHTS.red);
  return 1 / (1 + Math.exp(-x));
}
// Susunan yang dipakai hanya yang perkiraan peluang Terang-nya di rentang ini.
export const FAIR = [0.45, 0.55];

// Karakter yang hanya berguna bersama karakter lain.
const usable = d => [...'DTSJ'].some(r => d.includes(r)) && (!d.includes('Y') || /[DS]/.test(d)) && (!d.includes('U') || /[DTS]/.test(d));
// Satu susunan acak, belum tentu seimbang. Selalu menyisakan paling sedikit 2 karakter Terang untuk kedok Sang Kelam.
function candidate(n, pool, rnd) {
  const any = a => a[Math.floor(rnd() * a.length)], range = gelapRange(n), k = any(range), deck = ['X'];
  while (deck.length < k) deck.push(any([...pool.gelap].filter(r => r !== 'X' && (MANY.includes(r) || !deck.includes(r)))));
  const powers = [...pool.terang].filter(r => !'KW'.includes(r)), t = [];
  for (let seats = n - k; seats > 0;) {
    const unused = powers.filter(r => !t.includes(r)), opts = ['W', ...(unused.length > 2 ? unused : []), ...(!t.includes('K') && seats >= 2 ? ['K'] : [])];
    const r = any(opts);
    if (r === 'K') { t.push('K', 'K'); seats -= 2; } else { t.push(r); seats--; }
  }
  return [...t, ...deck].sort().join('');
}
// Susunan acak untuk level rendah atau menengah: jumlah Gelap, karakter, dan Malam Merah diacak,
// lalu hanya yang perkiraan peluangnya seimbang yang dipakai. Malam Merah hanya dinyalakan kalau tanpanya Terang terlalu kuat.
// Untuk 4 sampai 8 pemain, hanya susunan yang sudah diuji di tested.js yang dipakai.
export function randomSetup(n, level, rnd = Math.random) {
  const pool = POOLS[level], exact = n <= TESTED_MAX;
  let best = null;
  for (let i = 0; i < 4000; i++) {
    const deck = candidate(n, pool, rnd);
    if (!usable(deck)) continue;
    const known = exact && testedSetups().get(deck);
    if (known) return { deck, bloodMoon: known.bloodMoon };
    for (const bloodMoon of [false, true]) {
      const p = terangChance(deck, bloodMoon), off = Math.max(FAIR[0] - p, p - FAIR[1], 0);
      if (off === 0 && !exact) return { deck, bloodMoon };
      if (!best || off < best.off) best = { deck, bloodMoon, off };
    }
  }
  return { deck: best.deck, bloodMoon: best.bloodMoon };
}

// Jumlah Gelap yang biasanya keluar dari pengacak, untuk ruang tunggu narator. Dihitung sekali per level dan ukuran,
// dengan angka acak tetap supaya hasilnya selalu sama.
const seen = new Map();
export function usualGelap(n, level) {
  const key = level + n;
  if (!seen.has(key)) {
    let x = n * 7919 + level.length;
    const rnd = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const k = new Set(Array.from({ length: 200 }, () => [...randomSetup(n, level, rnd).deck].filter(isEvil).length));
    seen.set(key, [...k].sort((a, b) => a - b));
  }
  return seen.get(key);
}

// ---------- Susunan buatan narator ----------
export const countRoles = deck => { const c = {}; for (const r of deck) c[r] = (c[r] || 0) + 1; return c; };
// Karakter tanpa kekuatan boleh banyak. Si Kembar selalu sepasang. Sisanya paling banyak 1.
export const MANY = 'WA';
// Yang harus dibetulkan sebelum susunan bisa dipakai. Kosong berarti boleh.
export function deckError(deck, size) {
  const c = countRoles(deck), n = deck.length, evil = [...deck].filter(r => ROLES[r] && isEvil(r)).length;
  if (Object.keys(c).some(r => !ROLES[r]) || Object.entries(c).some(([r, k]) => (r === 'K' ? k !== 2 : !MANY.includes(r) && k > 1))) return 'Ada karakter yang jumlahnya tidak boleh.';
  if (c.X !== 1) return 'Sang Kelam wajib ada';
  if (n < size) return `Pilih ${size - n} karakter lagi`;
  if (n > size) return `Kurangi ${n - size} karakter`;
  if (evil >= n - evil) return 'Gelap harus lebih sedikit';
  return '';
}
// Kursi yang belum terisi: Antek sampai jumlah Gelap biasa untuk jumlah pemain ini, sisanya Warga.
export function fillRest(deck, size) {
  const evil = [...deck].filter(r => ROLES[r] && isEvil(r)).length, usual = GELAP[size];
  const empty = Math.max(0, size - deck.length), antek = Math.min(empty, Math.max(0, usual - evil));
  return { antek, warga: empty - antek };
}
// Susunan tetap boleh dipakai, tetapi narator perlu tahu risikonya.
export function deckWarnings(deck, bloodMoon = false) {
  const out = [], has = r => deck.includes(r), n = deck.length;
  const p = GELAP[n] ? Math.round(terangChance(deck, bloodMoon) * 100) : null;
  if (p !== null && p < 40) out.push(`Perkiraan peluang Terang menang cuma ${p}%. Gelap bisa terlalu kuat.`);
  if (p !== null && p > 60) out.push(`Perkiraan peluang Terang menang ${p}%. Terang bisa terlalu kuat.`);
  if (![...'DTSJ'].some(has)) out.push('Tidak ada pencari petunjuk, jadi Terang akan sulit menemukan Sang Kelam.');
  if (has('Y') && !has('D') && !has('S')) out.push('Bayangan Kelam tidak berguna tanpa Dukun atau Saksi.');
  if (has('U') && ![...'DTS'].some(has)) out.push('Musang tidak berguna tanpa Juru Telisik, Dukun, atau Saksi.');
  if (Object.keys(ROLES).filter(r => !isEvil(r) && !'KW'.includes(r) && !has(r)).length < 2) out.push('Hampir semua karakter Terang dipakai, jadi kedok Sang Kelam kurang dari 2.');
  return out;
}

// title: yang dipanggil narator. act: perintah di HP pemain yang bangun.
export const STEPS = {
  gelap: { title: 'Kaum Gelap' },
  kembar: { title: 'Si Kembar' },
  arwah: { title: 'Arwah' },
  R: { title: 'Peracun', act: 'Tunjuk 1 orang untuk diracuni.', hint: 'Peluang racunnya bekerja 50%. Dia tidak akan tahu.', count: 1 },
  M: { title: 'Pembungkam', act: 'Tunjuk 1 orang yang tidak bisa vote besok.', count: 1 },
  F: { title: 'Pemfitnah', act: 'Tunjuk 1 orang untuk difitnah.', hint: 'Besok dia mendapat 1 suara tambahan.', count: 1 },
  T: { title: 'Juru Telisik', act: 'Tunjuk 2 orang.', hint: 'Kamu akan tahu apakah mereka satu kubu.', count: 2 },
  C: { title: 'Kawan Lama', ask: 'Pilih 1 teman Terang untuk dia', count: 1 },
  P: { title: 'Penjaga Pintu', act: 'Tunjuk 1 orang untuk dijaga.', count: 1 },
  X: { title: 'Sang Kelam', act: 'Tunjuk 1 orang untuk dibunuh.', count: 1 },
  S: { title: 'Saksi', act: 'Tunjuk 2 orang.', hint: 'Siang nanti seluruh kota tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  D: { title: 'Dukun', act: 'Tunjuk 2 orang.', hint: 'Kamu akan tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  J: { title: 'Pemburu Jejak', act: 'Tunjuk 1 orang untuk diikuti.', hint: 'Kamu akan tahu apakah karakternya bangun malam ini.', count: 1 },
};
