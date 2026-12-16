// Data permainan. Dipakai bersama oleh server dan tampilan.
export const ROLES = {
  D: { name: 'Dukun', team: 'terang', wake: 'Tiap malam', desc: 'Pilih 2 pemain. Kamu tahu apakah Sang Kelam ada di antara mereka.',
    when: 'Setiap malam selama kamu hidup.',
    play: 'Simpan hasil tiap malam dan bandingkan. Nama yang sering muncul di jawaban “ada” patut dicurigai. Jangan terlalu cepat mengaku, karena Sang Kelam akan mengincarmu.' },
  P: { name: 'Penjaga Pintu', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain, tidak boleh sama dua malam berturut-turut. Sang Kelam tidak bisa membunuhnya malam itu.',
    when: 'Setiap malam mulai malam kedua. Saat Malam Merah, sejak malam pertama.',
    play: 'Jaga orang yang petunjuknya paling penting. Kalau tidak ada korban di pagi hari, mungkin kamu yang menyelamatkannya.' },
  T: { name: 'Juru Telisik', team: 'terang', wake: 'Malam 1 saja', desc: 'Pilih 2 pemain. Kamu tahu apakah mereka satu kubu. Kebal dari Peracun.',
    when: 'Hanya di malam pertama.',
    play: 'Kalau dua orang beda kubu, salah satunya pasti Gelap. Hati-hati dengan Musang, karena dia terbaca Terang. Ceritakan petunjukmu di waktu yang tepat.' },
  C: { name: 'Kawan Lama', team: 'terang', wake: 'Malam 1 saja', desc: 'Kamu diberi tahu 1 pemain yang pasti Terang. Kebal dari Peracun.',
    when: 'Hanya di malam pertama. Narator yang memilihkan temanmu.',
    play: 'Percayai temanmu dan bekerja samalah. Dia belum tahu bahwa kamu tahu, jadi yakinkan dia.' },
  S: { name: 'Saksi', team: 'terang', wake: 'Semalam setelah mati', desc: 'Kalau kamu mati di malam hari, malam berikutnya kamu memilih 2 pemain. Paginya seluruh kota tahu apakah Sang Kelam ada di antara mereka.',
    when: 'Satu kali, di malam setelah kamu mati. Hanya kalau kamu mati di malam hari.',
    play: 'Kematianmu berguna, jadi jangan takut dibunuh. Perhatikan siapa yang mencurigakan selama kamu hidup. Kalau kamu mati karena vote, kekuatanmu tidak jalan.' },
  J: { name: 'Pemburu Jejak', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain. Kamu tahu apakah karakternya bangun malam itu.',
    when: 'Setiap malam mulai malam kedua.',
    play: 'Cocokkan jawabannya dengan pengakuan orang itu. Orang yang mengaku Warga tetapi bangun di malam hari patut dicurigai.' },
  B: { name: 'Pandai Besi', team: 'terang', wake: 'Tidak bangun', desc: 'Sang Kelam tidak bisa membunuhmu.',
    when: 'Kamu tidak pernah bangun di malam hari.',
    play: 'Pancing Sang Kelam supaya menyerangmu. Kamu masih bisa mati karena vote, jadi jangan sampai terlalu mencurigakan.' },
  K: { name: 'Si Kembar', team: 'terang', wake: 'Malam 1 saja', desc: 'Ada dua Si Kembar. Kalian saling mengenal, dan keduanya pasti Terang.',
    when: 'Hanya di malam pertama, bersama kembaranmu.',
    play: 'Kalian berdua pasti Terang dan bisa saling membela. Tunggu waktu yang tepat untuk mengaku.' },
  L: { name: 'Lurah', team: 'terang', wake: 'Tidak bangun', desc: 'Suaramu dihitung 2 selama kamu hidup.',
    when: 'Kamu tidak pernah bangun di malam hari.',
    play: 'Menunjuklah seperti biasa saat vote. Narator diam-diam menghitung suaramu 2. Kalau mengaku, kamu akan jadi incaran.' },
  W: { name: 'Warga', team: 'terang', wake: 'Tidak bangun', desc: 'Kamu tidak punya kekuatan khusus. Andalkan telinga dan suaramu.',
    when: 'Kamu tidak pernah bangun di malam hari.',
    play: 'Dengarkan siapa yang ceritanya berubah-ubah. Kamu juga bisa pura-pura punya kekuatan, supaya Sang Kelam mengincarmu dan bukan orang lain.' },
  X: { name: 'Sang Kelam', team: 'gelap', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain: dia mati. Kamu kebal dari Kutukan Arwah. Kalau kamu mati, Gelap kalah.',
    when: 'Malam pertama untuk mengenali temanmu, lalu setiap malam untuk membunuh. Saat Malam Merah, kamu sudah membunuh di malam pertama.',
    play: 'Bunuh orang yang paling berbahaya bagimu. Di siang hari, mengakulah sebagai salah satu kedokmu dan ikut mencari seperti warga lain.' },
  R: { name: 'Peracun', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Sampai senja berikutnya, kekuatannya 50% normal dan 50% gagal atau salah. Dia tidak tahu.',
    when: 'Setiap malam. Di malam pertama, kamu juga mengenali temanmu.',
    play: 'Racuni orang yang tampaknya punya petunjuk. Jawaban yang salah akan membuat Terang saling menuduh.' },
  M: { name: 'Pembungkam', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok dia tidak bisa vote, tetapi tetap boleh bicara.',
    when: 'Setiap malam. Di malam pertama, kamu juga mengenali temanmu.',
    play: 'Bungkam orang yang suaranya menentukan. Semua orang akan tahu siapa yang dibungkam, tetapi tidak tahu oleh siapa.' },
  F: { name: 'Pemfitnah', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok narator diam-diam menambah 1 suara untuknya. Dia tidak tahu.',
    when: 'Setiap malam. Di malam pertama, kamu juga mengenali temanmu.',
    play: 'Pilih orang yang sudah dicurigai. Tambahan 1 suara sering cukup untuk memecah seri.' },
  Y: { name: 'Bayangan Kelam', team: 'gelap', wake: 'Malam 1 saja', desc: 'Dukun dan Saksi membacamu sebagai Sang Kelam.',
    when: 'Hanya di malam pertama, untuk mengenali temanmu.',
    play: 'Biarkan dirimu dituduh sebagai Sang Kelam. Kalau kota sibuk membunuhmu, Sang Kelam yang asli aman.' },
  U: { name: 'Musang', team: 'gelap', wake: 'Malam 1 saja', desc: 'Juru Telisik membacamu sebagai Terang. Kalau kamu dipilih bersama Sang Kelam oleh Dukun atau Saksi, dia tidak terbaca.',
    when: 'Hanya di malam pertama, untuk mengenali temanmu.',
    play: 'Berperanlah sebagai warga yang bisa dipercaya. Kalau kamu dipilih bersama Sang Kelam, petunjuk kota jadi menyesatkan.' },
  V: { name: 'Pendendam', team: 'gelap', wake: 'Malam 1 saja', desc: 'Kalau kamu mati karena vote, pilih 1 pemain untuk ikut mati.',
    when: 'Hanya di malam pertama, untuk mengenali temanmu.',
    play: 'Buat dirimu sedikit mencurigakan supaya dipilih saat vote, lalu bawa orang paling penting di Kubu Terang.' },
  A: { name: 'Antek', team: 'gelap', wake: 'Malam 1 saja', desc: 'Kamu tidak punya kekuatan khusus. Lindungi Sang Kelam.',
    when: 'Hanya di malam pertama, untuk mengenali temanmu.',
    play: 'Bela Sang Kelam dengan halus, sebarkan tuduhan, dan relakan dirimu dipilih kalau itu menyelamatkannya.' },
};

export const isEvil = r => ROLES[r].team === 'gelap';

export const SETUPS = {
  rendah: { 5: 'DPCWX', 6: 'DPTCXU', 7: 'DPTWWXM', 8: 'DPTCWWXU', 9: 'DPTCBLXMU', 10: 'DPTCBLWXMU', 11: 'DPTCLKKWXMU', 12: 'DPTCBLKKXMUA' },
  menengah: { 5: 'DPCSX', 6: 'DPTSXV', 7: 'DPTSWXR', 8: 'DPTJSWXR', 9: 'DPTCJSXRY', 10: 'DPTCJSWXRU', 11: 'DPTJCKKWXRF', 12: 'DPTJCLKKXRFV' },
};
export const BLOOD_MOON = [5, 8, 11];
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;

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
// Susunan tetap boleh dipakai, tetapi narator perlu tahu risikonya.
export function deckWarnings(deck) {
  const out = [], has = r => deck.includes(r), n = deck.length, evil = [...deck].filter(isEvil).length;
  const usual = SETUPS.rendah[n] && [...SETUPS.rendah[n]].filter(isEvil).length;
  if (usual && evil > usual) out.push(`Gelap ada ${evil}, biasanya ${usual} untuk ${n} pemain. Gelap bisa terlalu kuat.`);
  if (usual && evil < usual) out.push(`Gelap cuma ${evil}, biasanya ${usual} untuk ${n} pemain. Terang bisa terlalu kuat.`);
  if (![...'DTSJ'].some(has)) out.push('Tidak ada pencari petunjuk, jadi Terang akan sulit menemukan Sang Kelam.');
  if (has('Y') && !has('D') && !has('S')) out.push('Bayangan Kelam tidak berguna tanpa Dukun atau Saksi.');
  if (has('U') && ![...'DTS'].some(has)) out.push('Musang tidak berguna tanpa Juru Telisik, Dukun, atau Saksi.');
  if (Object.keys(ROLES).filter(r => !isEvil(r) && r !== 'K' && !has(r)).length < 2) out.push('Hampir semua karakter Terang dipakai, jadi kedok Sang Kelam kurang dari 2.');
  return out;
}

// title: yang dipanggil narator. say: suara narator di latihan pemain. act: perintah di HP pemain yang bangun.
export const STEPS = {
  gelap: { title: 'Kaum Gelap', say: 'Kaum Gelap, bangunlah. Kenali temanmu.' },
  kembar: { title: 'Si Kembar', say: 'Si Kembar, bangunlah. Kalian tidak sendirian.' },
  arwah: { title: 'Arwah', say: 'Para arwah, bangunlah. Pilih satu orang yang masih hidup.' },
  R: { title: 'Peracun', say: 'Peracun, bangunlah. Siapa yang kamu racuni?', act: 'Tunjuk 1 orang untuk diracuni.', hint: 'Peluang racunnya bekerja 50%. Dia tidak akan tahu.', count: 1 },
  M: { title: 'Pembungkam', say: 'Pembungkam, bangunlah. Siapa yang kamu bungkam?', act: 'Tunjuk 1 orang yang tidak bisa vote besok.', count: 1 },
  F: { title: 'Pemfitnah', say: 'Pemfitnah, bangunlah. Siapa yang kamu fitnah?', act: 'Tunjuk 1 orang untuk difitnah.', hint: 'Besok dia mendapat 1 suara tambahan.', count: 1 },
  T: { title: 'Juru Telisik', say: 'Juru Telisik, bangunlah. Tunjuk dua orang.', act: 'Tunjuk 2 orang.', hint: 'Kamu akan tahu apakah mereka satu kubu.', count: 2 },
  C: { title: 'Kawan Lama', say: 'Kawan Lama, bangunlah. Ini teman yang bisa kamu percaya.', ask: 'Pilih 1 teman Terang untuk dia', count: 1 },
  P: { title: 'Penjaga Pintu', say: 'Penjaga Pintu, bangunlah. Siapa yang kamu jaga?', act: 'Tunjuk 1 orang untuk dijaga.', count: 1 },
  X: { title: 'Sang Kelam', say: 'Sang Kelam, bangunlah. Siapa yang kamu bunuh?', act: 'Tunjuk 1 orang untuk dibunuh.', count: 1 },
  S: { title: 'Saksi', say: 'Saksi, bangunlah. Tunjuk dua orang.', act: 'Tunjuk 2 orang.', hint: 'Siang nanti seluruh kota tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  D: { title: 'Dukun', say: 'Dukun, bangunlah. Tunjuk dua orang.', act: 'Tunjuk 2 orang.', hint: 'Kamu akan tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  J: { title: 'Pemburu Jejak', say: 'Pemburu Jejak, bangunlah. Siapa yang kamu ikuti?', act: 'Tunjuk 1 orang untuk diikuti.', hint: 'Kamu akan tahu apakah karakternya bangun malam ini.', count: 1 },
};
