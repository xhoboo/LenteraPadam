// Halaman /cara-bermain: aturan main dan istilah. Ringkasan kubu diambil dari roles.js, jadi selalu sama dengan aturan game.
import { TEAMS, MIN_PLAYERS, MAX_PLAYERS } from './roles.js';

const rows = list => `<ol class="rows">${list.map(([t, d]) => `<li><span class="stack"><b>${t}</b><span class="muted">${d}</span></span></li>`).join('')}</ol>`;

const SETUP = [
  ['Narator Membuat Ruang', 'Narator menekan Buat Ruang Sebagai Narator, lalu membagikan kode 4 huruf atau tautannya.'],
  ['Pemain Masuk', 'Tiap pemain membuka web ini di HP-nya, mengisi kode dan nama, lalu menekan Siap.'],
  ['Narator Mengatur Ruang', 'Narator memilih level Rendah, Menengah, atau Atur Sendiri, lalu menekan Terapkan. Pengaturannya langsung muncul di HP pemain.'],
  ['Karakter Dibagikan', 'Tiap pemain diam-diam membaca karakternya di HP. Jangan tunjukkan ke siapa pun.'],
];

const FLOW = [
  ['Malam', 'Semua menutup mata. Narator membangunkan karakter satu per satu. Yang dipanggil membuka mata, membaca HP, lalu menunjuk targetnya dengan jari.'],
  ['Siang', 'Semua membuka mata. HP menampilkan siapa yang mati dan kubunya. Lalu semua berdebat, dan siapa pun boleh berbohong.'],
  ['Vote', 'Semua menunjuk 1 orang bersamaan. Yang paling banyak ditunjuk mati, dan kubunya dibuka. Seri berarti tidak ada yang mati.'],
  ['Arwah', 'Yang sudah mati tetap boleh bicara, tiap malam ikut memilih 1 orang untuk dikutuk lewat HP, dan punya 1 suara vote terakhir.'],
];

const TERMS = [
  ['Narator', '1 orang yang tidak ikut bermain. Dia memandu permainan dari HP-nya dan membangunkan karakter satu per satu.'],
  ['Bangun', 'Dipanggil narator di malam hari untuk memakai kekuatan. "Tidak bangun" berarti tidur sepanjang malam.'],
  ['Malam 1 Kubu Gelap', 'Semua anggota Gelap bangun bersama untuk saling kenal. Tetapi hanya Sang Gelap yang tahu dirinya Sang Gelap.'],
  ['Kutukan Arwah', 'Orang yang paling banyak dipilih arwah kehilangan kekuatannya malam itu. Sang Gelap kebal.'],
  ['Racun', 'Kiriman Peracun. Separuh kemungkinan, kekuatan korbannya gagal atau jawabannya terbalik sampai senja berikutnya. Korban tidak tahu.'],
  ['Malam Darah', 'Kadang dinyalakan supaya permainan seimbang. Sang Gelap sudah membunuh dan Penjaga Pintu sudah menjaga sejak malam 1.'],
  ['Kedok', 'Karakter Terang yang ada di daftar tetapi tidak dimainkan siapa pun. Sang Gelap memakainya untuk berbohong. Di Atur Sendiri, narator boleh memilih kedoknya.'],
];

document.querySelector('#guide').innerHTML = `
  <div class="head"><h1>Cara Bermain</h1><p class="muted">${MIN_PLAYERS} sampai ${MAX_PLAYERS} pemain dan 1 narator, duduk bersama. HP memandu permainan, sedangkan debat dan vote dilakukan langsung.</p></div>
  <section class="head"><h2 class="disp">Dua Kubu</h2>
    ${['terang', 'gelap'].map(t => `<div class="card"><h3 class="${t} disp">Kubu ${TEAMS[t].name}</h3><p class="lead">${TEAMS[t].who}</p><p class="muted"><b>${TEAMS[t].win}</b></p></div>`).join('')}
  </section>
  <section class="head"><h2 class="disp">Persiapan</h2>${rows(SETUP)}</section>
  <section class="head"><h2 class="disp">Alur Permainan</h2><p class="muted">Malam, siang, dan vote berulang sampai salah satu kubu menang.</p>${rows(FLOW)}</section>
  <section id="istilah" class="head"><h2 class="disp">Istilah</h2>
    <ul class="rows">${TERMS.map(([t, d]) => `<li><span class="stack"><b>${t}</b><span class="muted">${d}</span></span></li>`).join('')}</ul>
  </section>`;
document.getElementById(location.hash.slice(1))?.scrollIntoView();
