import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/api.js';
import { memoryStore } from '../lib/store-memory.js';
import { supabaseStore } from '../lib/store-supabase.js';
import { listen } from '../public/live.js';
import { fakeSupabase, SECRET, PUBLIC } from '../dev/fake-supabase.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const client = store => async (action, body = {}, token = '') => {
  const res = await handle(new Request('http://x/api/' + action, { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify(body) }), store);
  return { status: res.status, ...(await res.json()) };
};
async function party(call, n) {
  const { code, token: host } = await call('create');
  // Semua masuk bersamaan.
  const joined = await Promise.all(Array.from({ length: n }, (_, i) => call('join', { code, name: 'P' + i })));
  const tokens = joined.map(j => j.token);
  const act = (token, type, extra) => call('act', { code, type, ...extra }, token), state = token => call('state', { code }, token);
  return { code, host, tokens, joined, act, state };
}
for (const kind of ['memori', 'supabase']) {
  test(`${kind}: 12 pemain masuk, siap, dan memilih kutukan bersamaan tanpa ada yang hilang`, async () => {
    const fake = kind === 'supabase' ? await fakeSupabase({ delay: 25 }) : null;
    const store = fake ? supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }) : memoryStore();
    try {
      const call = client(store), p = await party(call, 12);
      assert(p.joined.every(j => j.status === 200));
      const ready = await Promise.all(p.tokens.map(t => p.act(t, 'ready')));
      assert(ready.every(x => x.status === 200), JSON.stringify(ready.find(x => x.status !== 200)));
      assert.equal((await p.state(p.host)).view.players.filter(x => x.ready).length, 12);
      await p.act(p.host, 'apply'); await p.act(p.host, 'deal');
      // Semua pemain dijadikan arwah, lalu memilih bersamaan.
      const { room, version } = await store.read(p.code), g = room.game;
      Object.assign(g, { phase: 'night', night: 2, step: { k: 'arwah', type: 'ghosts', actors: g.ids, targets: g.ids, picks: {} }, queue: ['X'] });
      assert(await store.write(p.code, room, version));
      for (let round = 0; round < 5; round++) {
        const want = Object.fromEntries(room.players.map((x, i) => [x.id, g.ids[(i + round) % 12]]));
        const got = await Promise.all(room.players.map(x => p.act(x.token, 'curse', { id: want[x.id] })));
        assert(got.every(x => x.status === 200), JSON.stringify(got.find(x => x.status !== 200)));
        assert.deepEqual({ ...(await p.state(p.host)).view.step.picks }, want);
      }
    } finally { fake?.close(); }
  });
}

test('tanpa token tidak ada yang bisa melihat atau mengubah ruang', async () => {
  const store = memoryStore(), call = client(store), p = await party(call, 5);
  assert.equal((await call('state', { code: p.code })).status, 401);
  assert.equal((await call('act', { code: p.code, type: 'deal' }, 'salah')).status, 401);
  assert.equal((await call('state', { code: 'ZZZZ' }, p.host)).status, 404);
  assert.equal((await call('state', { code: "A'&x" }, p.host)).status, 404);
  assert.equal((await call('entah', {}, p.host)).status, 404);
  assert.equal((await p.act(p.tokens[0], 'deal')).status, 400);
  assert.equal((await p.act(p.tokens[0], 'apply')).status, 400);
  await p.act(p.host, 'apply'); await p.act(p.host, 'deal');
  for (const token of p.tokens) {
    const res = await p.state(token), text = JSON.stringify(res);
    assert(!text.includes(p.host) && p.tokens.every(t => !text.includes(t)), 'token bocor');
    assert(!/"(roles|log|effects)":/.test(text), 'rahasia bocor');
    assert.equal(text.includes('"decoys":'), res.view.me.role === 'X', 'kedok hanya untuk Sang Gelap');
  }
});

test('kunci rahasia Supabase tidak pernah ikut terkirim', async () => {
  const fake = await fakeSupabase(), store = supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }), call = client(store);
  try {
    const p = await party(call, 5);
    for (const t of [p.host, p.tokens[0]]) assert(!JSON.stringify(await p.state(t)).includes(SECRET));
    const cek = await (await handle(new Request('http://x/api/cek'), store)).json();
    assert.equal(cek.siap, true); assert(!JSON.stringify(cek).includes('sb_'));
    const rusak = await (await handle(new Request('http://x/api/cek'), supabaseStore({ url: fake.url, secret: 'salah', publishable: PUBLIC }))).json();
    assert.equal(rusak.database, false); assert.equal(rusak.siap, false);
  } finally { fake.close(); }
});

test('database mati menghasilkan pesan yang jelas, bukan layar rusak', async () => {
  const r = await client(supabaseStore({ url: 'http://127.0.0.1:1', secret: SECRET, publishable: PUBLIC }))('create');
  assert.equal(r.status, 503); assert.match(r.error, /belum siap/);
});

test('kabar Realtime sampai ke HP dan tersambung lagi setelah putus', { skip: typeof WebSocket === 'undefined' }, async () => {
  const fake = await fakeSupabase(), store = supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }), call = client(store);
  let news = 0; const status = [];
  const until = async f => { for (let i = 0; i < 100 && !f(); i++) await sleep(50); assert(f()); };
  let l;
  try {
    const p = await party(call, 5), { live } = await p.state(p.tokens[0]);
    l = listen(live, () => news++, up => status.push(up));
    await until(() => status.at(-1) === true);
    await p.act(p.host, 'apply'); await sleep(450); let n = news;
    await p.act(p.host, 'deal'); await until(() => news > n);
    for (const s of fake.sockets) s.drop();
    await until(() => status.at(-1) === false); await until(() => status.at(-1) === true);
    await sleep(450); n = news;
    await p.act(p.host, 'night'); await until(() => news > n);
  } finally { l?.close(); fake.close(); }
});
