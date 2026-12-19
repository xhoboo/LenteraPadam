// Halaman /karakter: semua karakter dengan bahasa sederhana. Isinya diambil dari roles.js, jadi selalu sama dengan aturan game.
import { ROLES, TEAMS, POOLS } from './roles.js';

const level = k => (POOLS.rendah.terang.includes(k) || POOLS.rendah.gelap.includes(k) ? 'Semua level' : 'Level menengah');
const roles = t => Object.entries(ROLES).filter(([, r]) => r.team === t);

const card = ([k, r]) => `<article class="card">
  <h3 class="disp">${r.name}${k === 'K' ? ' <span class="muted">(selalu berdua)</span>' : ''}</h3>
  <p class="tags"><span>Bangun: ${r.wake.toLowerCase()}</span><span>${level(k)}</span></p>
  <p class="lead">${r.brief}</p>
  <p class="muted"><b>Kalau kamu memegangnya:</b> ${r.tip}</p>
</article>`;

const team = t => `<section id="${t}" class="head">
  <h2 class="${t} disp">Kubu ${TEAMS[t].name}</h2>
  <p class="muted">${TEAMS[t].who} <b>${TEAMS[t].win}</b></p>
  ${roles(t).map(card).join('')}
</section>`;

const TERMS = [
  ['Narator', '1 orang yang tidak ikut bermain. Dia memandu permainan dari HP-nya dan membangunkan karakter satu per satu.'],
  ['Malam', 'Semua menutup mata. Yang dipanggil narator membuka mata, membaca HP, lalu menunjuk targetnya dengan jari.'],
  ['Bangun', 'Dipanggil narator di malam hari untuk memakai kekuatan. "Tidak bangun" berarti tidur sepanjang malam.'],
  ['Malam 1 kubu Gelap', 'Semua anggota Gelap bangun bersama untuk saling kenal. Tetapi hanya Sang Kelam yang tahu dirinya Sang Kelam.'],
  ['Siang', 'Semua membuka mata, melihat siapa yang mati dan kubunya, lalu berdebat. Siapa pun boleh berbohong.'],
  ['Vote', 'Semua menunjuk 1 orang bersamaan. Yang paling banyak ditunjuk mati, dan kubunya dibuka. Seri berarti tidak ada yang mati.'],
  ['Arwah', 'Pemain yang sudah mati. Masih boleh bicara, tiap malam ikut memilih 1 orang untuk dikutuk lewat HP, dan punya 1 suara vote terakhir.'],
  ['Kutukan arwah', 'Orang yang paling banyak dipilih arwah kehilangan kekuatannya malam itu. Sang Kelam kebal.'],
  ['Racun', 'Kiriman Peracun. Separuh kemungkinan, kekuatan korbannya gagal atau jawabannya terbalik sampai senja berikutnya. Korban tidak tahu.'],
  ['Malam Merah', 'Kadang dinyalakan supaya permainan seimbang. Sang Kelam sudah membunuh dan Penjaga Pintu sudah menjaga sejak malam 1.'],
  ['Kedok', 'Karakter Terang yang ada di daftar tetapi tidak dimainkan siapa pun. Sang Kelam memakainya untuk berbohong.'],
];

document.querySelector('#guide').innerHTML = `
  <div class="head"><h1>Kenali semua karakter</h1><p class="muted">Bacaan singkat sebelum main. Tidak semua karakter dipakai di tiap game: narator yang menentukan, atau diacak sesuai level.</p></div>
  <nav class="seg" aria-label="Lompat ke">${['terang', 'gelap'].map(t => `<a href="#${t}">${TEAMS[t].name} (${roles(t).length})</a>`).join('')}<a href="#istilah">Istilah</a></nav>
  ${team('terang')}
  ${team('gelap')}
  <section id="istilah" class="head"><h2 class="disp">Istilah</h2>
    <ul class="rows">${TERMS.map(([t, d]) => `<li><span class="stack"><b>${t}</b><span class="muted">${d}</span></span></li>`).join('')}</ul>
  </section>`;
// Tautan dari halaman awal bisa langsung menunjuk ke satu bagian.
document.getElementById(location.hash.slice(1))?.scrollIntoView();
