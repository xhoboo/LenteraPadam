// Server untuk mencoba di komputer sendiri: `node server.js`. Di internet, tugas ini dipegang Vercel.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createSocket } from 'node:dgram';
import { fileURLToPath } from 'node:url';
import { handle } from './lib/api.js';
import { memoryStore } from './lib/store-memory.js';
import { supabaseStore } from './lib/store-supabase.js';

const PORT = Number(process.env.PORT) || 3000;
const at = p => fileURLToPath(new URL(p, import.meta.url));
// Kalau SUPABASE_URL diisi, server lokal memakai Supabase yang sama dengan versi online.
const store = process.env.SUPABASE_URL ? supabaseStore() : memoryStore(process.env.SAVE_FILE || at('./rooms.json'));

// connect() pada UDP tidak mengirim apa pun; hanya menanyakan ke OS jaringan mana yang dipakai.
const lanAddress = () => new Promise(done => {
  const s = createSocket('udp4');
  const end = ip => { try { s.close(); } catch { /* sudah tertutup */ } done(ip); };
  s.on('error', () => end(null));
  s.connect(53, '192.0.2.1', () => end(s.address().address));
});

const STATIC = { '/': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'], '/live.js': ['live.js', 'text/javascript'], '/debug': ['debug.html', 'text/html'], '/debug.js': ['debug.js', 'text/javascript'], '/roles.js': ['roles.js', 'text/javascript'], '/karakter': ['karakter.html', 'text/html'], '/karakter.js': ['karakter.js', 'text/javascript'], '/cara-bermain': ['cara-bermain.html', 'text/html'], '/cara-bermain.js': ['cara-bermain.js', 'text/javascript'], '/tested.js': ['tested.js', 'text/javascript'], '/icon.svg': ['icon.svg', 'image/svg+xml'], '/manifest.json': ['manifest.json', 'application/manifest+json'] };

const server = http.createServer(async (req, res) => {
  const send = (status, type, body) => { res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); res.end(body); };
  try {
    const path = req.url.split('?')[0];
    // Hanya dijawab kalau dibuka dari komputer ini sendiri, supaya tautan yang dibagikan bisa dibuka HP.
    if (path === '/api/lan' && /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || '')) {
      const ip = await lanAddress();
      return send(200, 'application/json', JSON.stringify({ origin: ip && `http://${ip}:${PORT}` }));
    }
    if (path.startsWith('/api/')) {
      let body = '';
      for await (const c of req) { body += c; if (body.length > 8192) return send(413, 'application/json', '{"error":"Permintaan terlalu besar."}'); }
      const out = await handle(new Request('http://localhost' + path, { method: req.method, headers: { authorization: req.headers.authorization || '' }, body: req.method === 'POST' ? body : undefined }), store);
      return send(out.status, 'application/json', await out.text());
    }
    const f = req.method === 'GET' && STATIC[path];
    if (!f) return send(404, 'text/plain', 'Tidak ditemukan.');
    send(200, f[1], await readFile(at('./public/' + f[0])));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(500, 'application/json', '{"error":"Ada kesalahan di server."}'); else res.end();
  }
});

server.listen(PORT, async () => {
  console.log(`Lentera Padam menyala di http://localhost:${PORT}${process.env.SUPABASE_URL ? ' (memakai Supabase)' : ''}`);
  const ip = await lanAddress();
  if (ip) console.log(`Untuk HP di jaringan yang sama: http://${ip}:${PORT}`);
});
