// Galeri semua layar. Datanya dari /api/debug (dimainkan dengan mesin game asli), gambarnya dari app.js yang sama dengan game.
import { snapshot } from './app.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = document.getElementById('debug'), nav = document.getElementById('nav');
const filter = { role: '', n: '', size: '' };

let data;
try {
  const res = await fetch('/api/debug');
  if (!res.ok) throw new Error(res.status);
  data = await res.json();
} catch (e) {
  main.innerHTML = `<p class="dbg-empty">Gagal memuat data layar (${esc(e.message)}). Muat ulang halaman ini.</p>`;
  throw e;
}

const who = s => (s.role === 'semua' ? 'semua orang' : s.role) + (s.n ? `, ${s.n} pemain` : '');
function card(s) {
  let out;
  try { out = snapshot(s.view, { ui: s.ui, online: s.online, home: s.home }); }
  catch (e) { out = { theme: 'night', html: `<p class="dbg-empty">Layar ini gagal digambar: ${esc(e.message)}</p>` }; console.error(s.id, e); }
  return `<figure class="shot" id="${s.id}" data-role="${s.role}" data-n="${s.n}">
    <figcaption><b>${s.id}</b>${esc(s.label)}<small>${who(s)}</small></figcaption>
    <div class="phone" data-theme="${out.theme}"><div class="scroll">${out.html}</div></div></figure>`;
}
main.innerHTML = data.groups.map(g => `<section class="dbg-sec" id="sec-${g.code}" data-group="${g.code}"><h2><b>${g.code}</b>${esc(g.title)}</h2>${g.note ? `<p>${esc(g.note)}</p>` : ''}
  <div class="dbg-grid">${data.screens.filter(s => s.group === g.code).map(card).join('')}</div></section>`).join('');

// Layar contoh tidak bisa diklik, supaya tidak ada yang mengira tombolnya berfungsi.
main.addEventListener('click', e => { if (e.target.closest('.phone')) e.preventDefault(); }, true);
main.addEventListener('submit', e => e.preventDefault(), true);

function apply() {
  document.body.classList.toggle('small', filter.size === 'small');
  const counts = {};
  for (const el of main.querySelectorAll('.shot')) {
    const okRole = !filter.role || el.dataset.role === filter.role || el.dataset.role === 'semua';
    const okN = !filter.n || el.dataset.n === filter.n || el.dataset.n === '0';
    el.hidden = !(okRole && okN);
    if (!el.hidden) { const g = el.closest('.dbg-sec').dataset.group; counts[g] = (counts[g] || 0) + 1; }
  }
  for (const sec of main.querySelectorAll('.dbg-sec')) sec.hidden = !counts[sec.dataset.group];
  nav.innerHTML = data.groups.filter(g => counts[g.code]).map(g => `<a href="#sec-${g.code}"><b>${g.code}</b>${esc(g.title)} <span>${counts[g.code]}</span></a>`).join('');
}
document.querySelector('.dbg-head').addEventListener('click', e => {
  const b = e.target.closest('.seg button');
  if (!b) return;
  const seg = b.parentElement;
  seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  filter[seg.dataset.f] = b.dataset.v;
  apply();
});
apply();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
