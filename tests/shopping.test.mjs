import test from 'node:test';
import assert from 'node:assert/strict';
import '../shopping.js';
const S = globalThis.HeadspaceShopping, KEY = 'made-up-key-for-the-test-0002', C = { ts: 1, url: 'https://made-up.supabase.co', key: KEY, code: 'Vår lista' };
const blob = (o) => 'shoppinglista-sync-v1:' + Buffer.from(JSON.stringify(o)).toString('base64');
const list = () => ({ activeTrip: { id: 't', date: '2026-12-31', stores: [{ id: 's', name: 'ICA', phone: '1', catOrder: ['x'], items: [{ id: 'a', t: 'Mjölk', qty: null, cat: 'Mejeri', by: 'L', d: false }, { id: 'b', t: 'Bröd', d: true }] }] }, archive: [{ id: 'old' }], members: [{ name: 'L' }], barcodes: { 1: 'x' }, later: 1 });
test('the copied connection', () => {
  assert.deepEqual(S.decode(blob({ u: C.url + '/', k: KEY, c: 'Vår lista' })), C);
  for (const b of ['', 'hello', blob({ u: 'https://evil.example', k: KEY, c: 'x' }), blob({ u: 'http://a.supabase.co', k: KEY, c: 'x' }), blob({ u: C.url, k: KEY })]) assert.equal(S.decode(b), null);
});
test('things are put before the ticked ones, not twice, and the rest is left as it was', () => {
  const d = list(), added = S.put(d, 'ica', [{ t: 'mjölk' }, { t: 'kaffe', qty: '2' }, { t: 'bröd' }], 'K'); assert.deepEqual(added.map((i) => i.t), ['Kaffe', 'Bröd']); assert.deepEqual(d.activeTrip.stores[0].items.map((i) => i.t), ['Mjölk', 'Kaffe', 'Bröd', 'Bröd']);
  S.put(d, 'clas Ohlson', [{ t: 'lampa' }]); assert.equal(d.activeTrip.stores[1].name, 'Clas Ohlson'); assert.deepEqual([d.archive, d.barcodes, d.later, d.activeTrip.stores[0].phone], [[{ id: 'old' }], { 1: 'x' }, 1, '1']);
});
test('lines become things to buy', () => {
  for (const [s, t, qty] of [['mjölk', 'Mjölk', null], ['Köp 2 mjölk', 'Mjölk', '2'], ['- 2 dl grädde', 'Grädde', '2 dl'], ['kaffe, 3', 'Kaffe', '3'], ['Köp Sia vaniljglass', 'Sia vaniljglass', null], ['buy milk', 'Milk', null]]) assert.deepEqual(S.thing(s), { t, qty });
  assert.equal(S.thing('Handla'), null); assert.equal(S.without('Mjölk på ICA', 'ica'), 'Mjölk'); assert.equal(S.without('Medica', 'ica'), 'Medica');
  assert.ok(S.TITLE.test('Handla på ICA') && S.TITLE.test('Inköpslista') && !S.TITLE.test('Köping') && !S.TITLE.test('Behandla'));
});
test('someone else saves at the same time: read again, and nothing is lost', async () => {
  let row = { data: list(), updated_at: 'v1+00:00' }, writes = 0; const old = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const q = new URL(url).searchParams; assert.equal(o.headers.apikey, KEY); assert.equal(q.get('id'), 'eq.Vår lista');
    if (o.method !== 'PATCH') return Response.json([JSON.parse(JSON.stringify(row))]);
    if (++writes === 1) { row.data.activeTrip.stores[0].items.push({ id: 'z', t: 'Ost', d: false }); row.updated_at = 'v2+00:00'; }
    if (q.get('updated_at') !== 'eq.' + row.updated_at) return Response.json([]);
    row = { data: JSON.parse(o.body).data, updated_at: 'v' + writes }; if (writes === 2) row.data.activeTrip.stores[0].items = row.data.activeTrip.stores[0].items.filter((i) => i.t !== 'Kaffe');
    return Response.json([{ id: 1 }]);
  };
  try { assert.deepEqual(await S.add(C, 'ICA', [{ t: 'kaffe' }], 'K', 1), ['Kaffe']); } finally { globalThis.fetch = old; }
  assert.equal(writes, 3); const t = row.data.activeTrip.stores[0].items.map((i) => i.t); assert.ok(t.includes('Ost') && t.includes('Kaffe'));
});
