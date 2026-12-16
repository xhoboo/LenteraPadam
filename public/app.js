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
let rev = 0, online = true, deadline = null, lastTurn = '';
const ui = { sheet: null, fresh: false, sel: [], selKey: '', seen: false, assist: false, sure: false, draft: null, code: linkCode, name: '' };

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
  if (V?.practice) return V.busy ? 1000 : 25000; // latihan: cepat hanya selama bot berpikir
  if (!V?.live) return 1200;                 // server lokal tanpa Supabase
  if (!liveOn) return 3000;                  // Realtime belum tersambung
  return V.phase === 'vote' ? 6000 : 25000;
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
  if (out.view.phase === 'gone') return gone(V?.practice ? 'Latihan selesai.' : V?.host ? 'Ruang ditutup.' : 'Kamu sudah keluar dari ruang.', V?.host);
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

let endTimer;
function receive(v) {
  const before = V?.phase + '/' + V?.night;
  V = v;
  deadline = v.vote?.closesIn != null ? performance.now() + v.vote.closesIn : null;
  clearTimeout(endTimer);
  if (deadline != null) endTimer = setTimeout(refresh, v.vote.closesIn + 150); // waktunya habis: minta server menutup vote
  const key = `${v.phase}/${v.night}/${v.step?.k}/${v.step?.done}`;
  if (ui.selKey !== key) { ui.selKey = key; ui.sel = []; ui.assist = false; ui.sure = false; }
  if (v.phase === 'lobby') ui.seen = ui.read = false;
  const turn = !v.host && ((v.step && !v.step.done) || v.result?.revenge?.by === v.me?.id && !v.result.revenge.target) ? key : '';
  if (turn && turn !== lastTurn) { navigator.vibrate?.([80, 60, 80]); ui.sheet = null; }
  lastTurn = turn;
  if (before !== v.phase + '/' + v.night) { ui.sheet = null; render(); scrollTo(0, 0); } else render();
}

// ---------- Potongan tampilan ----------
const P = id => V.players.find(p => p.id === id);
const nm = id => esc(P(id)?.name ?? '?');
const list = ids => (ids.length > 2 ? `${ids.slice(0, -1).map(nm).join(', ')}, dan ${nm(ids.at(-1))}` : ids.map(nm).join(' dan '));
const lampSvg = '<svg aria-hidden="true"><use href="#lamp"/></svg>';
const say = t => `<p class="say">${t}</p>`;
const head = (title, sub = '') => `<div class="head"><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>`;
const btn = (label, a, o = {}) => `<button class="btn ${o.alt ? 'alt' : ''}" data-act="${a}" ${o.id ? `data-id="${esc(o.id)}"` : ''} ${o.off ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${o.on}"` : ''}>${label}</button>`;
const team = r => `<span class="${ROLES[r].team}">${isEvil(r) ? 'Gelap' : 'Terang'}</span>`;

// o.pick: nama aksi kalau bisa ditekan. o.on: id terpilih. o.badge / o.sub: fungsi per pemain.
function dock(ids, o = {}) {
  return `<div class="dock" ${o.pick ? 'role="group"' : ''}>${ids.map(id => {
    const p = P(id), b = o.badge?.(id), sub = o.sub?.(id), cls = `lamp ${p.alive ? '' : 'off'} ${o.presence && !p.online ? 'away' : ''}`;
    const inner = `${lampSvg}<span class="nm">${nm(id)}</span>${b ? `<span class="badge">${b}</span>` : ''}${sub ? `<small>${sub}</small>` : ''}`;
    return o.pick ? `<button class="${cls}" data-act="${o.pick}" data-id="${id}" aria-pressed="${(o.on || []).includes(id)}">${inner}</button>` : `<div class="${cls}">${inner}${p.alive ? '' : '<small>padam</small>'}</div>`;
  }).join('')}</div>`;
}
const everyone = (o = {}) => dock(V.players.map(p => p.id), o);

function picker(s, action) {
  const need = s.count - ui.sel.length;
  return { body: dock(s.targets, { pick: 'sel', on: ui.sel, sub: id => (P(id).alive ? '' : 'arwah') }), foot: btn(need > 0 ? `Pilih ${need} orang${need < s.count ? ' lagi' : ''}` : `Pilih ${list(ui.sel)}`, action, { off: need > 0 }) };
}

function morning(a) {
  const out = [];
  if (a.muted) out.push(`<div class="panel"><h2>${nm(a.muted)} dibungkam</h2><p class="muted">Boleh bicara, tetapi tidak bisa vote hari ini.</p></div>`);
  if (a.saksi) out.push(`<div class="panel"><h2>Pesan terakhir Saksi</h2><p>Sang Kelam <b>${a.saksi.yes ? 'ada' : 'tidak ada'}</b> di antara ${list(a.saksi.ids)}.</p></div>`);
  return out.join('');
}
function votes(picks) {
  const by = {};
  Object.entries(picks).forEach(([a, t]) => (by[t] ||= []).push(a));
  const rows = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
  return rows.length ? `<ul class="rows">${rows.map(([t, who]) => `<li><span class="stack"><b>${t === 'skip' ? 'Lewati' : nm(t)}</b><span class="muted">${who.map(nm).join(', ')}</span></span><span class="end count">${who.length}</span></li>`).join('')}</ul>` : '<p class="muted">Belum ada yang menunjuk siapa pun.</p>';
}
// Total resmi di kanan, penunjuknya di bawah nama. Selisihnya bisa jadi ulah Lurah atau Pemfitnah.
function totals(r) {
  const by = {};
  Object.entries(r.picks).forEach(([a, t]) => (by[t] ||= []).push(a));
  const rows = Object.entries(r.totals).concat(r.skip ? [['skip', r.skip]] : []).sort((a, b) => b[1] - a[1]);
  return `<ul class="rows">${rows.map(([t, n]) => `<li><span class="stack"><b>${t === 'skip' ? 'Lewati' : nm(t)}</b><span class="muted">${(by[t] || []).map(nm).join(', ') || (t === 'skip' ? 'Yang tidak memilih' : 'Tidak ada yang menunjuk')}</span></span><b class="end count">${n} suara</b></li>`).join('')}</ul>`;
}
const resultHead = r => (r.executed ? head(`${nm(r.executed)} dieksekusi`, r.revenge?.target ? `Dia ternyata Pendendam, dan membawa ${nm(r.revenge.target)}.` : '') : head('Tidak ada eksekusi', r.reason === 'seri' ? 'Suara terbanyak seri.' : 'Kota memilih melewati hari ini.'));
const countdown = () => (deadline != null ? '<p class="answer count" data-count></p>' : '');
const chronicle = () => (V.history?.length ? `<ul class="rows">${[...V.history].reverse().map(h => `<li><span class="stack"><b>${h.title}</b><span>${esc(h.text)}</span></span></li>`).join('')}</ul>` : '');

function ending() {
  const win = V.winner === 'terang';
  return `${head(win ? 'Terang menang' : 'Gelap menang', win ? 'Kabut menipis. Satu per satu lentera menyala lagi.' : 'Lentera terakhir padam. Di dalam gelap, ada yang tertawa pelan.')}
  <ul class="rows">${V.players.map(p => `<li><span>${esc(p.name)} <span class="muted">${p.alive ? '' : 'padam'}</span></span><span class="end">${ROLES[V.roles[p.id]].name}, ${team(V.roles[p.id])}</span></li>`).join('')}</ul>`;
}

// ---------- Layar ----------
function home() {
  return { body: `<div class="dock" aria-hidden="true">${[1, 1, 0, 1, 0].map(x => `<div class="lamp ${x ? '' : 'off'}">${lampSvg}</div>`).join('')}</div>
    ${head('Lentera Padam', 'Salah satu dari kalian sudah bukan orang yang kalian kenal. 5 sampai 12 pemain, 1 narator.')}
    <form data-form="join">
      <label class="field"><span>Kode ruang</span><input class="codein" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(ui.code)}" required></label>
      <label class="field"><span>Namamu</span><input name="name" maxlength="12" autocomplete="off" value="${esc(ui.name)}" required></label>
      <button class="btn">Masuk</button>
    </form>
    <div>${btn('Buat ruang sebagai narator', 'create', { alt: true })}<div style="text-align:center"><button class="link" data-act="practice">Latihan jadi narator</button></div><div style="text-align:center"><button class="link" data-act="sheet" data-id="rules">Cara main</button></div></div>`, cls: 'home', bare: true };
}

function hostView() {
  const n = V.players.length, s = V.step;
  switch (V.phase) {
    case 'lobby': {
      const mine = V.level === 'custom' && V.custom, want = mine ? mine.size : MIN_PLAYERS, ok = mine ? n === want : n >= want;
      const deck = mine ? mine.deck : SETUPS[V.level][n], red = mine ? mine.bloodMoon : BLOOD_MOON.includes(n);
      const about = mine ? `Kamu yang menentukan karakternya. Ruang ini untuk ${want} pemain.` : V.level === 'rendah' ? 'Semudah Werewolf. Cocok untuk yang baru pertama main.' : 'Ada racun, Saksi, dan lebih banyak tipuan.';
      const top = V.practice
        ? `${head('Latihan jadi narator', 'Semua pemain di sini bot. Mereka memilih dan vote sendiri, kamu yang memandu.')}${everyone()}${mine ? '' : `<div class="head"><h2>Jumlah bot</h2>${chips('bots', n, MIN_PLAYERS)}</div>`}`
        : `<div class="head"><p class="muted">Kode ruang</p><p class="code">${V.code}</p><p class="url">${esc(roomUrl().replace(/^https?:\/\//, ''))}</p><div><button class="link" data-act="share">Bagikan tautan</button></div></div>
        ${n ? `${everyone({ presence: true, pick: 'sel', on: ui.sel })}${P(ui.sel[0]) ? btn(`Keluarkan ${nm(ui.sel[0])}`, 'kick', { alt: true, id: ui.sel[0] }) : ''}` : '<p class="muted">Belum ada pemain. Bagikan kodenya, dan lentera mereka akan menyala di sini.</p>'}`;
      return { title: 'Ruang tunggu', back: 'Kembali', nav: false,
        body: `${top}
        <div class="head"><h2>Karakter</h2><div class="seg">${[['rendah', 'Rendah'], ['menengah', 'Menengah'], ['custom', 'Atur sendiri']].map(([l, t]) => `<button data-act="${l === 'custom' ? 'setup' : 'level'}" data-id="${l}" aria-pressed="${V.level === l}">${t}</button>`).join('')}</div>
        <p class="muted">${about}</p></div>
        ${deck ? `<div class="panel"><h2>${mine ? want : n} pemain${red ? ', Malam Merah' : ''}</h2><p>${names(deck)}</p>${mine ? '<div><button class="link" data-act="setup">Ubah susunan</button></div>' : ''}</div>` : ''}`,
        foot: btn(ok ? 'Bagikan karakter' : `Butuh ${want - n} pemain lagi`, 'deal', { off: !ok }) };
    }
    case 'roles': return { title: 'Persiapan',
      body: `${head('Karakter sudah dibagikan', `${V.ready.length} dari ${n} pemain sudah paham karakternya.`)}${say(V.bloodMoon ? 'Malam ini bulannya merah. Dia nggak mau menunggu sampai besok.' : 'Pelabuhan ini nggak pernah benar-benar sepi. Tapi malam ini beda. Lentera di ujung dermaga mati duluan, lalu yang di sebelahnya.')}
      ${everyone({ presence: true, sub: id => (V.ready.includes(id) ? 'siap' : P(id).online ? 'membaca' : 'terputus') })}
      <div><button class="link" data-act="deal">Acak ulang karakter</button></div>`,
      foot: btn('Mulai malam 1', 'night') };
    case 'night': {
      const d = STEPS[s.k], who = list(s.actors);
      let body = `${head(d.title, who)}${say(d.say)}`, foot;
      if (s.type === 'info') { body += '<p class="muted">Info sudah muncul di HP mereka. Lanjut kalau mereka selesai membaca.</p>'; foot = btn('Lanjut', 'next'); }
      else if (s.type === 'ghosts') { body += votes(s.picks); foot = btn('Tutup pilihan arwah', 'next'); }
      else if (s.done) {
        body += `<div class="panel"><p class="muted">Memilih ${list(s.picked)}</p>${s.answer ? `<p class="answer">${esc(s.answer)}</p>` : ''}${s.detail ? `<p>${esc(s.detail)}</p>` : ''}</div>`;
        foot = btn('Lanjut', 'next');
      } else if (s.type === 'narrator' || ui.assist) { const p = picker(s, 'pick'); body += `<h2>${s.type === 'narrator' ? d.ask : `Pilihkan untuk ${who}`}</h2>${p.body}`; foot = p.foot; }
      else { body += `<div class="panel"><h2>Menunggu ${who} memilih</h2><p class="muted">Kalau HP-nya bermasalah, kamu bisa memilihkan sesuai bisikannya.</p></div><div><button class="link" data-act="assist">Pilihkan untuk ${who}</button></div>`; foot = btn('Lanjut', 'next', { off: true }); }
      return { title: `Malam ${V.night}`, body, foot };
    }
    case 'day': { const a = V.announce;
      return { title: `Pagi ${V.night}`, body: `${head(a.dead ? `Lentera ${nm(a.dead)} padam` : 'Tidak ada korban')}${say(a.dead ? `Satu lentera padam tadi malam. ${nm(a.dead)} nggak akan menyalakannya lagi.` : 'Tidak ada lentera yang padam tadi malam. Jangan lega dulu. Mungkin dia cuma gagal.')}${morning(a)}${everyone()}<p class="muted">Biarkan mereka berdiskusi. Buka vote kalau sudah cukup.</p>`, foot: btn('Buka vote', 'openVote') }; }
    case 'vote': { const can = V.players.filter(p => p.alive && p.id !== V.vote.muted).length, did = Object.keys(V.vote.picks).filter(id => P(id).alive).length;
      return { title: `Vote ${V.night}`, body: `${head('Kota sedang memilih', `${did} dari ${can} pemain hidup sudah menunjuk.`)}${countdown()}${votes(V.vote.picks)}`,
        foot: deadline != null ? btn('Batalkan hitung mundur', 'cancelCountdown', { alt: true }) : btn('Hitung mundur 10 detik', 'countdown') + btn('Tutup sekarang', 'closeVote', { alt: true }) }; }
    case 'result': { const r = V.result, wait = r.revenge && !r.revenge.target;
      let body = resultHead(r) + (r.executed ? say(`Kota sudah memutuskan. ${nm(r.executed)}, serahkan lenteramu.`) : '') + totals(r);
      if (wait) body += `<div class="panel warn"><h2>${nm(r.revenge.by)} adalah Pendendam</h2><p>Dia sedang memilih 1 orang untuk dibawa mati.</p></div>${ui.assist ? dock(alive(), { pick: 'revenge' }) : '<div><button class="link" data-act="assist">Pilihkan untuknya</button></div>'}`;
      return { title: `Vote ${V.night}`, body, foot: btn(wait ? 'Menunggu Pendendam' : `Mulai malam ${V.night + 1}`, 'night', { off: !!wait }) }; }
    case 'end': return { title: 'Selesai', body: ending(), foot: btn('Main lagi', 'lobby') + (V.practice ? btn('Selesai latihan', 'shut', { alt: true }) : '') };
  }
}
const alive = () => V.players.filter(p => p.alive).map(p => p.id);
const names = deck => { const c = {}; [...deck].forEach(r => { c[r] = (c[r] || 0) + 1; }); return Object.entries(c).map(([r, k]) => ROLES[r].name + (k > 1 ? ` ×${k}` : '')).join(', '); };

function curseNote() {
  if (!V.me.cursed) return '';
  return `<div class="panel warn"><h2>✕ Arwah mengutukmu</h2><p>${V.me.role === 'X' ? 'Kamu kebal, jadi kekuatanmu tetap jalan. Yang lain tidak tahu soal ini.' : 'Kekuatanmu hilang sampai siang berakhir.'}</p></div>`;
}

function playerView() {
  const me = V.me, s = V.step;
  switch (V.phase) {
    case 'lobby': return { title: `Ruang ${V.code}`, back: 'Keluar', nav: false, body: `${head('Menunggu narator', `${V.players.length}${V.size ? ` dari ${V.size}` : ''} lentera sudah menyala.`)}${everyone({ presence: true, sub: id => (id === me.id ? 'kamu' : '') })}` };
    case 'roles': return { title: 'Persiapan', body: `${head('Ini dirimu malam ini', 'Pastikan tidak ada yang mengintip.')}${roleCard(me.role)}`, foot: me.ready ? btn('Menunggu yang lain', '', { off: true }) : btn('Aku sudah paham', 'ready', { off: !ui.read }) };
    case 'night': {
      const title = `Malam ${V.night}`;
      if (!s) return { title, body: `${head(me.alive ? 'Kota sedang tidur' : 'Kamu sudah menjadi arwah', 'Tutup mata dan dengarkan narator. Layar ini berubah saat giliranmu tiba.')}${curseNote()}${everyone()}` };
      if (s.type === 'info') return { title, body: `${head('Ingat baik-baik', 'Info ini juga tersimpan di Catatan.')}<div class="panel">${me.notes.filter(n => n.night === V.night).map(n => `<p>${esc(n.text)}</p>`).join('')}</div>` };
      if (s.type === 'ghosts') { const c = {}; Object.values(s.picks).forEach(t => { c[t] = (c[t] || 0) + 1; }); return { title, body: `${head(STEPS.arwah.ask, 'Kekuatannya hilang sampai besok sore. Kalau seri, tidak ada yang kena.')}${dock(s.targets, { pick: 'curse', on: [s.picks[me.id]], badge: id => c[id] })}`, foot: `<p class="muted" style="text-align:center">${s.picks[me.id] ? 'Masih bisa diganti sampai narator menutup.' : 'Tekan satu lentera.'}</p>` }; }
      if (s.done) return { title, body: `${head('Pilihanmu tercatat')}${curseNote()}<div class="panel"><p class="muted">${list(s.picked)}</p>${s.answer ? `<p class="answer">${esc(s.answer)}</p>` : '<p>Kembali tidur.</p>'}</div>` };
      const p = picker(s, 'pick');
      return { title, body: `${head(STEPS[s.k].ask, STEPS[s.k].hint)}${curseNote()}${p.body}`, foot: p.foot };
    }
    case 'day': { const a = V.announce;
      return { title: `Pagi ${V.night}`, body: `${head(a.dead === me.id ? 'Lenteramu padam' : a.dead ? `Lentera ${nm(a.dead)} padam` : 'Tidak ada korban semalam', a.dead === me.id ? 'Kamu jadi arwah. Kamu tetap boleh bicara, mengutuk tiap malam, dan punya 1 suara terakhir.' : 'Saatnya berdiskusi. Siapa yang kamu curigai?')}${curseNote()}${morning(a)}${everyone()}` }; }
    case 'vote': {
      const mine = V.vote.picks[me.id], c = {}; Object.values(V.vote.picks).forEach(t => { c[t] = (c[t] || 0) + 1; });
      const why = me.canVote ? (me.alive ? 'Semua orang melihat pilihanmu. Masih bisa diganti.' : 'Ini suara terakhirmu. Tekan lagi untuk membatalkan.') : me.alive ? 'Kamu dibungkam, jadi tidak bisa vote hari ini.' : 'Suara terakhirmu sudah terpakai.';
      return { title: `Vote ${V.night}`, body: `${head('Siapa yang dieksekusi?', why)}${countdown()}${dock(alive(), me.canVote ? { pick: 'vote', on: [mine], badge: id => c[id] } : { badge: id => c[id] })}${votes(V.vote.picks)}`, foot: me.canVote && me.alive ? btn('Lewati', 'vote', { alt: true, id: 'skip', on: mine === 'skip' }) : '' };
    }
    case 'result': { const r = V.result;
      if (r.revenge?.by === me.id && !r.revenge.target) return { title: `Vote ${V.night}`, body: `${head('Siapa yang kamu bawa?', 'Kamu dieksekusi, tetapi Pendendam tidak pergi sendirian.')}${dock(alive(), { pick: 'sel', on: ui.sel.slice(-1) })}`, foot: btn(ui.sel.length ? `Bawa ${nm(ui.sel.at(-1))}` : 'Pilih 1 orang', 'revengeSel', { off: !ui.sel.length }) };
      return { title: `Vote ${V.night}`, body: `${resultHead(r)}${curseNote()}${totals(r)}` }; }
    case 'end': return { title: 'Selesai', body: ending(), foot: '<p class="muted" style="text-align:center">Narator bisa memulai game baru.</p>' };
  }
}
function roleCard(r) {
  return ui.seen ? `<button class="card" data-act="reveal"><p>${team(r)}</p><h1>${ROLES[r].name}</h1><p>${ROLES[r].desc}</p><p class="muted">Bangun: ${ROLES[r].wake.toLowerCase()}</p></button>`
    : `<button class="card" data-act="reveal"><span class="lamp off" style="border:0">${lampSvg}</span><h2>Tekan untuk melihat karaktermu</h2></button>`;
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
  me: () => ['Karakterku', `${roleCard(V.me.role)}${V.me.alive ? '' : `<p>Kamu sudah jadi arwah. ${V.me.ghostVote ? 'Suara terakhirmu belum dipakai.' : 'Suara terakhirmu sudah terpakai.'}</p>`}`],
  notes: () => ['Catatan', `${V.me.notes.length ? `<div class="head"><h2>Hanya kamu yang tahu</h2><ul class="rows">${V.me.notes.map(n => `<li><span class="stack"><span class="muted">Malam ${n.night}</span><span>${esc(n.text)}</span></span></li>`).join('')}</ul></div>` : ''}${chronicle() ? `<div class="head"><h2>Semua orang tahu</h2>${chronicle()}</div>` : ''}${V.me.notes.length || chronicle() ? '' : '<p class="muted">Belum ada catatan. Hasil tiap malam dan vote akan tersimpan di sini.</p>'}`],
  log: () => ['Catatan', `<ul class="rows">${[...V.log].reverse().map(l => `<li><span class="stack"><span class="muted">${l.day ? 'Hari' : 'Malam'} ${l.night}</span><span>${esc(l.text)}</span></span></li>`).join('') || '<li class="muted">Belum ada kejadian.</li>'}</ul>`],
  people: () => {
    const e = V.effects || {}, tags = id => [!P(id).alive && 'arwah', V.ghostVotes?.includes(id) && 'punya 1 suara', e.cursed === id && 'dikutuk', e.poisoned === id && `diracuni (${e.poisonBad ? 'gagal' : 'normal'})`, e.muted === id && 'dibungkam', e.slandered === id && 'difitnah', e.guard === id && 'dijaga', e.saksi === id && 'Saksi bangun malam nanti', !P(id).online && 'terputus'].filter(Boolean).join(', ');
    return ['Pemain', `<ul class="rows">${V.players.map(p => `<li><span class="stack"><b>${esc(p.name)}</b>${tags(p.id) ? `<span class="muted">${tags(p.id)}</span>` : ''}</span><span class="end">${ROLES[V.roles[p.id]].name}, ${team(V.roles[p.id])}</span></li>`).join('')}</ul>
    ${V.decoys.length ? `<p class="muted">Kedok Sang Kelam: ${V.decoys.map(r => ROLES[r].name).join(' dan ')}.</p>` : ''}
    ${ui.sure ? `<div class="panel warn"><h2>Akhiri game ini?</h2><p>Semua kembali ke ruang tunggu dan game ini hilang.</p>${btn('Akhiri game', 'lobby', { alt: true })}</div>` : '<div><button class="link danger" data-act="sure">Akhiri game</button></div>'}`];
  },
  roles: () => ['Semua karakter', ['terang', 'gelap'].map(t => `<div class="head"><h2 class="${t}">${t === 'terang' ? 'Terang' : 'Gelap'}</h2><ul class="rows">${Object.values(ROLES).filter(r => r.team === t).map(r => `<li><span class="stack"><b>${r.name}</b><span>${r.desc}</span><span class="muted">Bangun: ${r.wake.toLowerCase()}</span></span></li>`).join('')}</ul></div>`).join('') + '<p class="muted">Tidak semua karakter dipakai di tiap game.</p>'],
  rules: () => ['Cara main', `<p>Ada dua kubu. <b class="terang">Terang</b> mencari Sang Kelam. <b class="gelap">Gelap</b> melindunginya.</p>
    <ol class="rows"><li><span class="stack"><b>Malam</b><span>Tutup mata. Saat narator memanggil karaktermu, pakai kekuatanmu lewat HP.</span></span></li>
    <li><span class="stack"><b>Siang</b><span>Berdiskusi bebas lewat telepon grup atau tatap muka. Semua boleh berbohong.</span></span></li>
    <li><span class="stack"><b>Vote</b><span>Semua menunjuk 1 nama secara terbuka. Suara terbanyak dieksekusi. Seri berarti tidak ada.</span></span></li>
    <li><span class="stack"><b>Arwah</b><span>Yang mati tetap bicara, mengutuk 1 orang tiap malam, dan punya 1 suara terakhir.</span></span></li></ol>
    <p><b>Terang menang</b> kalau Sang Kelam mati.</p><p><b>Gelap menang</b> kalau jumlahnya lebih banyak dari Terang, atau pemain hidup tinggal 2.</p>
    <p class="muted">Satu orang menjadi narator dan tidak ikut bermain.</p>${btn('Lihat semua karakter', 'sheet', { alt: true, id: 'roles' })}`],
};
// Petunjuk untuk narator, hanya muncul di latihan.
function tip() {
  const s = V.step;
  switch (V.phase) {
    case 'lobby': return '';
    case 'roles': return V.busy ? 'Pemain sedang membaca karakternya. Tunggu sampai semuanya siap.' : 'Semua sudah siap. Minta kota menutup mata, bacakan teks di bawah ini, lalu mulai malam.';
    case 'night':
      if (s.type === 'info') return 'Bacakan teksnya pelan-pelan. Beri mereka beberapa detik untuk membaca HP, lalu lanjut.';
      if (s.type === 'ghosts') return V.busy ? 'Bacakan teksnya, lalu tunggu para arwah menunjuk.' : 'Semua arwah sudah menunjuk. Tutup pilihannya. Kalau seri, tidak ada yang kena.';
      if (s.type === 'narrator') return 'Giliranmu memilih. Tunjuk siapa saja dari daftar ini; semuanya pasti Terang.';
      return s.done ? 'Hasilnya sudah muncul di HP pemain itu. Jangan ucapkan apa pun, minta dia menutup mata, lalu lanjut.' : 'Bacakan teksnya, lalu tunggu. Jangan sebut nama pemainnya.';
    case 'day': return 'Bangunkan kota dan bacakan teksnya. Jangan sebut karakter yang mati. Di game asli, beri waktu diskusi 3 sampai 5 menit.';
    case 'vote': return V.busy ? 'Semua melihat suara yang masuk. Tunggu yang belum menunjuk.' : 'Semua sudah menunjuk. Mulai hitung mundur supaya ada kesempatan terakhir mengganti pilihan.';
    case 'result': return V.result.revenge && !V.result.revenge.target ? 'Pendendam dieksekusi. Umumkan, lalu tunggu dia memilih siapa yang dibawa.' : 'Umumkan hasilnya tanpa menyebut karakter yang mati, lalu mulai malam berikutnya.';
    case 'end': return 'Umumkan pemenangnya, lalu tunjukkan daftar karakter ini ke semua orang. Di game asli, daftar ini juga muncul di HP mereka.';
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
  else v = V.host ? hostView() : playerView();

  const theme = V && ['day', 'vote', 'result'].includes(V.phase) ? 'day' : 'night';
  document.body.dataset.theme = theme;
  $('meta[name=theme-color]').content = theme === 'day' ? '#e6edec' : '#0f1d25';

  const claims = (V?.host && V.claims || []).map(id => `<div class="panel warn"><h2>${nm(id)} ingin masuk kembali</h2><p class="muted">Pastikan memang dia orangnya. HP lamanya akan terputus.</p>${btn('Izinkan', 'claimYes', { id })}${btn('Tolak', 'claimNo', { id, alt: true })}</div>`).join('');
  const nav = v.bare || v.nav === false ? '' : `<nav class="nav">${(V.host ? [['people', 'Pemain'], ['log', 'Catatan'], ['roles', 'Karakter']] : [['me', 'Kartuku'], ['notes', 'Catatan'], ['roles', 'Karakter']]).map(([k, t]) => `<button data-act="sheet" data-id="${k}">${t}</button>`).join('')}</nav>`;
  app.innerHTML = `<div class="screen" ${ui.sheet ? 'inert' : ''}>
    ${v.bare ? '' : `<div class="top">${V?.practice && !v.back ? backBtn('Keluar') : v.back ? backBtn(v.back) : ''}<b>${v.title}</b><span>${online ? (V.practice ? 'Latihan' : V.host ? (V.phase === 'lobby' ? 'Narator' : `Narator, ${V.code}`) : V.me ? nm(V.me.id) : '') : 'Menyambung ulang'}</span></div>`}
    <main class="main ${v.cls || ''}">${claims}${V?.practice && tip() ? `<p class="tip"><b>Petunjuk.</b> ${tip()}</p>` : ''}${v.body}</main>
    ${v.foot || nav ? `<div class="foot">${v.foot || ''}${nav}</div>` : ''}</div>${sheetHtml()}`;

  if ($('.sheet')) $('.sheet').scrollTop = scroll;
  if (ui.fresh && ui.sheet) $('[data-key=close]')?.focus({ preventScroll: true });
  else if (focus) [...app.querySelectorAll(`[data-act="${focus[0]}"]`)].find(e => (e.dataset.id || '') === focus[1])?.focus({ preventScroll: true });
  ui.fresh = false;
  tick();
}
function tick() { const el = $('[data-count]'); if (el && deadline != null) el.textContent = `Ditutup dalam ${Math.max(0, Math.ceil((deadline - performance.now()) / 1000))} detik`; }
setInterval(tick, 250);

// ---------- Aksi ----------
const on = {
  sheet: id => { ui.sheet = id; ui.fresh = true; ui.sure = false; if (id === 'me') ui.seen = false; render(); },
  close: () => { ui.sheet = null; render(); },
  reveal: () => { ui.seen = !ui.seen; if (ui.seen) ui.read = true; render(); },
  assist: () => { ui.assist = true; render(); },
  sure: () => { ui.sure = true; render(); },
  sel: id => {
    const max = V.step?.count || 1;
    ui.sel = ui.sel.includes(id) ? ui.sel.filter(x => x !== id) : [...ui.sel, id].slice(-max);
    render();
  },
  create: async () => enter(await post('/api/create')),
  practice: async () => enter(await post('/api/create', { practice: true })),
  bots: id => act('bots', { n: Number(id) }),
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
  vote: id => act('vote', { id: V.vote.picks[V.me.id] === id ? null : id }),
  revenge: id => act('revenge', { id }),
  revengeSel: () => act('revenge', { id: ui.sel.at(-1) }),
  claimYes: id => act('claim', { id, ok: true }),
  claimNo: id => act('claim', { id, ok: false }),
};
const LOCAL = new Set(['sheet', 'close', 'reveal', 'assist', 'sure', 'sel', 'share', 'setup', 'size', 'fill', 'blood', 'role']); // tidak menghubungi server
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
