// Tiruan kecil Supabase untuk tes: REST yang dipakai store-supabase.js dan Realtime (protokol 1.0.0).
import http from 'node:http';
import { createHash } from 'node:crypto';

export const SECRET = 'sb_secret_tes', PUBLIC = 'sb_publishable_tes';

const frame = text => {
  const d = Buffer.from(text), h = d.length < 126 ? Buffer.from([0x81, d.length]) : Buffer.from([0x81, 126, d.length >> 8, d.length & 255]);
  return Buffer.concat([h, d]);
};
function* frames(state) {
  for (;;) {
    const b = state.buf;
    if (b.length < 2) return;
    let len = b[1] & 127, at = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); at = 4; }
    if (b.length < at + 4 + len) return;
    const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + len)).map((x, i) => x ^ mask[i % 4]);
    state.buf = b.subarray(at + 4 + len);
    yield { op: b[0] & 15, text: data.toString() };
  }
}

// delay: jeda acak tiap permintaan, supaya balapan antar-pemain benar-benar terjadi.
export async function fakeSupabase({ delay = 0, port = 0 } = {}) {
  const rows = new Map(), seen = new Map(), sockets = new Set(), stats = { broadcasts: 0, delivered: 0, bytes: 0, conflicts: 0, requests: 0 };
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (delay) await new Promise(r => setTimeout(r, Math.random() * delay));
    const url = new URL(req.url, 'http://x'), body = raw ? JSON.parse(raw) : null;
    const send = (code, v) => { const t = v === undefined ? '' : JSON.stringify(v); stats.bytes += t.length; stats.requests++; res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(t); };
    if (req.headers.apikey !== SECRET) return send(401, { code: '42501', message: 'permission denied' });
    if (url.pathname === '/realtime/v1/api/broadcast') {
      for (const m of body.messages) {
        stats.broadcasts++;
        for (const s of sockets) if (s.topics.has('realtime:' + m.topic)) { stats.delivered++; s.send({ topic: 'realtime:' + m.topic, event: 'broadcast', payload: { type: 'broadcast', event: m.event, payload: m.payload }, ref: null }); }
      }
      return send(202);
    }
    if (url.pathname === '/rest/v1/rpc/lentera_create') {
      if (rows.has(body.p_code)) return send(200, 'taken');
      rows.set(body.p_code, { data: body.p_data, version: 1 });
      return send(200, 'ok');
    }
    if (url.pathname === '/rest/v1/rpc/lentera_touch') {
      if (!rows.has(body.p_code)) return send(200, []);
      if (!seen.has(body.p_code)) seen.set(body.p_code, new Map());
      const s = seen.get(body.p_code).set(body.p_who, Date.now());
      return send(200, [...s].filter(([, t]) => Date.now() - t < 60e3).map(([w]) => w));
    }
    if (url.pathname === '/rest/v1/lentera_rooms') {
      const code = url.searchParams.get('code')?.slice(3), row = rows.get(code), v = url.searchParams.get('version');
      if (req.method === 'GET') return send(200, row ? [row] : []);
      if (req.method === 'DELETE') { rows.delete(code); seen.delete(code); return send(204); }
      if (!row || v !== 'eq.' + row.version) { stats.conflicts++; return send(200, []); }
      rows.set(code, { data: body.data, version: body.version });
      return send(200, [{ version: body.version }]);
    }
    send(404, {});
  });
  server.on('upgrade', (req, sock) => {
    if (new URL(req.url, 'http://x').searchParams.get('apikey') !== PUBLIC) return sock.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const c = { topics: new Set(), buf: Buffer.alloc(0), send: m => sock.write(frame(JSON.stringify(m))), drop: () => sock.destroy() };
    sockets.add(c);
    sock.on('data', d => {
      c.buf = Buffer.concat([c.buf, d]);
      for (const f of frames(c)) {
        if (f.op === 8) { sock.end(Buffer.from([0x88, 0])); return; }
        if (f.op !== 1) continue;
        const m = JSON.parse(f.text);
        if (m.event === 'phx_join') c.topics.add(m.topic);
        c.send({ topic: m.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: m.ref });
      }
    });
    sock.on('close', () => sockets.delete(c)); sock.on('error', () => sockets.delete(c));
  });
  await new Promise(r => server.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, stats, sockets, rows, close() { for (const s of sockets) s.drop(); server.closeAllConnections(); server.close(); } };
}
