// Halaman /karakter (Karakter Wiki): semua karakter dengan bahasa sederhana. Isinya diambil dari roles.js, jadi selalu sama dengan aturan game.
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

document.querySelector('#guide').innerHTML = `
  <div class="head"><h1>Karakter Wiki</h1><p class="muted">Penjelasan lengkap tiap karakter. Tidak semua karakter dipakai di tiap game: narator yang menentukan, atau diacak sesuai level.</p></div>
  <nav class="seg" aria-label="Lompat ke">${['terang', 'gelap'].map(t => `<a href="#${t}">${TEAMS[t].name} (${roles(t).length})</a>`).join('')}</nav>
  ${team('terang')}
  ${team('gelap')}`;
// Tautan dari halaman awal bisa langsung menunjuk ke satu bagian.
document.getElementById(location.hash.slice(1))?.scrollIntoView();
