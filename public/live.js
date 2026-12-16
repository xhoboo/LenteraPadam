// Mendengarkan kabar "ada perubahan" dari Supabase Realtime. Isinya kosong: data tetap diambil lewat server,
// jadi tidak ada rahasia yang lewat sini. Protokol: supabase.com/docs/guides/realtime/protocol
export function listen({ url, key, topic }, onNews, onStatus = () => {}) {
  const name = 'realtime:' + topic;
  let ws, beat, retry, wait = 1000, ref = 0, joinRef, waiting = null, closed = false;

  function open() {
    if (closed) return;
    const s = ws = new WebSocket(`${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`);
    const send = (topic, event, payload, extra) => s.send(JSON.stringify({ topic, event, payload, ref: String(++ref), ...extra }));
    s.onopen = () => {
      joinRef = String(ref + 1);
      send(name, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }, { join_ref: joinRef });
      waiting = null;
      clearInterval(beat);
      beat = setInterval(() => {
        if (waiting) return s.close(); // detak sebelumnya tidak dijawab, berarti sambungan sudah mati
        send('phoenix', 'heartbeat', {});
        waiting = String(ref);
      }, 20000);
    };
    s.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic === 'phoenix') { if (m.ref === waiting) waiting = null; return; }
      if (m.topic !== name) return;
      if (m.event === 'broadcast') onNews();
      else if (m.event === 'phx_reply' && m.ref === joinRef) {
        if (m.payload?.status !== 'ok') return s.close();
        wait = 1000; onStatus(true); onNews(); // ambil yang mungkin terlewat sebelum tersambung
      } else if (m.event === 'phx_error' || m.event === 'phx_close') s.close();
    };
    s.onclose = () => {
      if (s !== ws) return;
      clearInterval(beat);
      onStatus(false);
      if (closed) return;
      retry = setTimeout(open, wait * (0.7 + Math.random() * 0.6));
      wait = Math.min(wait * 2, 30000);
    };
  }
  open();
  return {
    wake() { if (!closed && ws.readyState > 1) { clearTimeout(retry); wait = 1000; open(); } },
    close() { closed = true; clearTimeout(retry); clearInterval(beat); ws.close(); },
  };
}
