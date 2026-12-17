import { ROLES, STEPS, SETUPS, BLOOD_MOON, MIN_PLAYERS, MAX_PLAYERS, MANY, isEvil, countRoles, deckError, deckWarnings } from './roles.js';
import { listen } from './live.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

// ---------- Sesi dan sambungan ----------
const KEY = 'lentera-padam';
// Tautan dengan &baru membuka pemain lain di browser yang sama, untuk mencoba sendirian.
const query = new URLSearchParams(location.search);
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || (query.has('baru') ? null : localStorage.getItem(KEY))); } catch { return null; } };
const keep = v => { for (const st of [sessionStorage, localStorage]) try { v ? st.setItem(KEY, JSON.stringify(v)) : st.removeItem(KEY); } catch { /* mode privat */ } };

const linkCode = (query.get('k') || '').toUpperCase().slice(0, 4);
let sess = load();
if (sess && linkCode && sess.code !== linkCode) sess = null;
let V = null;          // keadaan terakhir dari server
let rev = 0, online = true;
const ui = { sheet: null, fresh: false, sel: [], selKey: '', who: null, sure: false, draft: null, code: linkCode, name: '' };

async function post(path, data) {
  const mine = sess;
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(mine ? { Authorization: `Bearer ${mine.token}` } : {}) }, body: JSON.stringify({ code: mine?.code, ...data }) });
  const out = await res.json().catch(() => ({}));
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
const FOLLOW_UP = 900; // harus lebih lama dari PING_GAP di lib/api.js
let live = null, liveOn = false, pollTimer, newsTimer, fetching = false, again = false, misses = 0;
const pause = () => {
  if (!online) return Math.min(1000 * 2 ** misses, 10000);
  if (V?.practice) return V.busy ? Math.min(Math.max(V.busy, 100), 3000) + 60 : 25000; // latihan: tanya tepat saat bot siap bergerak
  if (!V?.live) return 1200;                 // server lokal tanpa Supabase
  if (!liveOn) return 3000;                  // Realtime belum tersambung
  return 25000;
};
const poll = () => { clearTimeout(pollTimer); if (sess) pollTimer = setTimeout(refresh, pause()); };
function news() { refresh(); clearTimeout(newsTimer); newsTimer = setTimeout(refresh, FOLLOW_UP); }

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
  if (out.view.phase === 'gone') return gone(V?.practice ? 'Latihan selesai.' : V?.host ? 'Ruang ditutup.' : 'Kamu sudah keluar dari ruang.', V?.host || !!V?.practice);
  const back = !online;
  online = true;
  if (out.rev < rev) return;                 // jawaban lama yang datang terlambat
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
  clearTimeout(newsTimer); clearTimeout(pollTimer);
  refresh();
}
// Dari localhost, tautan memakai alamat jaringan supaya bisa dibuka HP.
let origin = location.origin;
const roomUrl = () => `${origin}/?k=${V.code}`;
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('/api/lan').then(r => r.json()).then(r => { if (r.origin) { origin = r.origin; render(); } }).catch(() => {});
// closed: ruangnya sudah tidak ada, jadi kodenya tidak perlu tersisa di halaman awal.
function gone(msg, closed) { if (closed) { ui.code = ''; history.replaceState(null, '', '/'); } sess = null; V = null; keep(null); live?.close(); live = null; clearTimeout(pollTimer); clearTimeout(newsTimer); ui.sheet = null; render(); if (msg) toast(msg); }
function enter(r) { sess = { code: r.code, token: r.token }; keep(sess); history.replaceState(null, '', '/?k=' + r.code); V = null; render(); connect(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (sess) { live?.wake(); refresh(); } awake(); });
addEventListener('online', () => { if (sess) { live?.wake(); refresh(); } });
// Jaga layar tetap menyala selama di dalam ruang (hanya bisa di HTTPS).
let lock = null;
async function awake() { if (sess && !lock && navigator.wakeLock) try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; } }

let showTimer;
function receive(v) {
  const before = ui.selKey;
  V = v;
  clearTimeout(showTimer);
  if (v.me?.showFor) showTimer = setTimeout(refresh, v.me.showFor + 150); // karakter yang dibuka narator tertutup lagi
  const key = `${v.phase}/${v.night}/${v.step?.k}/${v.step?.done}/${v.result?.revenge?.target}`;
  if (before !== key) { Object.assign(ui, { selKey: key, sel: [], sure: false, who: null, sheet: null }); render(); scrollTo(0, 0); } else render();
  awake(); // pemain tidak menekan apa pun selama permainan, jadi layarnya dijaga dari sini
}

// ---------- Potongan tampilan ----------
const P = id => V.players.find(p => p.id === id);
const nm = id => esc(P(id)?.name ?? '?');
const list = ids => (ids.length > 2 ? `${ids.slice(0, -1).map(nm).join(', ')}, dan ${nm(ids.at(-1))}` : ids.map(nm).join(' dan '));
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
    + part('Dijaga malam lalu', s.banned ? [s.banned] : [], 'Tidak boleh dijaga dua malam berturut-turut.')
    + part('Kubu Gelap', left.filter(id => P(id).alive), 'Tidak bisa dipilih.')
    + part('Sudah mati', left.filter(id => !P(id).alive));
  return { body, foot: btn(need > 0 ? `Pilih ${need} orang${need < s.count ? ' lagi' : ''}` : `Pilih ${list(ui.sel)}`, action, { off: need > 0 }) };
}
// Kabar pagi yang harus diketahui semua orang, selain siapa yang mati.
function morning(a) {
  const out = [];
  if (a.muted) out.push(`<div class="panel"><h2>${nm(a.muted)} dibungkam</h2><p class="muted">Boleh bicara, tetapi tidak bisa vote hari ini.</p></div>`);
  if (a.saksi) out.push(`<div class="panel"><h2>Pesan terakhir Saksi</h2><p>Sang Kelam <b>${a.saksi.yes ? 'ada' : 'tidak ada'}</b> di antara ${list(a.saksi.ids)}.</p></div>`);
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
  ${extra > 0 ? `<p class="muted">${extra} karakter Terang di daftar ini sebenarnya tidak dimainkan. Sang Kelam bisa memakainya untuk berbohong.</p>` : ''}`;
}
function ending() {
  const win = V.winner === 'terang', r = V.result;
  return `${head(win ? 'Terang menang' : 'Gelap menang', win ? 'Sang Kelam sudah mati. Satu per satu lentera menyala lagi.' : 'Lentera terakhir padam. Di dalam gelap, ada yang tertawa pelan.')}
  <p>${r ? (r.revenge?.target ? `${nm(r.executed)} mati karena vote, dan membawa ${nm(r.revenge.target)}.` : `${nm(r.executed)} mati karena vote.`) : nightDeath(V.announce)}</p>${cast()}`;
}
const allRoles = () => `${['terang', 'gelap'].map(t => `<div class="head"><h2 class="${t}">${t === 'terang' ? 'Terang' : 'Gelap'}</h2><ul class="rows">${Object.values(ROLES).filter(r => r.team === t).map(r => `<li><span class="stack"><b>${r.name}</b><span>${r.desc}</span><span class="muted">Bangun: ${r.wake.toLowerCase()}</span></span></li>`).join('')}</ul></div>`).join('')}<p class="muted">Tidak semua karakter dipakai di tiap game.</p>`;

// ---------- Layar ----------
function home() {
  return { body: `
    <div class="dock" aria-hidden="true">${[1, 1, 0, 1, 1].map(x => `<div class="lamp ${x ? '' : 'off'}">${lampSvg}</div>`).join('')}</div>
    <div class="head"><h1>Lentera Padam</h1><p class="muted">Salah satu dari kalian sudah bukan orang yang kalian kenal. 5 sampai 12 pemain, 1 narator.</p></div>
    <form data-form="join">
      <label class="field"><span>Kode ruang</span><input class="codein" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(ui.code)}" required></label>
      <label class="field"><span>Namamu</span><input name="name" maxlength="12" autocomplete="off" value="${esc(ui.name)}" required></label>
      <button class="btn">Masuk</button>
    </form>
    ${btn('Buat ruang sebagai narator', 'create', { alt: true })}
    <div class="head"><h2>Latihan sendirian dengan bot</h2><div class="pair">${btn('Jadi pemain', 'practice', { alt: true, id: 'player' })}${btn('Jadi narator', 'practice', { alt: true, id: 'narrator' })}</div>
    <div style="text-align:center"><button class="link" data-act="sheet" data-id="rules">Cara main</button></div></div>`, cls: 'home', bare: true };
}
const names = deck => Object.entries(countRoles(deck)).map(([r, k]) => ROLES[r].name + (k > 1 ? ` ×${k}` : '')).join(', ');
const levels = all => `<div class="seg">${[['rendah', 'Rendah'], ['menengah', 'Menengah'], ...(all ? [['custom', 'Atur sendiri']] : [])].map(([l, t]) => `<button data-act="${l === 'custom' ? 'setup' : 'level'}" data-id="${l}" aria-pressed="${V.level === l}">${t}</button>`).join('')}</div>`;

const SKIP = {
  mati: ['Sudah mati', 'Panggil saja seperti biasa, tunggu sebentar, lalu lanjut. Dengan begitu pemain lain tidak tahu karakter ini sudah mati.'],
  kutuk: ['Dikutuk arwah', 'Kekuatannya tidak jalan malam ini, dan HP-nya sudah memberi tahu dia. Tunggu sebentar, lalu lanjut.'],
};
const card = (title, text, warn) => `<div class="panel ${warn ? 'warn' : ''}"><h2>${title}</h2><p class="muted">${text}</p></div>`;
// Keadaan pemain yang sedang dibangunkan, supaya narator tidak perlu mengingatnya sendiri.
function marks(s, e) {
  const a = s.actors[0], r = V.roles[a], out = [];
  if (s.victim) out.push(card('Korban malam ini', 'Dia baru saja dibunuh, jadi kekuatannya tidak berguna. Tetap klik siapa yang dia tunjuk. HP-nya menampilkan hasil seperti biasa, jadi dia belum sadar.', true));
  if (s.k === 'X' && e.cursed === a) out.push(card('Dikutuk arwah, tetapi kebal', 'Sang Kelam tetap bisa membunuh.'));
  if (e.poisoned === a) {
    if ('TC'.includes(r)) out.push(card('Diracun, tetapi kebal', 'Kekuatannya tetap normal.'));
    else if (!e.poisonBad) out.push(card('Diracun, tetapi racunnya gagal', 'Kekuatannya tetap normal malam ini.'));
    else out.push(card('Diracun, racunnya aktif', r === 'P' ? 'Penjagaannya tidak berlaku malam ini. Tetap klik seperti biasa.' : 'DJS'.includes(r) ? 'Jawabannya otomatis dibalik. Tetap klik seperti biasa.' : 'Racun tidak memengaruhi kekuatan ini.', true));
  }
  return out.join('');
}
// Hasil kutukan dari pilihan arwah sejauh ini. Seri berarti tidak ada yang kena.
function curse(s) {
  const c = {};
  Object.values(s.picks).forEach(t => { c[t] = (c[t] || 0) + 1; });
  if (!Object.keys(c).length) return '';
  const m = Math.max(...Object.values(c)), top = Object.keys(c).filter(t => c[t] === m), all = Object.keys(s.picks).length === s.actors.length ? '' : 'Sementara: ';
  if (top.length > 1) return card(`${all ? 'Sementara: s' : 'S'}eri, tidak ada yang dikutuk`, 'Semua pemain yang masih hidup tetap bisa memakai kekuatannya malam ini.');
  return card(`${all}${nm(top[0])} dikutuk`, V.roles[top[0]] === 'X' ? 'Dia Sang Kelam, jadi kebal. Kekuatannya tetap jalan.' : 'Kekuatannya tidak jalan malam ini sampai siang berakhir.', true);
}
function hostView() {
  const n = V.players.length, s = V.step, e = V.effects || {};
  switch (V.phase) {
    case 'lobby': {
      const mine = V.level === 'custom' && V.custom, want = mine ? mine.size : MIN_PLAYERS, ok = mine ? n === want : n >= want;
      const deck = mine ? mine.deck : SETUPS[V.level][n], red = mine ? mine.bloodMoon : BLOOD_MOON.includes(n), ready = V.players.filter(p => p.ready).length;
      const about = mine ? `Kamu yang menentukan karakternya. Ruang ini untuk ${want} pemain.` : V.level === 'rendah' ? 'Semudah Werewolf. Cocok untuk yang baru pertama main.' : 'Ada racun, Saksi, dan lebih banyak tipuan.';
      const top = V.practice
        ? `${head('Latihan jadi narator', 'Semua pemain di sini bot. Mereka menunjuk sendiri, kamu yang memandu.')}${everyone()}${mine ? '' : `<div class="head"><h2>Jumlah bot</h2>${chips('bots', n, MIN_PLAYERS)}</div>`}`
        : `<div class="head"><p class="muted">Kode ruang</p><p class="code">${V.code}</p><p class="url">${esc(roomUrl().replace(/^https?:\/\//, ''))}</p><div><button class="link" data-act="share">Bagikan tautan</button></div></div>
        ${n ? `<div class="head"><h2>${ready} dari ${n} pemain siap</h2>${everyone({ presence: true, pick: 'sel', on: ui.sel, sub: id => (P(id).ready ? 'siap' : 'belum') })}</div>${P(ui.sel[0]) ? btn(`Keluarkan ${nm(ui.sel[0])}`, 'kick', { alt: true, id: ui.sel[0] }) : ''}` : '<p class="muted">Belum ada pemain. Bagikan kodenya, dan lentera mereka akan menyala di sini.</p>'}`;
      return { title: 'Ruang tunggu', back: 'Kembali', nav: false,
        body: `${top}
        <div class="head"><h2>Karakter</h2>${levels(true)}<p class="muted">${about}</p></div>
        ${deck ? `<div class="panel"><h2>${mine ? want : n} pemain${red ? ', Malam Merah' : ''}</h2><p>${names(deck)}</p>${mine ? '<div><button class="link" data-act="setup">Ubah susunan</button></div>' : ''}</div>` : ''}`,
        foot: btn(ok ? 'Bagikan karakter' : `Butuh ${want - n} pemain lagi`, 'deal', { off: !ok }) };
    }
    case 'roles': return { title: 'Persiapan',
      body: `${head('Karakter sudah dibagikan', 'Semua pemain sedang membaca layarnya. Mulai kalau semuanya sudah paham.')}${cast()}
      <div><button class="link" data-act="deal">Acak ulang karakter</button></div>`,
      foot: btn('Mulai malam pertama', 'night') };
    case 'night': {
      const gelap = s.k === 'gelap' ? `<ul class="rows">${s.actors.map(id => `<li><b>${nm(id)}</b><span class="end">${ROLES[V.roles[id]].name}</span></li>`).join('')}</ul>` : `<p class="who">${list(s.actors)}</p>`;
      const g = V.progress, prog = g ? `<div class="prog"><div class="ticks" aria-hidden="true">${Array.from({ length: g.of }, (_, i) => `<i class="${i < g.at ? 'd' : ''}"></i>`).join('')}</div><p class="muted">Langkah ${g.at} dari ${g.of}</p></div>` : '';
      let body = `${prog}<div class="call"><h1>${STEPS[s.k].title}</h1>${gelap}</div>`, foot = btn(V.last ? 'Mulai sesi siang' : 'Lanjut', 'next');
      if (s.k !== 'arwah' && e.cursed && s.type !== 'skip') body += `<p class="muted">Dikutuk arwah malam ini: ${nm(e.cursed)}.</p>`;
      if (s.type === 'skip') body += card(...SKIP[s.why]);
      else if (s.type === 'ghosts') body += `<div class="head"><h2>${Object.keys(s.picks).length} dari ${s.actors.length} arwah sudah memilih di HP-nya</h2>${votes(s.picks)}</div>${curse(s)}`;
      else if (s.type !== 'info') {
        body += marks(s, e);
        if (s.done) body += `<div class="panel"><p class="muted">Memilih ${list(s.picked)}</p>${s.answer ? `<p class="answer">${esc(s.answer)}</p>` : ''}${s.detail ? `<p>${esc(s.detail)}</p>` : ''}</div>`;
        else { const p = picker(s, 'pick'); body += `<div class="head"><h2>${s.type === 'narrator' ? STEPS.C.ask : `Klik ${s.count} orang yang dia tunjuk`}</h2></div>${p.body}`; foot = p.foot; }
      }
      return { title: `Malam ${V.night}`, body, foot };
    }
    case 'day': return { title: `Siang ${V.night}`, body: `${head(nightDeath(V.announce))}${morning(V.announce)}<div class="head"><h2>Semua pemain</h2>${cast()}</div>`, foot: btn('Mulai sesi vote', 'openVote') };
    case 'vote': {
      const L = V.players.find(p => p.alive && V.roles[p.id] === 'L')?.id, notes = [], { ghosts, used } = V.vote;
      if (L && e.muted !== L && e.cursed !== L && !(e.poisoned === L && e.poisonBad)) notes.push(`Suara ${nm(L)} dihitung 2, karena dia Lurah.`);
      if (e.slandered && P(e.slandered).alive) notes.push(`Tambah 1 suara untuk ${nm(e.slandered)}, karena difitnah.`);
      if (e.muted && P(e.muted).alive) notes.push(`${nm(e.muted)} tidak boleh vote, karena dibungkam.`);
      return { title: `Vote ${V.night}`, body: `${head('Siapa yang paling banyak ditunjuk?', 'Klik namanya. Kalau seri, tidak ada yang mati.')}
        ${notes.length ? `<div class="panel"><h2>Untuk hitunganmu saja</h2>${notes.map(t => `<p>${t}</p>`).join('')}</div>` : ''}
        ${dock(alive(), { pick: 'sel', on: ui.sel })}
        ${ghosts.length ? `<div class="head"><h2>Suara terakhir arwah</h2><p class="muted">Klik arwah yang ikut vote hari ini. Setelah itu suaranya habis.</p>${dock(ghosts, { pick: 'spend', on: used, sub: id => (used.includes(id) ? 'dipakai' : 'belum') })}</div>` : ''}`,
        foot: btn(ui.sel.length ? `${nm(ui.sel[0])} mati` : 'Pilih 1 nama', 'execute', { off: !ui.sel.length }) + btn('Tidak ada yang mati', 'nobody', { alt: true }) };
    }
    case 'result': {
      const r = V.result, wait = r.revenge && !r.revenge.target;
      return { title: `Vote ${V.night}`, body: `${voteDeath(r)}${wait ? `<h2>Klik orang yang dia pilih</h2>${dock(alive(), { pick: 'sel', on: ui.sel })}` : '<p class="muted">Semua pemain melihat ini di HP-nya. Setelah itu, minta mereka menutup mata.</p>'}`,
        foot: wait ? btn(ui.sel.length ? `${nm(ui.sel[0])} ikut mati` : 'Pilih 1 orang', 'revenge', { off: !ui.sel.length }) : btn(`Mulai malam ${V.night + 1}`, 'night') };
    }
    case 'end': return { title: 'Selesai', body: ending(), foot: btn('Main lagi', 'lobby') + (V.practice ? btn('Selesai latihan', 'shut', { alt: true }) : '') };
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
  if (s.type === 'skip') return s.why === 'kutuk' ? hush('Kamu dikutuk oleh para arwah, kamu tidak bisa menggunakan kekuatanmu.') : hush('Tidurlah');
  if (s.type === 'ghosts') return `${head('Siapa yang kamu kutuk?', 'Pilihanmu rahasia. Yang paling banyak dipilih tidak bisa memakai kekuatannya malam ini. Kalau seri, tidak ada yang kena.')}${dock(s.targets, { pick: 'curse', on: [s.mine] })}`;
  if (s.done) return s.answer ? wake(`${title}<div class="panel">${s.picked.length ? `<p class="muted">${list(s.picked)}</p>` : ''}<p class="answer">${esc(s.answer)}</p></div><p class="muted">Ingat baik-baik, lalu tidurlah lagi.</p>`) : hush('Tidurlah lagi', `Pilihanmu: ${list(s.picked)}.`);
  if (s.type === 'narrator') return wake(`${title}<p>Tunggu, narator sedang memilihkan 1 teman yang pasti Terang untukmu.</p>`);
  return wake(`${title}<p class="answer">${step.act}</p>${step.hint ? `<p class="muted">${step.hint}</p>` : ''}${s.banned ? `<p>Tidak boleh ${nm(s.banned)}, karena kamu menjaganya malam lalu.</p>` : ''}${s.immune ? '<p>Arwah mengutukmu, tetapi kamu kebal.</p>' : ''}`);
}
function playerView() {
  const me = V.me, s = V.step, bare = true;
  if (me.showFor && !s && V.phase !== 'roles') return { bare, body: rolePage(me.role, me.decoys) };
  switch (V.phase) {
    case 'lobby': return { title: `Ruang ${V.code}`, back: 'Keluar', nav: false,
      body: `${head(`Halo, ${nm(me.id)}`, `${V.players.length}${V.size ? ` dari ${V.size}` : ''} pemain sudah masuk. Sambil menunggu narator, kenali dulu karakternya.`)}${everyone({ presence: true, sub: id => (P(id).ready ? 'siap' : '') })}${allRoles()}`,
      foot: P(me.id).ready ? btn('Siap. Menunggu narator', 'ready', { alt: true, on: true }) : btn('Siap', 'ready') };
    case 'roles': return { bare, body: rolePage(me.role, me.decoys) };
    case 'night': return { bare, body: s ? wakeView(s) : hush('Tidurlah') };
    case 'day': return { bare, body: `${head(nightDeath(V.announce))}${morning(V.announce)}<h2>Karakter di permainan ini</h2>${roster(V.roster)}` };
    case 'vote': return { bare, body: hush('Vote') };
    case 'result': return { bare, body: voteDeath(V.result, V.practice ? head : hush) };
    case 'end': return { bare, body: ending() };
  }
}
// Latihan jadi pemain: layarnya sama persis, ditambah kotak petunjuk dan tombol pengganti narator di bawah.
function practiceView() {
  const me = V.me, s = V.step, go = t => btn(t, 'go');
  if (V.phase === 'lobby') {
    const n = V.players.length, deck = SETUPS[V.level][n], want = deck.includes(V.want) ? V.want : '';
    return { title: 'Latihan', back: 'Kembali', nav: false, body: `${head('Latihan jadi pemain', 'Pemain lain dan naratornya bot. Layarmu sama seperti di game asli.')}
      <div class="head"><h2>Jumlah pemain</h2>${chips('bots', n, MIN_PLAYERS)}</div><div class="head"><h2>Level</h2>${levels(false)}</div>
      <div class="head"><h2>Karaktermu</h2><div class="wrap">${['', ...Object.keys(countRoles(deck))].map(r => `<button data-act="want" data-id="${r || '-'}" aria-pressed="${r === want}">${r ? ROLES[r].name : 'Acak'}</button>`).join('')}</div></div>`, foot: go('Mulai latihan') };
  }
  const titles = { roles: 'Karaktermu', night: `Malam ${V.night}`, day: `Siang ${V.night}`, end: 'Selesai' };
  const out = { ...playerView(), bare: false, nav: false, title: titles[V.phase] || `Vote ${V.night}` };
  const tip = (t, foot = '') => Object.assign(out, { foot: `<p class="tip">${t}</p>${foot}` });
  const choose = (ids, count, label, action, t, more = '') => {
    const need = count - ui.sel.length;
    if (V.phase === 'vote') out.body = `<h1>Vote</h1>`;
    out.body += dock(ids, { pick: 'sel', on: ui.sel, sub: id => (P(id).alive ? '' : 'mati') });
    return tip(t, btn(need > 0 ? `Pilih ${need} orang` : `${label} ${list(ui.sel)}`, action, { off: need > 0 }) + more);
  };
  switch (V.phase) {
    case 'roles': return tip('Di game asli tidak ada tombol. Narator menunggu semua orang selesai membaca.', go('Aku sudah paham'));
    case 'night':
      if (!s) return tip(`<b>Narator:</b> “${STEPS[V.voice].say}”`);
      if (s.type === 'ghosts') return s.mine ? tip('Pilihanmu masih bisa diganti sampai narator lanjut.', go('Lanjut')) : tip('Arwah memilih sendiri di HP-nya. Klik satu nama.');
      if (s.type === 'pick' && !s.done) return choose(s.targets, s.count, 'Tunjuk', 'point', 'Di game asli kamu menunjuk dengan jari, dan narator yang mengklik.');
      if (s.type === 'narrator' && !s.done) return tip(`<b>Narator:</b> “${STEPS.C.say}”`);
      return tip('Di game asli, layar ini tertutup saat narator lanjut.', go('Tidur lagi'));
    case 'day': return tip('Di game asli, sekarang waktunya berdebat sebelum narator membuka vote.', go('Lanjut ke vote'));
    case 'vote': return me.canVote
      ? choose(alive().filter(id => id !== me.id), 1, 'Tunjuk', 'voteSel', me.alive ? 'Di game asli kamu menunjuk dengan tangan, dan narator yang menghitung.' : 'Kamu arwah dengan 1 suara terakhir. Pakai sekarang, atau simpan.', btn(me.alive ? 'Lewati' : 'Simpan suaraku', 'voteSkip', { alt: true }))
      : tip(me.alive ? 'Kamu dibungkam, jadi tidak bisa vote hari ini.' : 'Suara terakhirmu sudah terpakai.', btn('Lihat hasilnya', 'voteSkip'));
    case 'result': {
      const r = V.result, wait = r.revenge && !r.revenge.target;
      if (wait && r.revenge.by === me.id) return choose(alive(), 1, 'Bawa', 'revenge', 'Kamu Pendendam. Pilih 1 orang untuk ikut mati.');
      if (V.tally) out.body += `<div class="head"><h2>Hitungan suara</h2>${votes(V.tally.picks, V.tally.totals, V.tally.skip)}</div>`;
      return wait ? tip('Tunggu pilihan Pendendam.') : tip('Di game asli, narator yang memulai malam berikutnya.', go('Lanjut ke malam'));
    }
    case 'end': return Object.assign(out, { foot: btn('Main lagi', 'lobby') + btn('Selesai latihan', 'shut', { alt: true }) });
  }
  return out;
}

// ---------- Lembar ----------
const sheets = {
  exit: () => (V.practice ? ['Selesai latihan?', `<p>Game latihan ini akan dihapus.</p>${btn('Selesai latihan', 'shut')}${btn('Batal', 'close', { alt: true })}`]
    : ['Tutup ruang ini?', `<p>${V.players.length} pemain akan kembali ke halaman awal, dan kode ${V.code} tidak bisa dipakai lagi.</p>${btn('Tutup ruang', 'shut')}${btn('Batal', 'close', { alt: true })}`]),
  setup: () => {
    const d = ui.draft;
    d.size = Math.max(d.size, least()); // ada pemain baru masuk selagi mengatur
    const deck = draftDeck(), bad = deckError(deck, d.size), evil = [...deck].filter(isEvil).length;
    const group = t => `<div class="head"><h2 class="${t}">${t === 'terang' ? `Terang, ${deck.length - evil}` : `Gelap, ${evil}`}</h2><ul class="rows">${Object.keys(ROLES).filter(r => ROLES[r].team === t).map(roleRow).join('')}</ul></div>`;
    return ['Atur sendiri', `<div class="head"><h2>Jumlah pemain</h2>${chips('size', d.size, least())}</div>
      <div class="head"><h2>Isi dengan contoh</h2><div class="pair">${btn('Rendah', 'fill', { alt: true, id: 'rendah' })}${btn('Menengah', 'fill', { alt: true, id: 'menengah' })}</div></div>
      ${group('gelap')}${group('terang')}
      <div class="head"><h2>Malam Merah</h2><ul class="rows"><li><button class="role" data-act="blood" role="switch" aria-checked="${d.blood}"><span class="lamp ${d.blood ? '' : 'off'}">${lampSvg}</span><span class="stack"><b>${d.blood ? 'Menyala' : 'Mati'}</b><span class="muted">Sang Kelam sudah bisa membunuh sejak malam 1, dan Penjaga Pintu sudah bisa menjaga.</span></span></button></li></ul></div>`,
    `<p class="tally"><b class="count">${deck.length} dari ${d.size} karakter</b><span><span class="terang">${deck.length - evil} Terang</span>, <span class="gelap">${evil} Gelap</span></span></p>
      ${bad ? '' : deckWarnings(deck).map(w => `<p class="caution">${w}</p>`).join('')}${btn(bad || 'Pakai susunan ini', 'saveSetup', { off: !!bad })}`];
  },
  log: () => ['Catatan', `<ul class="rows">${[...V.log].reverse().map(l => `<li><span class="stack"><span class="muted">${l.day ? 'Siang' : 'Malam'} ${l.night}</span><span>${esc(l.text)}</span></span></li>`).join('') || '<li class="muted">Belum ada kejadian.</li>'}</ul>`],
  people: () => {
    const e = V.effects || {}, tags = id => [!P(id).alive && 'mati', V.ghostVotes?.includes(id) && 'punya 1 suara', e.cursed === id && 'dikutuk', e.poisoned === id && `diracun (racun ${e.poisonBad ? 'aktif' : 'gagal'})`, e.muted === id && 'dibungkam', e.slandered === id && 'difitnah', e.guard === id && 'dijaga', e.saksi === id && 'Saksi bangun malam nanti', !P(id).online && 'terputus'].filter(Boolean).join(', ');
    return ['Pemain', `<p class="muted">Ada yang lupa karakternya? Klik namanya.</p><ul class="rows">${V.players.map(p => `<li class="person"><button data-act="who" data-id="${p.id}" aria-expanded="${ui.who === p.id}"><span class="stack"><b>${esc(p.name)}</b>${tags(p.id) ? `<span class="muted">${tags(p.id)}</span>` : ''}</span><span class="end">${ROLES[V.roles[p.id]].name}, ${team(V.roles[p.id])}</span></button>${ui.who === p.id ? btn(`Tampilkan di HP ${esc(p.name)} (15 detik)`, 'show', { alt: true, id: p.id }) : ''}</li>`).join('')}</ul>
    ${V.decoys.length ? `<p class="muted">Kedok Sang Kelam: ${V.decoys.map(r => ROLES[r].name).join(' dan ')}.</p>` : ''}
    ${ui.sure ? `<div class="panel warn"><h2>Akhiri game ini?</h2><p>Semua kembali ke ruang tunggu dan game ini hilang.</p>${btn('Akhiri game', 'lobby', { alt: true })}</div>` : '<div><button class="link danger" data-act="sure">Akhiri game</button></div>'}`];
  },
  roles: () => ['Semua karakter', allRoles()],
  rules: () => ['Cara main', `<p>Ada dua kubu. <b class="terang">Terang</b> mencari Sang Kelam. <b class="gelap">Gelap</b> melindunginya. Semua pemain duduk bersama, dan 1 orang menjadi narator.</p>
    <ol class="rows"><li><span class="stack"><b>Malam</b><span>Semua tidur. Narator membangunkan karakter satu per satu. Ikuti teks di HP-mu, lalu tunjuk targetmu dengan jari.</span></span></li>
    <li><span class="stack"><b>Siang</b><span>HP-mu menampilkan siapa yang mati dan kubunya. Berdebatlah. Semua boleh berbohong.</span></span></li>
    <li><span class="stack"><b>Vote</b><span>Semua menunjuk 1 orang bersamaan. Yang terbanyak mati, dan kubunya dibuka. Seri berarti tidak ada yang mati.</span></span></li>
    <li><span class="stack"><b>Arwah</b><span>Yang mati tetap boleh bicara, mengutuk 1 orang tiap malam lewat HP, dan punya 1 suara terakhir.</span></span></li></ol>
    <p><b>Terang menang</b> kalau Sang Kelam mati.</p><p><b>Gelap menang</b> kalau jumlahnya lebih banyak dari Terang, atau pemain hidup tinggal 2.</p>${btn('Lihat semua karakter', 'sheet', { alt: true, id: 'roles' })}`],
};
// Petunjuk untuk narator, hanya muncul di latihan.
function tip() {
  const s = V.step, h = V.hint, calling = s && `Ucapkan: “${STEPS[s.k].title}, bangunlah.”`;
  switch (V.phase) {
    case 'lobby': return '';
    case 'roles': return 'Di game asli, tanyakan ke semua pemain apakah sudah paham. Lalu minta mereka menutup mata, dan mulai malam.';
    case 'night':
      if (s.type === 'ghosts') return V.busy ? `${calling} Mereka memilih sendiri di HP-nya. Tunggu sebentar.` : 'Semua arwah sudah memilih. Minta mereka tidur lagi, lalu lanjut.';
      if (s.type === 'info') return `${calling} Beri mereka waktu membaca HP-nya, minta tidur lagi, lalu lanjut.`;
      if (s.type === 'skip') return calling;
      if (s.done) return `${s.answer ? 'Jawabannya sudah muncul di HP-nya. ' : ''}Minta dia tidur lagi, lalu lanjut.`;
      if (s.type === 'narrator') return `${calling} Kali ini kamu yang memilih. Semua nama di bawah pasti Terang.`;
      return h ? `<b>${nm(s.actors[0])} menunjuk ${list(h.ids)}.</b> Klik ${s.count > 1 ? 'mereka' : 'namanya'}.` : `${calling} Tunggu dia menunjuk.`;
    case 'day': return 'Bangunkan semua orang. Korban dan kubunya sudah tampil di HP mereka. Di game asli, beri waktu berdebat 3 sampai 5 menit.';
    case 'vote': return h ? 'Semua sudah menunjuk. Hitung suaranya, lalu klik yang terbanyak.' : 'Ucapkan: “Satu, dua, tiga, tunjuk!” Lalu tunggu semua menunjuk.';
    case 'result': return V.result.revenge && !V.result.revenge.target ? (h ? `<b>${nm(V.result.revenge.by)} menunjuk ${list(h.ids)}.</b> Klik namanya.` : 'Dia Pendendam, jadi boleh membawa 1 orang. Tunggu dia menunjuk.') : 'Kubunya sudah tampil di HP semua pemain. Minta mereka menutup mata, lalu mulai malam.';
    case 'end': return 'Daftar karakter ini juga tampil di HP semua pemain.';
  }
}

// ---------- Atur karakter sendiri ----------
const chips = (action, now, min) => `<div class="chips">${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map(k => `<button data-act="${action}" data-id="${k}" aria-pressed="${k === now}" ${k < min ? 'disabled' : ''}>${k}</button>`).join('')}</div>`;
const least = () => (V.practice ? MIN_PLAYERS : Math.max(MIN_PLAYERS, V.players.length));
const draftDeck = () => Object.keys(ROLES).map(r => r.repeat(ui.draft.c[r] || 0)).join('');
function fill(level) { ui.draft.c = countRoles(SETUPS[level][ui.draft.size]); ui.draft.blood = BLOOD_MOON.includes(ui.draft.size); }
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
function render() {
  const act0 = document.activeElement, focus = act0?.dataset?.act ? [act0.dataset.act, act0.dataset.id || ''] : null;
  const scroll = $('.sheet')?.scrollTop || 0;
  let v;
  if (!sess) v = home();
  else if (!V) v = { body: head('Menyalakan lentera'), bare: true };
  else if (V.phase === 'pending') v = { title: `Ruang ${V.code}`, back: 'Keluar', nav: false, body: head('Menunggu izin narator', 'Minta narator mengizinkanmu masuk kembali.') };
  else v = V.host ? hostView() : V.practice ? practiceView() : playerView();

  const theme = V && ['day', 'vote', 'result'].includes(V.phase) ? 'day' : 'night';
  document.body.dataset.theme = theme;
  $('meta[name=theme-color]').content = theme === 'day' ? '#1c1c1e' : '#000000';
  const phase = v.bare && V && !V.host && { roles: 'Persiapan', night: `Malam ${V.night}`, day: `Siang ${V.night}`, vote: `Siang ${V.night}`, result: `Siang ${V.night}`, end: 'Selesai' }[V.phase];

  const claims = (V?.host && V.claims || []).map(id => `<div class="panel warn"><h2>${nm(id)} ingin masuk kembali</h2><p class="muted">Pastikan memang dia orangnya. HP lamanya akan terputus.</p>${btn('Izinkan', 'claimYes', { id })}${btn('Tolak', 'claimNo', { id, alt: true })}</div>`).join('');
  const nav = !V?.host || v.nav === false ? '' : `<nav class="nav">${[['people', 'Pemain'], ['log', 'Catatan'], ['roles', 'Karakter']].map(([k, t]) => `<button data-act="sheet" data-id="${k}">${t}</button>`).join('')}</nav>`;
  app.innerHTML = `<div class="screen" ${ui.sheet ? 'inert' : ''}>
    ${v.bare ? '' : `<div class="top">${V?.practice && !v.back ? backBtn('Keluar') : v.back ? backBtn(v.back) : ''}<b>${v.title}</b><span>${online ? (V.practice ? 'Latihan' : V.host ? (V.phase === 'lobby' ? 'Narator' : `Narator, ${V.code}`) : V.me ? nm(V.me.id) : '') : 'Menyambung ulang'}</span></div>`}
    <main class="main ${v.cls || ''}">${phase ? `<p class="phase">${phase}</p>` : ''}${claims}${V?.practice && V.host && tip() ? `<p class="tip">${tip()}</p>` : ''}${V?.hint?.picks ? `<div class="head"><h2>Yang ditunjuk</h2>${votes(V.hint.picks)}</div>` : ''}${v.body}${v.bare && V && !online ? '<p class="muted">Menyambung ulang</p>' : ''}</main>
    ${v.foot || nav ? `<div class="foot">${v.foot || ''}${nav}</div>` : ''}</div>${sheetHtml()}`;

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
  practice: async id => enter(await post('/api/create', { practice: id, name: ui.name })),
  want: id => act('want', { role: id === '-' ? '' : id }),
  point: () => act('point', { ids: ui.sel }),
  voteSel: () => act('vote', { id: ui.sel[0] }),
  voteSkip: () => act('vote', { id: 'skip' }),
  who: id => { ui.who = ui.who === id ? null : id; render(); },
  show: async id => { await act('show', { id }); ui.sheet = null; render(); toast(`Karakter ${P(id).name} sedang tampil di HP-nya.`); },
  bots: id => act('bots', { n: Number(id) }),
  // Narator menutup ruang (ditanya dulu kalau ada isinya). Pemain cukup keluar.
  back: () => {
    if (V.phase === 'pending') return gone('Kamu sudah keluar dari ruang.');
    if (!V.host && !V.practice) return act('leave');
    if (V.practice && V.phase === 'lobby') return act('close');
    if (V.players.length) return on.sheet('exit');
    return act('close');
  },
  shut: () => act('close'),
  setup: () => {
    const size = Math.max(V.custom?.size || 0, least(), V.custom ? 0 : V.players.length || 8);
    ui.draft = { size, c: {}, blood: false };
    if (V.custom) { ui.draft.c = countRoles(V.custom.deck); ui.draft.blood = V.custom.bloodMoon; } else fill(V.level === 'menengah' ? 'menengah' : 'rendah');
    on.sheet('setup');
  },
  size: id => {
    // Selama masih persis contoh, susunannya ikut jumlah pemain. Kalau sudah diubah, dibiarkan.
    const sorted = d => [...d].sort().join(''), same = ['rendah', 'menengah'].find(l => sorted(SETUPS[l][ui.draft.size]) === sorted(draftDeck()));
    ui.draft.size = Number(id);
    if (same) fill(same);
    render();
  },
  fill: id => { fill(id); render(); },
  blood: () => { ui.draft.blood = !ui.draft.blood; render(); },
  role: id => {
    const c = ui.draft.c, k = id[0];
    c[k] = id[1] ? Math.max(0, (c[k] || 0) + (id[1] === '+' ? 1 : -1)) : c[k] ? 0 : k === 'K' ? 2 : 1;
    render();
  },
  saveSetup: async () => { const d = ui.draft; await act('custom', { size: d.size, deck: draftDeck(), bloodMoon: d.blood }); ui.sheet = null; render(); },
  share: async () => {
    const url = roomUrl();
    try { if (navigator.share) await navigator.share({ title: 'Lentera Padam', text: `Masuk ke ruang ${V.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Tautan disalin.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  level: id => act('level', { level: id }),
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
const LOCAL = new Set(['sheet', 'close', 'who', 'sure', 'sel', 'share', 'setup', 'size', 'fill', 'blood', 'role']); // tidak menghubungi server
app.addEventListener('click', e => {
  awake();
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || !el.dataset.act) return;
  if (el.classList.contains('veil') && e.target !== el) return;
  const a = el.dataset.act;
  const run = on[a] || (() => act(a));
  if (LOCAL.has(a)) run(el.dataset.id); else once(el, () => run(el.dataset.id));
});
app.addEventListener('input', e => { if (e.target.name in ui) ui[e.target.name] = e.target.value; });
app.addEventListener('submit', e => {
  e.preventDefault();
  once(e.submitter, async () => enter(await post('/api/join', { code: ui.code, name: ui.name })));
});
addEventListener('keydown', e => { if (e.key === 'Escape' && ui.sheet) on.close(); });

render();
connect();
