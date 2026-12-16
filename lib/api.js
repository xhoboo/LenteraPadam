// Semua permintaan dari HP lewat sini. Dipakai oleh Vercel (api/) dan server lokal (server.js).
import { RuleError } from './engine.js';
import { createRoom, joinRoom, whoIs, act, viewFor } from './rooms.js';
import { runBots } from './bots.js';

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Kabar "ada perubahan" dikirim paling sering sekali per jeda ini, supaya 12 vote bersamaan
// tidak melewati batas pesan Realtime. HP mengecek ulang sesudah jeda (lihat FOLLOW_UP di public/app.js).
const PING_GAP = 400;

async function readBody(req) {
  const text = await req.text();
  if (text.length > 4096) throw new HttpError(413, 'Permintaan terlalu besar.');
  try { const v = JSON.parse(text || '{}'); if (v && typeof v === 'object') return v; } catch { /* ditolak di bawah */ }
  throw new HttpError(400, 'Permintaan tidak valid.');
}

async function mustRead(store, code) {
  const row = /^[A-Z]{4}$/.test(code) && await store.read(code);
  if (!row) throw new HttpError(404, 'Ruang tidak ditemukan. Cek lagi kodenya.');
  return row;
}

// Baca, ubah, lalu simpan hanya kalau belum ada yang menyimpan lebih dulu. Kalau keduluan, ulangi dari data terbaru.
async function update(store, code, change) {
  for (let i = 0; i < 40; i++) {
    const { room, version } = await mustRead(store, code);
    if (change(room) === false) return { room, version };
    const now = Date.now(), ping = !room.practice && Math.abs(now - room.pingAt) >= PING_GAP;
    if (ping) room.pingAt = now;
    if (await store.write(code, room, version)) return { room, version: version + 1, ping };
    await sleep(Math.random() * (30 + i * 15));
  }
  throw new HttpError(503, 'Server sedang sibuk. Coba lagi.');
}

const tell = async (store, row) => { if (row.ping) try { await store.ping(row.room.topic); } catch (e) { console.error('Kabar gagal dikirim:', e.message); } };

async function answer(store, { room, version, ping }, auth) {
  const who = whoIs(room, auth);
  const [seen] = await Promise.all([who && !who.pending ? store.touch(room.code, who.host ? 'host' : who.id) : [], tell(store, { room, ping })]);
  if (!who) return json(200, { view: { phase: 'gone' } });
  return json(200, { rev: version, view: viewFor(room, who, id => room.practice || seen.includes(id)), live: store.live && !room.practice && { ...store.live, topic: room.topic } });
}

export async function handle(req, store) {
  try {
    const action = new URL(req.url, 'http://x').pathname.split('/').pop();
    if (action === 'cek' && req.method === 'GET') return json(200, await store.check());
    if (req.method !== 'POST') throw new HttpError(405, 'Metode tidak didukung.');
    const m = await readBody(req);
    const code = String(m.code ?? '').trim().toUpperCase();
    const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '');

    if (action === 'create') {
      for (let i = 0; i < 20; i++) {
        const room = createRoom(['narrator', 'player'].includes(m.practice) ? m.practice : '', m.name), got = await store.create(room);
        if (got === 'full') throw new HttpError(503, 'Server sedang penuh. Coba lagi nanti.');
        if (got === 'ok') return json(200, { code: room.code, token: m.practice === 'player' ? room.players[0].token : room.host });
      }
      throw new HttpError(503, 'Server sedang sibuk. Coba lagi.');
    }
    if (action === 'join') {
      let out;
      const row = await update(store, code, room => { out = joinRoom(room, m.name); });
      // Catat kehadiran dulu, supaya lenteranya langsung menyala saat narator menerima kabar.
      const who = whoIs(row.room, out.token);
      if (!who.pending) await store.touch(code, who.id);
      await tell(store, row);
      return json(200, { code, token: out.token });
    }
    const member = room => whoIs(room, auth) || (() => { throw new HttpError(401, 'Kamu tidak lagi ada di ruang ini.'); })();
    if (action === 'act' && m.type === 'close') {
      const { room } = await mustRead(store, code);
      if (!member(room).host && room.practice !== 'player') throw new HttpError(400, 'Hanya narator yang bisa menutup ruang.');
      await store.remove(code);
      await tell(store, { room, ping: !room.practice });
      return json(200, { view: { phase: 'gone' } });
    }
    if (action === 'act') return await answer(store, await update(store, code, room => { const who = member(room); act(room, who, m); runBots(room); }), auth);
    if (action === 'state') {
      let row = await mustRead(store, code);
      member(row.room);
      if (runBots(row.room)) row = await update(store, code, room => runBots(room)); // bot latihan maju seiring waktu
      return await answer(store, row, auth);
    }
    throw new HttpError(404, 'Tidak ditemukan.');
  } catch (e) {
    if (e instanceof RuleError) return json(400, { error: e.message });
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error(e);
    return json(503, { error: 'Server atau database belum siap. Coba lagi sebentar.' });
  }
}
