// Penyimpanan di Supabase lewat REST biasa, tanpa paket tambahan.
const env = (...names) => names.map(n => process.env[n]).find(Boolean)?.trim();

export function supabaseStore({
  url = env('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL'),
  secret = env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
  publishable = env('SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'),
} = {}) {
  url = url?.replace(/\/(rest\/v1\/?)?$/, '');
  // Kunci lama berbentuk JWT juga perlu dikirim sebagai Authorization. Kunci baru (sb_secret_...) tidak boleh.
  const auth = { apikey: secret, ...(secret?.startsWith('eyJ') ? { Authorization: `Bearer ${secret}` } : {}) };

  async function call(path, { method = 'GET', body, headers } = {}) {
    if (!url || !secret) throw new Error('SUPABASE_URL atau SUPABASE_SECRET_KEY belum diisi.');
    const res = await fetch(url + path, { method, signal: AbortSignal.timeout(8000), headers: { ...auth, 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status} di ${path.split('?')[0]}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }
  const rpc = (name, body) => call(`/rest/v1/rpc/${name}`, { method: 'POST', body });
  const ping = topic => call('/realtime/v1/api/broadcast', { method: 'POST', body: { messages: [{ topic, event: 'berubah', payload: {} }] } });

  return {
    // Dikirim ke HP anggota ruang. Kunci publishable memang aman dibuka, dan tabelnya tetap tertutup untuk kunci ini.
    live: url && publishable ? { url, key: publishable } : null,
    ping,
    create: room => rpc('lentera_create', { p_code: room.code, p_data: room }),
    touch: (code, who) => rpc('lentera_touch', { p_code: code, p_who: who }),
    async read(code) {
      const [row] = await call(`/rest/v1/lentera_rooms?code=eq.${code}&select=data,version`);
      return row ? { room: row.data, version: row.version } : null;
    },
    async write(code, room, version) {
      const rows = await call(`/rest/v1/lentera_rooms?code=eq.${code}&version=eq.${version}&select=version`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { data: room, version: version + 1, updated_at: new Date().toISOString() },
      });
      return rows.length === 1;
    },
    remove: code => call(`/rest/v1/lentera_rooms?code=eq.${code}`, { method: 'DELETE' }),
    // Dipakai halaman /api/cek sesudah memasang. Hanya menyebut bagian yang bermasalah, tidak pernah isi kuncinya.
    async check() {
      const out = { SUPABASE_URL: !!url, SUPABASE_SECRET_KEY: !!secret, SUPABASE_PUBLISHABLE_KEY: !!publishable };
      const tests = {
        database: async () => { await rpc('lentera_touch', { p_code: '----', p_who: 'cek' }); await this.read('ZZZZ'); },
        realtime: () => ping('lentera-cek'),
        // Kunci yang dikirim ke HP harus ditolak saat mencoba membuka tabel.
        rahasia_tertutup: async () => {
          const res = await fetch(`${url}/rest/v1/lentera_rooms?select=code&limit=1`, { headers: { apikey: publishable }, signal: AbortSignal.timeout(8000) });
          if (![401, 403].includes(res.status)) throw new Error(`Tabel menjawab ${res.status} untuk kunci publishable. Jalankan ulang supabase/schema.sql.`);
        },
      };
      for (const [name, run] of Object.entries(tests)) {
        try { await run(); out[name] = true; } catch (e) { console.error(e.message); out[name] = false; }
      }
      out.siap = Object.values(out).every(Boolean);
      return out;
    },
  };
}
