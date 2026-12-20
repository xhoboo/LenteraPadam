import { ROLES, STEPS, WAKES, POOLS, MIN_PLAYERS, MAX_PLAYERS, MANY, isEvil, countRoles, deckError, deckWarnings, fillRest, usualGelap, randomSetup, terangChance, decoyOptions } from './roles.js';
import { listen } from './live.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
// Halaman debug memakai fungsi gambar yang sama, tetapi tanpa sambungan ke server.
const DEBUG = !!document.body.dataset.debug;

// ---------- Sesi dan sambungan ----------
const KEY = 'lentera-padam';
// Tautan dengan &baru membuka pemain lain di browser yang sama, untuk mencoba sendirian.
const query = new URLSearchParams(location.search);
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || (query.has('baru') ? null : localStorage.getItem(KEY))); } catch { return null; } };
const keep = v => { for (const st of [sessionStorage, localStorage]) try { v ? st.setItem(KEY, JSON.stringify(v)) : st.removeItem(KEY); } catch { /* mode privat */ } };

const linkCode = (query.get('k') || '').toUpperCase().slice(0, 4);
let sess = DEBUG ? null : load();
if (sess && linkCode && sess.code !== linkCode) sess = null;
let V = null;          // keadaan terakhir dari server
let rev = 0, online = true;
const ui = { sheet: null, fresh: false, sel: [], selKey: '', who: null, sure: false, draft: null, code: linkCode, name: '' };

// Permintaan yang menggantung (sinyal HP buruk) dibatalkan, supaya tombol tidak terkunci selamanya.
const LIMIT = 15000;
async function post(path, data) {
  const mine = sess, stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMIT);
  let res, out;
  try {
    res = await fetch(path, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', ...(mine ? { Authorization: `Bearer ${mine.token}` } : {}) }, body: JSON.stringify({ code: mine?.code, ...data }) });
    out = await res.json().catch(() => ({}));
  } finally { clearTimeout(timer); }
  if (!res.ok) throw Object.assign(new Error(out.error || 'Server tidak menjawab.'), { status: res.status });
  return out;
}
const reason = e => (e.status ? e.message : 'Tidak ada sambungan. Coba lagi.');
// Satu perintah pada satu waktu, supaya ketukan ganda tidak melompati langkah.
let busy = false;
async function once(el, run) {
  if (busy) return;
  busy = true;
  el?.classList.add('busy');
  try { await run(); } catch (e) { toast(reason(e)); } finally { busy = false; el?.classList.remove('busy'); }
}
async function act(type, extra) {
  const mine = sess, out = await post('/api/act', { type, ...extra });
  if (mine === sess) accept(out);
}
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200); }

// Server tidak menyimpan sambungan. HP mengambil keadaan terbaru saat ada kabar dari Supabase,
// dan tetap mengecek berkala kalau-kalau kabarnya terlewat.
// Server tidak mengirim kabar untuk perubahan yang datang kurang dari PING_GAP (lib/api.js) sesudah kabar sebelumnya,
// jadi HP mengecek ulang dua kali sesudah tiap kabar. Yang kedua untuk perubahan yang lambat tersimpan.
const FOLLOW_UP = [900, 2500];
let live = null, liveOn = false, pollTimer, newsTimers = [], fetching = false, again = false, misses = 0;
const pause = () => {
  if (!online) return Math.min(1000 * 2 ** misses, 10000);
  if (!V?.live) return 1200;                 // server lokal tanpa Supabase
  if (!liveOn) return 3000;                  // Realtime belum tersambung
  return 25000;
};
const poll = () => { clearTimeout(pollTimer); if (sess) pollTimer = setTimeout(refresh, pause()); };
const stopNews = () => { newsTimers.forEach(clearTimeout); newsTimers = []; };
function news() { refresh(); stopNews(); newsTimers = FOLLOW_UP.map(ms => setTimeout(refresh, ms)); }

async function refresh() {
  if (!sess) return;
  if (fetching) { again = true; return; }
  fetching = true;
  const mine = sess;
  try {
    const out = await post('/api/state');
    if (mine === sess) { misses = 0; accept(out); }
  } catch (e) {
    if (mine === sess) {
      if (e.status === 404) gone('Ruang ini sudah ditutup.', true);
      else if (e.status === 401) gone('Kamu tidak lagi ada di ruang ini.');
      else { misses++; if (online) { online = false; render(); } }
    }
  }
  fetching = false;
  if (again) { again = false; refresh(); } else poll();
}
function accept(out) {
  if (out.view.phase === 'gone') return gone(V?.host ? 'Ruang ditutup.' : 'Kamu sudah keluar dari ruang.', V?.host);
  const back = !online;
  online = true;
  if (out.rev < rev) { if (back) render(); return; } // jawaban lama yang datang terlambat
  rev = out.rev;
  const text = JSON.stringify(out.view), same = text === shown;
  shown = text;
  if (out.live && !live) live = listen(out.live, news, up => { liveOn = up; poll(); });
  if (!same || back) receive({ ...out.view, live: !!out.live });
  if (!fetching) poll(); // sesudah aksi, jadwal cek berikutnya mengikuti keadaan baru
}
let shown = '';
function connect() {
  live?.close(); live = null; liveOn = false; rev = 0; misses = 0; shown = ''; online = true;
  stopNews(); clearTimeout(pollTimer);
  refresh();
}
// Dari localhost, tautan memakai alamat jaringan supaya bisa dibuka HP.
let origin = location.origin;
const roomUrl = () => `${origin}/?k=${V.code}`;
if (!DEBUG && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('/api/lan').then(r => r.json()).then(r => { if (r.origin) { origin = r.origin; render(); } }).catch(() => {});
// closed: ruangnya sudah tidak ada, jadi kodenya tidak perlu tersisa di halaman awal.
function gone(msg, closed) {
  if (closed) { ui.code = ''; history.replaceState(null, '', '/'); }
  sess = null; V = null; keep(null); live?.close(); live = null; clearTimeout(pollTimer); stopNews(); ui.sheet = null;
  lock?.release().catch(() => {}); lock = null; // di luar ruang, layar boleh mati lagi
  render(); if (msg) toast(msg);
}
function enter(r) { sess = { code: r.code, token: r.token }; keep(sess); history.replaceState(null, '', '/?k=' + r.code); V = null; render(); connect(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (sess) { live?.wake(); refresh(); } awake(); });
addEventListener('online', () => { if (sess) { live?.wake(); refresh(); } });
// Jaga layar tetap menyala selama di dalam ruang (hanya bisa di HTTPS).
let lock = null;
async function awake() { if (sess && !lock && navigator.wakeLock) try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; } }

let showTimer;
// Sesudah layar berganti, ketukan ke server diabaikan sebentar. Tombol utama layar berikutnya ada di tempat yang sama,
// jadi ketukan ganda pada Lanjut bisa melewati satu karakter tanpa sempat dipanggil.
const CALM = 450;
let calmUntil = 0;
function receive(v) {
  const before = ui.selKey;
  V = v;
  clearTimeout(showTimer);
  if (v.me?.showFor) showTimer = setTimeout(refresh, v.me.showFor + 150); // karakter yang dibuka narator tertutup lagi
  const key = `${v.phase}/${v.night}/${v.step?.k}/${v.step?.done}/${v.result?.revenge?.target}`;
  if (before !== key) { Object.assign(ui, { selKey: key, sel: [], sure: false, who: null, sheet: null }); calmUntil = Date.now() + CALM; render(); scrollTo(0, 0); } else render();
  awake(); // pemain tidak menekan apa pun selama permainan, jadi layarnya dijaga dari sini
}

// ---------- Potongan tampilan ----------
const P = id => V.players.find(p => p.id === id);
const nm = id => esc(P(id)?.name ?? '?');
const list = (ids, and = 'dan') => (ids.length > 2 ? `${ids.slice(0, -1).map(nm).join(', ')}, ${and} ${nm(ids.at(-1))}` : ids.map(nm).join(` ${and} `));
const lampSvg = '<svg aria-hidden="true"><use href="#lamp"/></svg>';
const tileSvg = '<svg aria-hidden="true"><use href="#lamp-s"/></svg>';
const head = (title, sub = '') => `<div class="head"><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>`;
const btn = (label, a, o = {}) => `<button class="btn ${o.alt ? 'alt' : ''}" data-act="${a}" ${o.id ? `data-id="${esc(o.id)}"` : ''} ${o.off ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${o.on}"` : ''}>${label}</button>`;
const team = r => `<span class="${ROLES[r].team}">${isEvil(r) ? 'Gelap' : 'Terang'}</span>`;

// o.pick: nama aksi kalau bisa ditekan. o.on: id terpilih. o.sub: keterangan per pemain.
// o.x: tidak bisa dipilih, jadi digambar bergaris saja. Yang sudah mati lenteranya padam.
function dock(ids, o = {}) {
  return `<div class="tiles" ${o.pick ? 'role="group"' : ''}>${ids.map(id => {
    const p = P(id), sub = o.sub ? o.sub(id) : !o.pick && !p.alive ? 'mati' : '';
    const cls = `tile ${p.alive ? '' : 'off'} ${!o.pick && (o.x || !p.alive) ? 'x' : ''} ${o.presence && !p.online ? 'away' : ''}`;
    const inner = `${tileSvg}<span class="tx"><span class="nm">${nm(id)}</span>${sub ? `<small>${sub}</small>` : ''}</span>`;
    return o.pick ? `<button class="${cls}" data-act="${o.pick}" data-id="${id}" aria-pressed="${(o.on || []).includes(id)}">${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  }).join('')}</div>`;
}
const everyone = (o = {}) => dock(V.players.map(p => p.id), o);

const teamName = t => `<span class="${t}">Kubu ${t === 'gelap' ? 'Gelap' : 'Terang'}</span>`;
const inTeam = t => `Dia berada di ${teamName(t)}.`;

// Yang bisa diklik di atas. Di bawahnya, supaya narator tidak kehilangan jejak: yang dilarang dan yang sudah mati.
function picker(s, action) {
  const need = s.count - ui.sel.length, me = s.actors[0], left = V.players.map(p => p.id).filter(id => id !== me && id !== s.banned && !s.targets.includes(id));
  const part = (title, ids, sub = '') => (ids.length ? `<div class="head"><h2>${title}</h2>${sub ? `<p class="muted">${sub}</p>` : ''}${dock(ids, { x: true, sub: () => '' })}</div>` : '');
  const body = dock(s.targets, { pick: 'sel', on: ui.sel, sub: id => (P(id).alive ? '' : 'mati semalam') })
    + part('Dijaga Malam Lalu', s.banned ? [s.banned] : [], 'Tidak boleh dijaga dua malam berturut-turut.')
    + part('Kubu Gelap', left.filter(id => P(id).alive), 'Tidak bisa dipilih.')
    + part('Sudah Mati', left.filter(id => !P(id).alive));
  return { body, foot: btn(need > 0 ? `Pilih ${need} Orang${need < s.count ? ' Lagi' : ''}` : `Pilih ${list(ui.sel, 'Dan')}`, action, { off: need > 0 }) };
}
// Kabar pagi yang harus diketahui semua orang, selain siapa yang mati.
function morning(a) {
  const out = [];
  if (a.muted) out.push(`<div class="panel"><h2>${nm(a.muted)} dibungkam</h2><p class="muted">Boleh bicara, tetapi tidak bisa vote hari ini.</p></div>`);
  if (a.saksi) out.push(`<div class="panel"><h2>Pesan Terakhir Saksi</h2><p>Sang Gelap <b>${a.saksi.yes ? 'ada' : 'tidak ada'}</b> di antara ${list(a.saksi.ids)}.</p></div>`);
  return out.join('');
}
// picks: siapa menunjuk siapa. totals (kalau ada) adalah hitungan resminya.
function votes(picks, totals, skip) {
  const by = {};
  Object.entries(picks).forEach(([a, t]) => (by[t] ||= []).push(a));
  if (totals) { Object.keys(totals).forEach(t => (by[t] ||= [])); if (skip) by.skip ||= []; }
  const size = t => (totals ? (t === 'skip' ? skip : totals[t]) : by[t].length);
  const rows = Object.keys(by).sort((a, b) => size(b) - size(a));
  return rows.length ? `<ul class="rows">${rows.map(t => `<li><span class="stack"><b>${t === 'skip' ? 'Lewati' : nm(t)}</b><span class="muted">${by[t].map(nm).join(', ')}</span></span><b class="end count">${size(t)}</b></li>`).join('')}</ul>` : '';
}
const nightDeath = a => (a.dead ? `Yang mati tadi malam adalah ${nm(a.dead)}. ${inTeam(a.team)}` : 'Tidak ada yang mati tadi malam.');
function voteDeath(r, wrap = head) {
  const v = r.revenge;
  return `${wrap(r.executed ? `${nm(r.executed)} mati. ${inTeam(r.team)}` : 'Tidak ada yang mati hari ini.')}${v ? `<div class="panel"><h2>${nm(v.by)} adalah Pendendam</h2><p>${v.target ? `Dia membawa ${nm(v.target)} ikut mati. ${nm(v.target)} berada di ${teamName(v.team)}.` : 'Dia sedang memilih 1 orang untuk ikut mati.'}</p></div>` : ''}`;
}
// Semua pemain dan karakternya. Hanya untuk narator, dan untuk semua orang setelah game selesai.
const cast = () => `<ul class="rows">${V.players.map(p => `<li><span class="stack"><b class="${p.alive ? '' : 'gone'}">${esc(p.name)}</b>${p.alive ? '' : '<span class="muted">mati</span>'}</span><span class="end">${ROLES[V.roles[p.id]].name}, ${team(V.roles[p.id])}</span></li>`).join('')}</ul>`;
function roster(deck) {
  const c = countRoles(deck), extra = deck.length - V.players.length;
  return `${['terang', 'gelap'].map(t => `<div class="head"><h2 class="${t}">${t === 'terang' ? 'Terang' : 'Gelap'}</h2><ul class="rows">${Object.keys(c).filter(r => ROLES[r].team === t).map(r => `<li><span class="stack"><b>${ROLES[r].name}${c[r] > 1 ? ` ×${c[r]}` : ''}</b><span class="muted">${ROLES[r].desc}</span></span></li>`).join('')}</ul></div>`).join('')}
  ${extra > 0 ? `<p class="muted">${extra} karakter Terang di daftar ini sebenarnya tidak dimainkan. Sang Gelap bisa memakainya untuk berbohong.</p>` : ''}`;
}
function ending() {
  const win = V.winner === 'terang', r = V.result;
  return `${head(win ? 'Terang Menang' : 'Gelap Menang', win ? 'Sang Gelap sudah mati. Satu per satu lentera menyala lagi.' : 'Lentera terakhir padam. Di dalam gelap, ada yang tertawa pelan.')}
  <p>${r ? (r.revenge?.target ? `${nm(r.executed)} mati karena vote, dan membawa ${nm(r.revenge.target)}.` : `${nm(r.executed)} mati karena vote.`) : nightDeath(V.announce)}</p>${cast()}`;
}
const allRoles = () => `${['terang', 'gelap'].map(t => `<div class="head"><h2 class="${t}">${t === 'terang' ? 'Terang' : 'Gelap'}</h2><ul class="rows">${Object.values(ROLES).filter(r => r.team === t).map(r => `<li><span class="stack"><b>${r.name}</b><span>${r.desc}</span><span class="muted">Bangun: ${r.wake.toLowerCase()}</span></span></li>`).join('')}</ul></div>`).join('')}<p class="muted">Tidak semua karakter dipakai di tiap game.</p>`;

// ---------- Layar ----------
function home() {
  return { body: `
    <div class="dock" aria-hidden="true">${[1, 1, 0, 1, 1].map(x => `<div class="lamp ${x ? '' : 'off'}">${lampSvg}</div>`).join('')}</div>
    <div class="head"><h1>Lentera Padam</h1><p class="muted">Permainan deduksi, menipu dan menuduh.</p></div>
    <div class="pair"><a class="btn alt" href="/cara-bermain">Cara Bermain</a><a class="btn alt" href="/karakter">Karakter Wiki</a></div>
    <form data-form="join">
      <label class="field"><span>Kode Ruang</span><input class="codein" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(ui.code)}" required></label>
      <label class="field"><span>Nama</span><input name="name" maxlength="12" autocomplete="off" value="${esc(ui.name)}" required></label>
      <button class="btn">Masuk</button>
    </form>
    ${btn('Buat Ruang Sebagai Narator', 'create', { alt: true })}
    <div style="text-align:center"><button class="link" data-act="sheet" data-id="brief">Karakter Singkat</button></div>`, cls: 'home', bare: true };
}
// Nama dan penjelasan satu kalimat tiap karakter: popup di halaman awal dan ruang tunggu pemain. Versi lengkapnya di /karakter.
const brief = () => `<ul class="rows brief">${Object.values(ROLES).sort((a, b) => (a.team === b.team ? 0 : a.team === 'terang' ? -1 : 1)).map(r => `<li><span class="stack"><b class="k-${r.team}">${r.name}</b><span class="muted">${r.brief}</span></span></li>`).join('')}</ul>`;

// Lenteranya digambar langsung (bukan <use>), supaya api dan kacanya bisa dianimasikan.
// "Sedang Menyalakan Lentera": huruf menyala satu per satu seperti api merambat di sumbu, lalu padam dan berasap,
// dan lentera di atasnya ikut menyala selagi semua huruf terang. Layar digambar ulang tiap ada kabar,
// jadi animasi dimulai dari detik yang sama dengan jam supaya tidak melompat ke awal.
const KINDLE_MS = 4200;
const kindle = () => {
  const t = 'Sedang Menyalakan Lentera';
  return `<div class="kindle" role="status" aria-label="${t}" style="--off:-${Date.now() % KINDLE_MS}ms">
    <svg class="k-lamp" viewBox="0 0 40 58" aria-hidden="true"><path class="l-hook" d="M20 0v8"/><path class="l-frame" d="M13 14c0-8 14-8 14 0"/><path class="l-cap" d="M10 14h20l3 6H7z"/><rect class="l-glass" x="9" y="20" width="22" height="26" rx="5"/><path class="l-flame" d="M20 25c5 6 6 9 6 12a6 6 0 0 1-12 0c0-3 1-6 6-12z"/><path class="l-cap" d="M7 46h26v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/></svg>
    <p class="k-text" aria-hidden="true">${t.split(' ').map((w, j, all) => `<span class="k-word">${[...w].map((c, i) => `<span style="--i:${all.slice(0, j).join(' ').length + (j ? 1 : 0) + i}">${c}</span>`).join('')}</span>`).join(' ')}</p></div>`;
};
// Pengaturan yang sudah diterapkan narator, di ruang tunggu pemain. Susunan atur sendiri ditampilkan bersama kedoknya,
// diurutkan seperti daftar karakter supaya kedok tidak bisa dibedakan dari yang dimainkan.
function applied(a) {
  if (!a) return `<div class="panel"><h2>Pengaturan Ruang</h2><p class="muted">Narator sedang mengatur ruang. Pengaturannya muncul di sini setelah diterapkan.</p></div>`;
  if (a.level !== 'custom') {
    const list = t => [...POOLS[a.level][t]].map(r => ROLES[r].name).join(', ');
    return `<div class="panel"><h2>Pengaturan Ruang: Level ${a.level === 'rendah' ? 'Rendah' : 'Menengah'}</h2><p>${ABOUT[a.level]}</p>
      <p class="muted">Karakter dan jumlah Gelap diacak saat dibagikan. Malam Darah bisa menyala, ditentukan saat itu juga.</p>
      <p class="muted"><span class="terang">Terang</span> bisa berisi: ${list('terang')}.</p><p class="muted"><span class="gelap">Gelap</span> bisa berisi: ${list('gelap')}.</p></div>`;
  }
  const c = a.custom, all = [...c.deck, ...c.decoys], k = countRoles(all);
  const group = t => Object.keys(ROLES).filter(r => k[r] && ROLES[r].team === t).map(r => ROLES[r].name + (k[r] > 1 ? ` ×${k[r]}` : '')).join(', ');
  const evil = [...c.deck].filter(isEvil).length;
  return `<div class="panel"><h2>Pengaturan Ruang: Atur Sendiri</h2>
    <p>${c.size} pemain: ${c.size - evil} Terang, ${evil} Gelap. Malam Darah ${c.bloodMoon ? '<b>menyala</b>' : 'mati'}.</p>
    <p class="muted"><span class="terang">Terang:</span> ${group('terang')}.</p><p class="muted"><span class="gelap">Gelap:</span> ${group('gelap')}.</p>
    ${c.decoys.length ? `<p class="muted">${c.decoys.length} karakter Terang di daftar ini tidak dimainkan siapa pun. Itulah kedok Sang Gelap.</p>` : ''}</div>`;
}
const names = deck => Object.entries(countRoles(deck)).map(([r, k]) => ROLES[r].name + (k > 1 ? ` ×${k}` : '')).join(', ');
// Yang bisa keluar di level acak, untuk ruang tunggu narator.
function pool(level, n) {
  const g = usualGelap(n, level), many = g.length > 1 ? `${g[0]} Sampai ${g.at(-1)}` : `${g[0]}`, list = t => [...POOLS[level][t]].map(r => ROLES[r].name).join(', ');
  return `<div class="panel"><h2>${n} Pemain, Biasanya ${many} Gelap</h2><p>Karakter, jumlah Gelap, dan Malam Darah diacak saat dibagikan, dengan peluang kedua kubu dibuat seimbang.</p>
    <p class="muted">Terang bisa berisi: ${list('terang')}.</p><p class="muted">Gelap bisa berisi: ${list('gelap')}.</p></div>`;
}
const ABOUT = { rendah: 'Semudah Werewolf. Cocok untuk yang baru pertama main.', menengah: 'Ada racun, Saksi, dan lebih banyak tipuan.' };
const levels = all => `<div class="seg">${[['rendah', 'Rendah'], ['menengah', 'Menengah'], ...(all ? [['custom', 'Atur Sendiri']] : [])].map(([l, t]) => `<button data-act="${l === 'custom' ? 'setup' : 'level'}" data-id="${l}" aria-pressed="${V.level === l}">${t}</button>`).join('')}</div>`;

const SKIP = {
  mati: ['Sudah Mati', 'Panggil saja seperti biasa, tunggu sebentar, lalu lanjut. Dengan begitu pemain lain tidak tahu karakter ini sudah mati.'],
  korban: ['Korban Malam Ini', 'Dia baru saja dibunuh Sang Gelap. Beri tahu dia dengan isyarat bahwa dia sudah mati. Kekuatannya tidak jalan, jadi tidak ada yang perlu diklik.'],
  kutuk: ['Dikutuk Arwah', 'Kekuatannya tidak jalan malam ini, dan HP-nya sudah memberi tahu dia. Tunggu sebentar, lalu lanjut.'],
};
const card = (title, text, warn) => `<div class="panel ${warn ? 'warn' : ''}"><h2>${title}</h2><p class="muted">${text}</p></div>`;
// Keadaan pemain yang sedang dibangunkan, supaya narator tidak perlu mengingatnya sendiri.
function marks(s, e) {
  const a = s.actors[0], r = V.roles[a], out = [];
  if (s.k === 'X' && e.cursed === a) out.push(card('Dikutuk Arwah, Tetapi Kebal', 'Sang Gelap tetap bisa membunuh.'));
  if (e.poisoned === a) {
    if ('TC'.includes(r)) out.push(card('Diracun, Tetapi Kebal', 'Kekuatannya tetap normal.'));
    else if (!e.poisonBad) out.push(card('Diracun, Tetapi Racunnya Gagal', 'Kekuatannya tetap normal malam ini.'));
    else out.push(card('Diracun, Racunnya Aktif', r === 'P' ? 'Penjagaannya tidak berlaku malam ini. Tetap klik seperti biasa.' : r === 'J' ? 'Beri tahu jawaban kebalikan dari daftar di bawah.' : 'DJS'.includes(r) ? 'Jawabannya otomatis dibalik. Tetap klik seperti biasa.' : 'Racun tidak memengaruhi kekuatan ini.', true));
  }
  return out.join('');
}
// Jawaban Pemburu Jejak tidak tampil di HP-nya. Narator menyampaikannya langsung.
// Pemburu Jejak bangun paling akhir, jadi semua yang bangun malam ini sudah dipanggil.
// Daftarnya sama dengan yang dipakai server untuk menjawab: pemain hidup yang karakternya bangun mulai malam 2.
function tracks(s) {
  const me = s.actors[0], up = V.players.filter(p => p.alive && p.id !== me && WAKES.includes(V.roles[p.id]));
  return `<div class="panel"><h2>Yang Bangun Malam Ini</h2>
    ${up.length ? `<ul class="rows">${up.map(p => `<li><b>${esc(p.name)}</b><span class="end">${ROLES[V.roles[p.id]].name}</span></li>`).join('')}</ul><p class="muted">Selain mereka, semua tidur.</p>` : '<p class="muted">Tidak ada. Semua yang lain tidur.</p>'}</div>`;
}
// Hasil kutukan dari pilihan arwah sejauh ini. Seri berarti tidak ada yang kena.
function curse(s) {
  const c = {};
  Object.values(s.picks).forEach(t => { c[t] = (c[t] || 0) + 1; });
  if (!Object.keys(c).length) return '';
  const m = Math.max(...Object.values(c)), top = Object.keys(c).filter(t => c[t] === m), all = Object.keys(s.picks).length === s.actors.length ? '' : 'Sementara: ';
  if (top.length > 1) return card(`${all ? 'Sementara: s' : 'S'}eri, tidak ada yang dikutuk`, 'Semua pemain yang masih hidup tetap bisa memakai kekuatannya malam ini.');
  return card(`${all}${nm(top[0])} dikutuk`, V.roles[top[0]] === 'X' ? 'Dia Sang Gelap, jadi kebal. Kekuatannya tetap jalan.' : 'Kekuatannya tidak jalan malam ini sampai siang berakhir.', true);
}
function hostView() {
  const n = V.players.length, s = V.step, e = V.effects || {};
  switch (V.phase) {
    case 'lobby': {
      const mine = V.level === 'custom' && V.custom, want = mine ? mine.size : MIN_PLAYERS, ok = mine ? n === want : n >= want;
      const ready = V.players.filter(p => p.ready).length;
      const about = mine ? `Kamu yang menentukan karakternya. Ruang ini untuk ${want} pemain.` : ABOUT[V.level];
      const top = `<div class="head"><p class="muted">Kode Ruang</p><p class="code">${V.code}</p><p class="url">${esc(roomUrl().replace(/^https?:\/\//, ''))}</p><div><button class="link" data-act="share">Bagikan Tautan</button></div></div>
        ${n ? `<div class="head"><h2>${ready} dari ${n} pemain siap</h2>${everyone({ presence: true, pick: 'sel', on: ui.sel, sub: id => (P(id).ready ? 'siap' : 'belum') })}</div>${P(ui.sel[0]) ? btn(`Keluarkan ${nm(ui.sel[0])}`, 'kick', { alt: true, id: ui.sel[0] }) : ''}` : '<p class="muted">Belum ada pemain. Bagikan kodenya, dan lentera mereka akan menyala di sini.</p>'}`;
      // Pemain baru melihat pengaturan setelah narator menekan Terapkan. Selama belum diterapkan, karakter belum bisa dibagikan.
      const apply = V.fresh ? `${btn('Sudah Diterapkan', 'apply', { alt: true, off: true })}<p class="muted">Pengaturan ini sudah terlihat di HP pemain.</p>`
        : `${btn('Terapkan', 'apply')}<p class="${V.applied ? 'caution' : 'muted'}">${V.applied ? 'Pengaturan berubah. Pemain masih melihat pengaturan yang lama.' : 'Pemain belum melihat pengaturan apa pun.'}</p>`;
      return { title: 'Ruang Tunggu', back: 'Kembali', nav: false,
        body: `${top}
        <div class="head"><h2>Karakter</h2>${levels(true)}<p class="muted">${about}</p></div>
        ${mine ? `<div class="panel"><h2>${want} Pemain${mine.bloodMoon ? ', Malam Darah' : ''}</h2><p>${names(mine.deck)}</p>${mine.decoys.length ? `<p class="muted">Kedok: ${mine.decoys.map(r => ROLES[r].name).join(' dan ')}</p>` : ''}<div><button class="link" data-act="setup">Ubah Susunan</button></div></div>` : POOLS[V.level] && n >= MIN_PLAYERS ? pool(V.level, n) : ''}
        <div class="head">${apply}</div>`,
        foot: btn(!V.fresh ? 'Terapkan Dulu' : ok ? 'Bagikan Karakter' : `Butuh ${want - n} Pemain Lagi`, 'deal', { off: !ok || !V.fresh }) };
    }
    case 'roles': return { title: 'Persiapan',
      body: `${head('Karakter Sudah Dibagikan', 'Semua pemain sedang membaca layarnya. Mulai kalau semuanya sudah paham.')}${V.bloodMoon ? card('Malam Darah', 'Sang Gelap sudah membunuh sejak malam 1, dan Penjaga Pintu sudah menjaga.') : ''}${cast()}
      <div><button class="link" data-act="redeal">Acak Ulang Karakter</button></div>`,
      foot: btn('Mulai Malam Pertama', 'night') };
    case 'night': {
      const gelap = s.k === 'gelap' ? `<ul class="rows">${s.actors.map(id => `<li><b>${nm(id)}</b><span class="end">${ROLES[V.roles[id]].name}</span></li>`).join('')}</ul>` : `<p class="who">${list(s.actors)}</p>`;
      const g = V.progress, prog = g ? `<div class="prog"><div class="ticks" aria-hidden="true">${Array.from({ length: g.of }, (_, i) => `<i class="${i < g.at ? 'd' : ''}"></i>`).join('')}</div><p class="muted">Langkah ${g.at} dari ${g.of}</p></div>` : '';
      let body = `${prog}<div class="call"><h1>${STEPS[s.k].title}</h1>${gelap}</div>`, foot = btn(V.last ? 'Mulai Sesi Siang' : 'Lanjut', 'next');
      if (s.k !== 'arwah' && e.cursed && s.type !== 'skip') body += `<p class="muted">Dikutuk arwah malam ini: ${nm(e.cursed)}.</p>`;
      if (s.type === 'skip') body += card(...SKIP[s.why]);
      else if (s.type === 'ghosts') body += `<div class="head"><h2>${Object.keys(s.picks).length} dari ${s.actors.length} arwah sudah memilih di HP-nya</h2>${votes(s.picks)}</div>${curse(s)}`;
      else if (s.type !== 'info') {
        // Jawaban Pemburu Jejak tidak ditampilkan. Narator membacanya sendiri dari daftar yang bangun.
        if (s.done && s.k === 'J') body += `<div class="panel"><p class="muted">Memilih ${list(s.picked)}</p></div>`;
        body += marks(s, e);
        if (s.k === 'J') body += tracks(s);
        if (s.done) { if (s.k !== 'J') body += `<div class="panel"><p class="muted">Memilih ${list(s.picked)}</p>${s.answer ? `<p class="answer">${esc(s.answer)}</p>` : ''}${s.detail ? `<p>${esc(s.detail)}</p>` : ''}</div>`; }
        else { const p = picker(s, 'pick'); body += `<div class="head"><h2>${s.type === 'narrator' ? STEPS.C.ask : `Klik ${s.count} orang yang dia tunjuk`}</h2></div>${p.body}`; foot = p.foot; }
      }
      return { title: `Malam ${V.night}`, body, foot };
    }
    case 'day': return { title: `Siang ${V.night}`, body: `${head(nightDeath(V.announce))}${morning(V.announce)}<div class="head"><h2>Semua Pemain</h2>${cast()}</div>`, foot: btn('Mulai Sesi Vote', 'openVote') };
    case 'vote': {
      const L = V.players.find(p => p.alive && V.roles[p.id] === 'L')?.id, notes = [], { ghosts, used } = V.vote;
      if (L && e.muted !== L && e.cursed !== L && !(e.poisoned === L && e.poisonBad)) notes.push(`Suara ${nm(L)} dihitung 2, karena dia Lurah.`);
      if (e.slandered && P(e.slandered).alive) notes.push(`Tambah 1 suara untuk ${nm(e.slandered)}, karena difitnah.`);
      if (e.muted && P(e.muted).alive) notes.push(`${nm(e.muted)} tidak boleh vote, karena dibungkam.`);
      return { title: `Vote ${V.night}`, body: `${head('Siapa yang paling banyak ditunjuk?', 'Klik namanya. Kalau seri, tidak ada yang mati.')}
        ${notes.length ? `<div class="panel"><h2>Untuk Hitunganmu Saja</h2>${notes.map(t => `<p>${t}</p>`).join('')}</div>` : ''}
        ${dock(alive(), { pick: 'sel', on: ui.sel })}
        ${ghosts.length ? `<div class="head"><h2>Suara Terakhir Arwah</h2><p class="muted">Klik arwah yang ikut vote hari ini. Setelah itu suaranya habis.</p>${dock(ghosts, { pick: 'spend', on: used, sub: id => (used.includes(id) ? 'dipakai' : 'belum') })}</div>` : ''}`,
        foot: btn(ui.sel.length ? `${nm(ui.sel[0])} Mati` : 'Pilih 1 Nama', 'execute', { off: !ui.sel.length }) + btn('Tidak Ada Yang Mati', 'nobody', { alt: true }) };
    }
    case 'result': {
      const r = V.result, wait = r.revenge && !r.revenge.target;
      return { title: `Vote ${V.night}`, body: `${voteDeath(r)}${wait ? `<h2>Klik orang yang dia pilih</h2>${dock(alive(), { pick: 'sel', on: ui.sel })}` : '<p class="muted">Semua pemain melihat ini di HP-nya. Setelah itu, minta mereka menutup mata.</p>'}`,
        foot: wait ? btn(ui.sel.length ? `${nm(ui.sel[0])} Ikut Mati` : 'Pilih 1 Orang', 'revenge', { off: !ui.sel.length }) : btn(`Mulai Malam ${V.night + 1}`, 'night') };
    }
    case 'end': return { title: 'Selesai', body: ending(), foot: btn('Main Lagi', 'lobby') };
  }
}
const alive = () => V.players.filter(p => p.alive).map(p => p.id);

// ---------- Layar pemain: hanya menampilkan. Semua kendali ada di narator. ----------
const hush = (text, sub = '') => `<div class="hush"><p class="big">${text}</p>${sub ? `<p class="muted">${sub}</p>` : ''}</div>`;
function rolePage(r, decoys) {
  const R = ROLES[r], row = (h, t) => `<div class="head"><h2>${h}</h2><p>${t}</p></div>`;
  return `<div class="head"><p class="muted">Kamu adalah</p><h1 class="role-name">${R.name}</h1><p>${teamName(R.team)}</p></div>
    ${row('Kekuatanmu', R.desc)}
    ${decoys?.length ? `<div class="panel"><h2>Kedokmu</h2><p>Karakter Terang ini tidak dimainkan siapa pun, jadi kamu aman mengaku sebagai salah satunya.</p>${decoys.map(d => `<p><b>${ROLES[d].name}.</b> <span class="muted">${ROLES[d].desc}</span></p>`).join('')}</div>` : ''}`;
}
function wakeView(s) {
  const step = STEPS[s.k], title = `<div class="head"><p class="muted">Bangunlah</p><h1>${step.title}</h1></div>`, wake = t => `<div class="wake">${t}</div>`;
  if (s.type === 'info') return wake(`${title}<div class="panel">${s.lines.map(t => `<p class="say">${esc(t)}</p>`).join('')}</div>`);
  if (s.type === 'skip' && s.why === 'korban') return hush('Lihat narator');
  if (s.type === 'skip') return s.why === 'kutuk' ? hush('Kamu dikutuk oleh para arwah, kamu tidak bisa menggunakan kekuatanmu.') : hush('Tidurlah');
  if (s.type === 'ghosts') return `${head('Siapa yang kamu kutuk?', 'Pilihanmu rahasia. Yang paling banyak dipilih tidak bisa memakai kekuatannya malam ini. Kalau seri, tidak ada yang kena.')}${dock(s.targets, { pick: 'curse', on: [s.mine] })}`;
  if (s.done && s.k === 'J') return hush('Lihat narator');
  if (s.done) return s.answer ? wake(`${title}<div class="panel">${s.picked.length ? `<p class="muted">${list(s.picked)}</p>` : ''}<p class="answer">${esc(s.answer)}</p></div><p class="muted">Ingat baik-baik, lalu tidurlah lagi.</p>`) : hush('Tidurlah lagi', `Pilihanmu: ${list(s.picked)}.`);
  if (s.type === 'narrator') return wake(`${title}<p>Tunggu, narator sedang memilihkan 1 teman yang pasti Terang untukmu.</p>`);
  return wake(`${title}<p class="answer">${step.act}</p>${step.hint ? `<p class="muted">${step.hint}</p>` : ''}${s.banned ? `<p>Tidak boleh ${nm(s.banned)}, karena kamu menjaganya malam lalu.</p>` : ''}${s.immune ? '<p>Arwah mengutukmu, tetapi kamu kebal.</p>' : ''}`);
}
function playerView() {
  const me = V.me, s = V.step, bare = true;
  if (me.showFor && !s && V.phase !== 'roles') return { bare, body: rolePage(me.role, me.decoys) };
  switch (V.phase) {
    case 'lobby': return { title: `Ruang ${V.code}`, back: 'Keluar', nav: false,
      body: `${kindle()}${applied(V.applied)}
        ${head(`Halo, ${nm(me.id)}`, `${V.players.length}${V.size ? ` dari ${V.size}` : ''} pemain sudah masuk.`)}${everyone({ presence: true, sub: id => (P(id).ready ? 'siap' : '') })}
        <div class="head"><h2>Karakter Singkat</h2><p class="muted">Sambil menunggu, kenali dulu karakternya. Tidak semua karakter dipakai di tiap game.</p><div class="scrollbox" tabindex="0" aria-label="Karakter Singkat">${brief()}</div></div>`,
      foot: P(me.id).ready ? btn('Siap. Menunggu Narator', 'ready', { alt: true, on: true }) : btn('Siap', 'ready') };
    case 'roles': return { bare, body: rolePage(me.role, me.decoys) };
    case 'night': return { bare, body: s ? wakeView(s) : hush('Tidurlah') };
    case 'day': return { bare, body: `${head(nightDeath(V.announce))}${morning(V.announce)}<h2>Karakter Di Permainan Ini</h2>${roster(V.roster)}` };
    case 'vote': return { bare, body: hush('Vote') };
    case 'result': return { bare, body: voteDeath(V.result, hush) };
    case 'end': return { bare, body: ending() };
  }
}
// ---------- Lembar ----------
const sheets = {
  exit: () => ['Tutup ruang ini?', `<p>${V.players.length} pemain akan kembali ke halaman awal, dan kode ${V.code} tidak bisa dipakai lagi.</p>${btn('Tutup Ruang', 'shut')}${btn('Batal', 'close', { alt: true })}`],
  setup: () => {
    const d = ui.draft;
    d.size = Math.max(d.size, least()); // ada pemain baru masuk selagi mengatur
    const deck = draftDeck(), bad = deckError(deck, d.size), evil = [...deck].filter(isEvil).length;
    const group = t => `<div class="head"><h2 class="${t}">${t === 'terang' ? `Terang, ${deck.length - evil}` : `Gelap, ${evil}`}</h2><ul class="rows">${Object.keys(ROLES).filter(r => ROLES[r].team === t).map(roleRow).join('')}</ul></div>`;
    const options = decoyOptions(deck), want = Math.min(2, options.length);
    d.decoys = d.decoys.filter(r => options.includes(r)); // karakter yang baru dipakai tidak bisa jadi kedok
    return ['Atur Sendiri', `<div class="head"><h2>Jumlah Pemain</h2>${chips('size', d.size, least())}</div>
      <div class="head"><h2>Isi Acak Yang Seimbang</h2><div class="pair">${btn('Rendah', 'fill', { alt: true, id: 'rendah' })}${btn('Menengah', 'fill', { alt: true, id: 'menengah' })}</div></div>
      ${group('gelap')}${group('terang')}
      <div class="head"><h2>Malam Darah</h2><ul class="rows"><li><button class="role" data-act="blood" role="switch" aria-checked="${d.blood}"><span class="lamp ${d.blood ? '' : 'off'}">${lampSvg}</span><span class="stack"><b>${d.blood ? 'Menyala' : 'Mati'}</b><span class="muted">Sang Gelap sudah bisa membunuh sejak malam 1, dan Penjaga Pintu sudah bisa menjaga.</span></span></button></li></ul></div>
      <div class="head"><h2>Kedok</h2><p class="muted">${want ? `Pilih ${want} karakter Terang yang tidak dimainkan. Sang Gelap boleh mengaku sebagai salah satunya, dan pemain melihatnya di daftar karakter. Yang tidak dipilih diacak.` : 'Semua karakter Terang sudah dipakai, jadi tidak ada kedok.'}</p>
        <ul class="rows">${options.map(r => `<li><button class="role" data-act="decoy" data-id="${r}" role="switch" aria-checked="${d.decoys.includes(r)}"><span class="lamp ${d.decoys.includes(r) ? '' : 'off'}">${lampSvg}</span><span class="stack"><b>${ROLES[r].name}</b><span class="muted">${ROLES[r].brief}</span></span></button></li>`).join('')}</ul></div>`,
    `<p class="tally"><b class="count">${deck.length} dari ${d.size} karakter</b><span><span class="terang">${deck.length - evil} Terang</span>, <span class="gelap">${evil} Gelap</span></span></p>
      ${bad ? '' : `<p class="muted">Perkiraan peluang Terang menang: ${Math.round(terangChance(deck, d.blood) * 100)}%</p>${deckWarnings(deck, d.blood).map(w => `<p class="caution">${w}</p>`).join('')}`}${rest(deck, d.size)}${btn(bad || 'Pakai Susunan Ini', 'saveSetup', { off: !!bad })}`];
  },
  log: () => ['Catatan', `<ul class="rows">${[...V.log].reverse().map(l => `<li><span class="stack"><span class="muted">${l.day ? 'Siang' : 'Malam'} ${l.night}</span><span>${esc(l.text)}</span></span></li>`).join('') || '<li class="muted">Belum ada kejadian.</li>'}</ul>`],
  people: () => {
    const e = V.effects || {}, tags = id => [!P(id).alive && 'mati', V.ghostVotes?.includes(id) && 'punya 1 suara', e.cursed === id && 'dikutuk', e.poisoned === id && `diracun (racun ${e.poisonBad ? 'aktif' : 'gagal'})`, e.muted === id && 'dibungkam', e.slandered === id && 'difitnah', e.guard === id && 'dijaga', e.saksi === id && 'Saksi bangun malam nanti', !P(id).online && 'terputus'].filter(Boolean).join(', ');
    return ['Pemain', `<p class="muted">Ada yang lupa karakternya? Klik namanya.</p><ul class="rows">${V.players.map(p => `<li class="person"><button data-act="who" data-id="${p.id}" aria-expanded="${ui.who === p.id}"><span class="stack"><b>${esc(p.name)}</b>${tags(p.id) ? `<span class="muted">${tags(p.id)}</span>` : ''}</span><span class="end">${ROLES[V.roles[p.id]].name}, ${team(V.roles[p.id])}</span></button>${ui.who === p.id ? btn(`Tampilkan di HP ${esc(p.name)} (15 detik)`, 'show', { alt: true, id: p.id }) : ''}</li>`).join('')}</ul>
    ${V.decoys.length ? `<p class="muted">Kedok Sang Gelap: ${V.decoys.map(r => ROLES[r].name).join(' dan ')}.</p>` : ''}
    ${ui.sure ? `<div class="panel warn"><h2>Akhiri game ini?</h2><p>Semua kembali ke ruang tunggu dan game ini hilang.</p>${btn('Akhiri Game', 'lobby', { alt: true })}</div>` : '<div><button class="link danger" data-act="sure">Akhiri Game</button></div>'}`];
  },
  roles: () => ['Semua Karakter', allRoles()],
  brief: () => ['Karakter Singkat', brief()],
};
// ---------- Atur karakter sendiri ----------
const chips = (action, now, min) => `<div class="chips">${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map(k => `<button data-act="${action}" data-id="${k}" aria-pressed="${k === now}" ${k < min ? 'disabled' : ''}>${k}</button>`).join('')}</div>`;
const least = () => Math.max(MIN_PLAYERS, V.players.length);
const draftDeck = () => Object.keys(ROLES).map(r => r.repeat(ui.draft.c[r] || 0)).join('');
// Mengisi dengan susunan acak yang seimbang. Selama belum diubah, susunannya ikut diacak ulang saat jumlah pemain diganti.
const drawn = () => draftDeck() + ui.draft.blood;
function fill(level) { const s = randomSetup(ui.draft.size, level); ui.draft.c = countRoles(s.deck); ui.draft.blood = s.bloodMoon; ui.draft.from = level; ui.draft.made = drawn(); }
// Tombol untuk mengisi kursi kosong dengan Antek dan Warga, lengkap dengan jumlahnya supaya narator tahu yang ditambahkan.
function rest(deck, size) {
  const { antek, warga } = fillRest(deck, size);
  if (!antek && !warga) return '';
  return btn(`Isi Sisanya: ${[antek && `${antek} Antek`, warga && `${warga} Warga`].filter(Boolean).join(' dan ')}`, 'fillRest', { alt: true });
}
function roleRow(r) {
  const k = ui.draft.c[r] || 0, R = ROLES[r], lamp = `<span class="lamp ${k ? '' : 'off'}">${lampSvg}</span>`;
  const text = `<span class="stack"><b>${R.name}${r === 'K' ? ' ×2' : ''}</b><span class="muted">${R.desc}</span></span>`;
  if (MANY.includes(r)) return `<li class="role">${lamp}${text}<span class="step"><button data-act="role" data-id="${r}-" aria-label="Kurangi ${R.name}" ${k ? '' : 'disabled'}>−</button><b class="count" aria-live="polite">${k}</b><button data-act="role" data-id="${r}+" aria-label="Tambah ${R.name}">+</button></span></li>`;
  if (r === 'X') return `<li class="role">${lamp}${text}<span class="muted">Wajib</span></li>`;
  return `<li><button class="role" data-act="role" data-id="${r}" role="switch" aria-checked="${!!k}">${lamp}${text}</button></li>`;
}

function sheetHtml() {
  if (!ui.sheet) return '';
  const [title, body, foot] = sheets[ui.sheet]();
  return `<div class="veil ${ui.fresh ? 'fresh' : ''}" data-act="close"><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2>${ui.sheet === 'exit' ? '' : '<button class="link" data-act="close" data-key="close">Tutup</button>'}</header><div class="body">${body}</div>${foot ? `<div class="bar">${foot}</div>` : ''}</section></div>`;
}

// ---------- Gambar ulang ----------
const backBtn = t => `<button class="back" data-act="back"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M8.5 1.5 2 8l6.5 6.5"/></svg>${t}</button>`;
// Isi layar untuk keadaan sekarang. Dipisah dari render() supaya halaman debug bisa memakainya.
function markup() {
  let v;
  if (!sess) v = home();
  else if (!V) v = { body: kindle(), bare: true, cls: 'loading' };
  else if (V.phase === 'pending') v = { title: `Ruang ${V.code}`, back: 'Keluar', nav: false, body: head('Menunggu Izin Narator', 'Minta narator mengizinkanmu masuk kembali.') };
  else v = V.host ? hostView() : playerView();

  const theme = V && ['day', 'vote', 'result'].includes(V.phase) ? 'day' : 'night';
  const phase = v.bare && V && !V.host && { roles: 'Persiapan', night: `Malam ${V.night}`, day: `Siang ${V.night}`, vote: `Siang ${V.night}`, result: `Siang ${V.night}`, end: 'Selesai' }[V.phase];

  const claims = (V?.host && V.claims || []).map(id => `<div class="panel warn"><h2>${nm(id)} ingin masuk kembali</h2><p class="muted">Pastikan memang dia orangnya. HP lamanya akan terputus.</p>${btn('Izinkan', 'claimYes', { id })}${btn('Tolak', 'claimNo', { id, alt: true })}</div>`).join('');
  const nav = !V?.host || v.nav === false ? '' : `<nav class="nav">${[['people', 'Pemain'], ['log', 'Catatan'], ['roles', 'Karakter']].map(([k, t]) => `<button data-act="sheet" data-id="${k}">${t}</button>`).join('')}</nav>`;
  const html = `<div class="screen" ${ui.sheet ? 'inert' : ''}>
    ${v.bare ? '' : `<div class="top">${v.back ? backBtn(v.back) : ''}<b>${v.title}</b><span>${online ? (V.host ? (V.phase === 'lobby' ? 'Narator' : `Narator, ${V.code}`) : V.me ? nm(V.me.id) : '') : 'Menyambung ulang'}</span></div>`}
    <main class="main ${v.cls || ''}">${phase ? `<p class="phase">${phase}</p>` : ''}${claims}${v.body}${v.bare && V && !online ? '<p class="muted">Menyambung ulang</p>' : ''}</main>
    ${v.foot || nav ? `<div class="foot">${v.foot || ''}${nav}</div>` : ''}</div>${sheetHtml()}`;
  return { html, theme };
}
// Halaman debug: gambar satu keadaan tanpa mengubah apa pun di halaman ini.
export function snapshot(view, o = {}) {
  const was = { V, online, sess, ui: { ...ui } };
  V = view; online = o.online ?? true; sess = o.home ? null : { code: view?.code };
  Object.assign(ui, { sheet: null, fresh: false, sel: [], who: null, sure: false, draft: null, code: '', name: '' }, o.ui);
  try { return markup(); } finally { ({ V, online, sess } = was); Object.assign(ui, was.ui); }
}
function render() {
  const act0 = document.activeElement, focus = act0?.dataset?.act ? [act0.dataset.act, act0.dataset.id || ''] : null;
  const scroll = $('.sheet')?.scrollTop || 0;
  const { html, theme } = markup();
  document.body.dataset.theme = theme;
  $('meta[name=theme-color]').content = theme === 'day' ? '#1c1c1e' : '#000000';
  app.innerHTML = html;

  if ($('.sheet')) $('.sheet').scrollTop = scroll;
  if (ui.fresh && ui.sheet) $('[data-key=close]')?.focus({ preventScroll: true });
  else if (focus) [...app.querySelectorAll(`[data-act="${focus[0]}"]`)].find(e => (e.dataset.id || '') === focus[1])?.focus({ preventScroll: true });
  ui.fresh = false;
}

// ---------- Aksi ----------
const on = {
  sheet: id => { ui.sheet = id; ui.fresh = true; ui.sure = false; ui.who = null; render(); },
  close: () => { ui.sheet = null; render(); },
  sure: () => { ui.sure = true; render(); },
  sel: id => {
    const max = V.step?.count || 1;
    ui.sel = ui.sel.includes(id) ? ui.sel.filter(x => x !== id) : [...ui.sel, id].slice(-max);
    render();
  },
  create: async () => enter(await post('/api/create')),
  who: id => { ui.who = ui.who === id ? null : id; render(); },
  show: async id => { await act('show', { id }); ui.sheet = null; render(); toast(`Karakter ${P(id).name} sedang tampil di HP-nya.`); },
  // Narator menutup ruang (ditanya dulu kalau ada isinya). Pemain cukup keluar.
  back: () => {
    if (V.phase === 'pending') return gone('Kamu sudah keluar dari ruang.');
    if (!V.host) return act('leave');
    if (V.players.length) return on.sheet('exit');
    return act('close');
  },
  shut: () => act('close'),
  setup: () => {
    const size = Math.max(V.custom?.size || 0, least(), V.custom ? 0 : V.players.length || 8);
    ui.draft = { size, c: {}, blood: false, decoys: [] };
    if (V.custom) { ui.draft.c = countRoles(V.custom.deck); ui.draft.blood = V.custom.bloodMoon; ui.draft.decoys = [...(V.custom.decoys || [])]; } else fill(V.level === 'menengah' ? 'menengah' : 'rendah');
    on.sheet('setup');
  },
  size: id => {
    // Selama masih persis hasil acak, susunannya ikut jumlah pemain. Kalau sudah diubah, dibiarkan.
    const same = ui.draft.made === drawn() && ui.draft.from;
    ui.draft.size = Number(id);
    if (same) fill(same);
    render();
  },
  fill: id => { fill(id); render(); },
  blood: () => { ui.draft.blood = !ui.draft.blood; render(); },
  // Paling banyak 2 kedok. Memilih yang ketiga melepas yang paling lama dipilih.
  decoy: id => { const d = ui.draft; d.decoys = d.decoys.includes(id) ? d.decoys.filter(r => r !== id) : [...d.decoys, id].slice(-2); render(); },
  fillRest: () => { const c = ui.draft.c, { antek, warga } = fillRest(draftDeck(), ui.draft.size); c.A = (c.A || 0) + antek; c.W = (c.W || 0) + warga; render(); },
  role: id => {
    const c = ui.draft.c, k = id[0];
    c[k] = id[1] ? Math.max(0, (c[k] || 0) + (id[1] === '+' ? 1 : -1)) : c[k] ? 0 : k === 'K' ? 2 : 1;
    render();
  },
  saveSetup: async () => { const d = ui.draft; await act('custom', { size: d.size, deck: draftDeck(), bloodMoon: d.blood, decoys: d.decoys }); ui.sheet = null; render(); },
  share: async () => {
    const url = roomUrl();
    try { if (navigator.share) await navigator.share({ title: 'Lentera Padam', text: `Masuk ke ruang ${V.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Tautan disalin.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  level: id => act('level', { level: id }),
  redeal: () => act('deal', { again: true }),
  next: () => act('next', { at: V.progress?.at ?? null }),
  kick: id => act('kick', { id }),
  pick: () => act('pick', { ids: ui.sel }),
  curse: id => act('curse', { id }),
  spend: id => act('spend', { id }),
  execute: () => act('execute', { id: ui.sel[0] }),
  nobody: () => act('execute', { id: null }),
  revenge: () => act('revenge', { id: ui.sel[0] }),
  claimYes: id => act('claim', { id, ok: true }),
  claimNo: id => act('claim', { id, ok: false }),
};
if (!DEBUG) {
const LOCAL = new Set(['sheet', 'close', 'who', 'sure', 'sel', 'share', 'setup', 'size', 'fill', 'blood', 'decoy', 'role', 'fillRest']); // tidak menghubungi server
app.addEventListener('click', e => {
  awake();
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || !el.dataset.act) return;
  if (el.classList.contains('veil') && e.target !== el) return;
  const a = el.dataset.act;
  const run = on[a] || (() => act(a));
  if (LOCAL.has(a)) run(el.dataset.id);
  else if (Date.now() >= calmUntil) once(el, () => run(el.dataset.id));
});
app.addEventListener('input', e => { if (e.target.name in ui) ui[e.target.name] = e.target.value; });
app.addEventListener('submit', e => {
  e.preventDefault();
  once(e.submitter, async () => enter(await post('/api/join', { code: ui.code, name: ui.name })));
});
addEventListener('keydown', e => { if (e.key === 'Escape' && ui.sheet) on.close(); });

render();
connect();
}
