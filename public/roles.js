// Data permainan. Dipakai bersama oleh server dan tampilan.
export const ROLES = {
  D: { name: 'Dukun', team: 'terang', wake: 'Tiap malam', desc: 'Pilih 2 pemain. Kamu tahu apakah Sang Kelam ada di antara mereka.' },
  P: { name: 'Penjaga Pintu', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain, tidak boleh sama dua malam berturut-turut. Sang Kelam tidak bisa membunuhnya malam itu.' },
  T: { name: 'Juru Telisik', team: 'terang', wake: 'Malam 1 saja', desc: 'Pilih 2 pemain. Kamu tahu apakah mereka satu kubu. Kebal dari Peracun.' },
  C: { name: 'Kawan Lama', team: 'terang', wake: 'Malam 1 saja', desc: 'Kamu diberi tahu 1 pemain yang pasti Terang. Kebal dari Peracun.' },
  S: { name: 'Saksi', team: 'terang', wake: 'Semalam setelah mati', desc: 'Kalau kamu mati di malam hari, malam berikutnya kamu memilih 2 pemain. Paginya seluruh kota tahu apakah Sang Kelam ada di antara mereka.' },
  J: { name: 'Pemburu Jejak', team: 'terang', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain. Kamu tahu apakah karakternya bangun malam itu.' },
  B: { name: 'Pandai Besi', team: 'terang', wake: 'Tidak bangun', desc: 'Sang Kelam tidak bisa membunuhmu.' },
  K: { name: 'Si Kembar', team: 'terang', wake: 'Malam 1 saja', desc: 'Ada dua Si Kembar. Kalian saling mengenal, dan keduanya pasti Terang.' },
  L: { name: 'Lurah', team: 'terang', wake: 'Tidak bangun', desc: 'Suaramu dihitung 2 selama kamu hidup.' },
  W: { name: 'Warga', team: 'terang', wake: 'Tidak bangun', desc: 'Kamu tidak punya kekuatan khusus. Andalkan telinga dan suaramu.' },
  X: { name: 'Sang Kelam', team: 'gelap', wake: 'Mulai malam 2', desc: 'Pilih 1 pemain: dia mati. Kamu kebal dari Kutukan Arwah. Kalau kamu mati, Gelap kalah.' },
  R: { name: 'Peracun', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Sampai senja berikutnya, kekuatannya 50% normal dan 50% gagal atau salah. Dia tidak tahu.' },
  M: { name: 'Pembungkam', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok dia tidak bisa vote, tetapi tetap boleh bicara.' },
  F: { name: 'Pemfitnah', team: 'gelap', wake: 'Tiap malam', desc: 'Pilih 1 pemain. Besok ada 1 suara tambahan melawannya. Dia tidak tahu.' },
  Y: { name: 'Bayangan Kelam', team: 'gelap', wake: 'Tidak bangun', desc: 'Dukun dan Saksi membacamu sebagai Sang Kelam.' },
  U: { name: 'Musang', team: 'gelap', wake: 'Tidak bangun', desc: 'Juru Telisik membacamu sebagai Terang. Kalau kamu dipilih bersama Sang Kelam oleh Dukun atau Saksi, dia tidak terbaca.' },
  V: { name: 'Pendendam', team: 'gelap', wake: 'Tidak bangun', desc: 'Kalau kamu dieksekusi, pilih 1 pemain: dia langsung mati.' },
  A: { name: 'Antek', team: 'gelap', wake: 'Tidak bangun', desc: 'Kamu tidak punya kekuatan khusus. Lindungi Sang Kelam.' },
};

export const isEvil = r => ROLES[r].team === 'gelap';

export const SETUPS = {
  rendah: { 5: 'DPCWX', 6: 'DPTCXU', 7: 'DPTWWXM', 8: 'DPTCWWXU', 9: 'DPTCBLXMU', 10: 'DPTCBLWXMU', 11: 'DPTCLKKWXMU', 12: 'DPTCBLKKXMUA' },
  menengah: { 5: 'DPCSX', 6: 'DPTSXV', 7: 'DPTSWXR', 8: 'DPTJSWXR', 9: 'DPTCJSXRY', 10: 'DPTCJSWXRU', 11: 'DPTJCKKWXRF', 12: 'DPTJCLKKXRFV' },
};
export const BLOOD_MOON = [5, 8, 11];
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;

// title: untuk narator. say: dibacakan. ask: muncul di HP pemain.
export const STEPS = {
  gelap: { title: 'Kaum Gelap saling melihat', say: 'Yang berjalan dalam gelap, bukalah mata. Kenali temanmu.' },
  kembar: { title: 'Si Kembar saling mengenal', say: 'Si Kembar, bukalah mata. Kalian tidak sendirian.' },
  arwah: { title: 'Arwah memilih kutukan', say: 'Yang sudah pergi, bangunlah. Tunjuk satu orang yang masih bernapas.', ask: 'Siapa yang kalian kutuk malam ini?' },
  R: { title: 'Peracun', say: 'Peracun, cawan siapa yang kamu isi?', ask: 'Siapa yang kamu racuni?', hint: 'Peluang gagalnya 50%. Dia tidak akan tahu.', count: 1 },
  M: { title: 'Pembungkam', say: 'Pembungkam, siapa yang besok kehilangan suaranya?', ask: 'Siapa yang tidak bisa vote besok?', count: 1 },
  F: { title: 'Pemfitnah', say: 'Pemfitnah, nama siapa yang kamu bisikkan ke seluruh kota?', ask: 'Siapa yang kamu fitnah?', count: 1 },
  T: { title: 'Juru Telisik', say: 'Juru Telisik, tunjuk dua orang. Apakah mereka di pihak yang sama?', ask: 'Pilih 2 orang', hint: 'Kamu akan tahu apakah mereka satu kubu.', count: 2 },
  C: { title: 'Kawan Lama', say: 'Kawan Lama, ada satu wajah di kota ini yang bisa kamu percaya.', ask: 'Tunjuk 1 teman Terang untuk Kawan Lama', count: 1 },
  P: { title: 'Penjaga Pintu', say: 'Penjaga Pintu, rumah siapa yang kamu jaga malam ini?', ask: 'Siapa yang kamu jaga?', hint: 'Tidak boleh orang yang sama dua malam berturut-turut.', count: 1 },
  X: { title: 'Sang Kelam', say: 'Sang Kelam, lentera siapa yang kamu padamkan?', ask: 'Siapa yang mati malam ini?', count: 1 },
  S: { title: 'Saksi', say: 'Saksi, sebelum pergi, tuliskan dua nama.', ask: 'Pilih 2 orang', hint: 'Besok pagi seluruh kota tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  D: { title: 'Dukun', say: 'Dukun, tatap dua wajah di dalam api.', ask: 'Pilih 2 orang', hint: 'Kamu akan tahu apakah Sang Kelam ada di antara mereka.', count: 2 },
  J: { title: 'Pemburu Jejak', say: 'Pemburu Jejak, jejak siapa yang kamu ikuti?', ask: 'Siapa yang kamu ikuti?', hint: 'Kamu akan tahu apakah dia bangun malam ini.', count: 1 },
};
