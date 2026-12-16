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
async function toVote({ host, act, state }) {
  await act(host, 'deal'); await act(host, 'night');
  for (let i = 0; i < 40; i++) {
    const { view: v } = await state(host);
    if (v.phase === 'day') break;
    if (['pick', 'narrator'].includes(v.step.type) && !v.step.done) await act(host, 'pick', { ids: v.step.targets.slice(0, v.step.count) });
    await act(host, 'next');
  }
  assert.equal((await act(host, 'openVote')).view.phase, 'vote');
}

for (const kind of ['memori', 'supabase']) {
  test(`${kind}: 12 pemain masuk, siap, dan vote bersamaan tanpa ada yang hilang`, async () => {
    const fake = kind === 'supabase' ? await fakeSupabase({ delay: 25 }) : null;
    const store = fake ? supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }) : memoryStore();
    try {
      const call = client(store), p = await party(call, 12);
      assert(p.joined.every(j => j.status === 200));
      assert.equal((await p.state(p.host)).view.players.length, 12);
      await p.act(p.host, 'deal');
      await Promise.all(p.tokens.map(t => p.act(t, 'ready')));
      assert.equal((await p.state(p.host)).view.ready.length, 12);
      await toVote(p);
      for (let round = 0; round < 5; round++) {
        const views = await Promise.all(p.tokens.map(async t => ({ t, v: (await p.state(t)).view })));
        const can = views.filter(x => x.v.me.canVote), alive = views[0].v.players.filter(q => q.alive);
        const want = Object.fromEntries(can.map((x, i) => [x.v.me.id, alive[(i + round) % alive.length].id]));
        const got = await Promise.all(can.map(x => p.act(x.t, 'vote', { id: want[x.v.me.id] })));
        assert(got.every(g => g.status === 200), JSON.stringify(got.find(g => g.status !== 200)));
        assert.deepEqual({ ...(await p.state(p.host)).view.vote.picks }, want);
      }
        } finally { fake?.close(); }
  });
}

test('hitung mundur menutup vote sendiri, sekali saja, walau semua HP bertanya bersamaan', async () => {
  const fake = await fakeSupabase({ delay: 15 }), call = client(supabaseStore({ url: fake.url, secret: SECRET, publishable: PUBLIC }));
  try {
    const p = await party(call, 8);
    await toVote(p);
    await p.act(p.host, 'countdown');
    const row = [...fake.rows.values()][0];
    row.data.game.vote.closesAt = Date.now() - 1;
    const all = await Promise.all([p.host, ...p.tokens].map(t => p.state(t)));
    assert(all.every(a => a.view.phase === 'result' || a.view.phase === 'end'));
    assert.equal(all[0].view.history.filter(h => h.title.startsWith('Vote')).length, 1);
    assert.equal((await p.act(p.tokens[0], 'vote', { id: 'skip' })).status, 400);
  } finally { fake.close(); }
});

test('tanpa token tidak ada yang bisa melihat atau mengubah ruang', async () => {
  const store = memoryStore(), call = client(store), p = await party(call, 5);
  assert.equal((await call('state', { code: p.code })).status, 401);
  assert.equal((await call('act', { code: p.code, type: 'deal' }, 'salah')).status, 401);
  assert.equal((await call('state', { code: 'ZZZZ' }, p.host)).status, 404);
  assert.equal((await call('state', { code: "A'&x" }, p.host)).status, 404);
  assert.equal((await call('entah', {}, p.host)).status, 404);
  assert.equal((await p.act(p.tokens[0], 'deal')).status, 400);
  await p.act(p.host, 'deal');
  const text = JSON.stringify(await p.state(p.tokens[0]));
  assert(!text.includes(p.host) && p.tokens.every(t => !text.includes(t)), 'token bocor');
  assert(!/"(roles|decoys|log)":/.test(text), 'rahasia bocor');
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
    await sleep(450); let n = news;
    await p.act(p.host, 'deal'); await until(() => news > n);
    for (const s of fake.sockets) s.drop();
    await until(() => status.at(-1) === false); await until(() => status.at(-1) === true);
    await sleep(450); n = news;
    await p.act(p.host, 'night'); await until(() => news > n);
  } finally { l?.close(); fake.close(); }
});
