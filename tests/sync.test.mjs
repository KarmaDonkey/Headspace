import test from 'node:test';
import assert from 'node:assert/strict';
import '../sync.js';
const S = globalThis.HeadspaceSync;
const T = 1.8e12;
const doc = (...items) => ({ items: Object.fromEntries(items.map((i) => [i.id, i])), deleted: {} });
const raw = (o) => S.clean({ id: 'a', created: T, title: 'Soup', steps: [{ t: 'One' }, { t: 'Two' }], ...o });
const edit = (it, now, fn) => { const prev = S.copy(it), next = S.copy(it); fn(next); return S.stamp(prev, next, now); };
const text = (d) => JSON.stringify(S.toFile(d));

test('two people tick different steps: both stay', () => {
  const a = edit(raw(), T + 1, (i) => { i.steps[0].done = true; }), b = edit(raw(), T + 2, (i) => { i.steps[1].done = true; });
  assert.deepEqual(S.merge(doc(a), doc(b), T + 3).items.a.steps.map((s) => s.done), [true, true]);
});
test('newest change to the same field wins, other fields stay', () => {
  const a = edit(raw(), T + 5, (i) => { i.title = 'New'; }), b = edit(raw(), T + 9, (i) => { i.title = 'Newer'; i.note = 'x'; });
  const c = edit(a, T + 20, (i) => { i.at = 5; });
  const m = S.merge(doc(c), doc(b), T + 30).items.a;
  assert.equal(m.title, 'Newer'); assert.equal(m.note, 'x'); assert.equal(m.at, 5);
});
test('a deleted item stays deleted, also with an old device', () => {
  const m = S.merge({ items: {}, deleted: { a: T + 5 } }, doc(raw()), T + 6);
  assert.deepEqual(m.items, {}); assert.equal(m.deleted.a, T + 5);
});
test('a change after the deletion brings the item back', () => {
  const m = S.merge({ items: {}, deleted: { a: T + 5 } }, doc(edit(raw(), T + 9, (i) => { i.title = 'Keep'; })), T + 10);
  assert.equal(m.items.a.title, 'Keep'); assert.deepEqual(m.deleted, {});
});
test('import after a deletion brings the item back', () => {
  const it = S.stamp(null, raw(), T + 9);
  assert.ok(S.merge({ items: {}, deleted: { a: T + 5 } }, doc(it), T + 10).items.a);
});
test('removed steps and notes do not come back', () => {
  const base = raw({ log: [{ ts: T, text: 'hi', note: true }] });
  const a = edit(base, T + 5, (i) => { i.steps.shift(); i.log = []; });
  const m = S.merge(doc(a), doc(base), T + 6).items.a;
  assert.deepEqual(m.steps.map((s) => s.t), ['Two']); assert.equal(m.log.length, 0);
});
test('unarchive and unhide are kept', () => {
  const base = raw({ archived: T, hidden: true });
  const a = edit(base, T + 5, (i) => { delete i.archived; delete i.hidden; });
  const m = S.merge(doc(base), doc(a), T + 6).items.a;
  assert.equal(m.archived, undefined); assert.equal(m.hidden, undefined);
});
test('the same old notes on two devices are not doubled', () => {
  const old = () => raw({ steps: [{ t: 'Same' }, { t: 'Same' }], log: [{ ts: 1, text: 'n', note: true }] });
  const m = S.merge(doc(old()), doc(old()), T + 1).items.a;
  assert.equal(m.steps.length, 2); assert.equal(m.log.length, 1);
});
test('an empty device takes everything and removes nothing', () => {
  const d = doc(raw());
  assert.equal(text(S.merge({ items: {}, deleted: {} }, d, T)), text(d));
});
test('steps added at the same time are both kept, in the same order everywhere', () => {
  const a = edit(raw(), T + 1, (i) => i.steps.push({ t: 'A', done: false, min: 0, end: 0 })), b = edit(raw(), T + 1, (i) => i.steps.push({ t: 'B', done: false, min: 0, end: 0 }));
  const x = S.merge(doc(a), doc(b), T + 2), y = S.merge(doc(b), doc(a), T + 2);
  assert.equal(x.items.a.steps.length, 4); assert.equal(text(x), text(y));
});
test('files it does not understand are refused', () => {
  for (const f of [null, {}, [], { app: 'headspace', kind: 'personal', schema: 1 }, { app: 'headspace', kind: 'personal', schema: 1, items: [null] }, { app: 'headspace', kind: 'personal', schema: 1, items: [{ id: 'a"', title: 'x' }] }])
    assert.throws(() => S.fromFile(f), /bad_file/);
  assert.throws(() => S.fromFile({ app: 'headspace', kind: 'personal', schema: 3, items: [] }), /newer_file/);
  assert.throws(() => S.fromFile({ app: 'headspace', kind: 'personal', schema: 2, items: [] }), /bad_file/);
  assert.throws(() => S.fromFile({ app: 'headspace', kind: 'family', schema: 2, items: [] }, 'family'), /newer_file/);
  assert.throws(() => S.fromFile(S.toFile(doc(raw())), 'family'), /bad_file/);
});
test('the file round trips without loss and without the device\'s own alarm state', () => {
  const d = doc(raw({ at: T, rang: true, order: 0, collapsed: true, log: [{ ts: 1, text: 'n', note: true }] }));
  assert.equal(text(S.fromFile(JSON.parse(text(d)))), text(d)); assert.ok(!text(d).includes('rang'));
});
test('alarms: own state is kept, late arrivals are silent, new ones ring', () => {
  const m = S.merge(doc(raw({ at: T })), doc(), T).items.a;
  assert.equal(S.keepRang(S.copy(m), raw({ at: T, rang: false }), T + 9).rang, false);
  assert.equal(S.keepRang(S.copy(m), null, T + 9).rang, true);
  assert.equal(S.keepRang(S.copy(m), null, T - 9).rang, false);
});
test('devices that edit at random always end up alike', () => {
  let seed = 7; const r = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 150; round++) {
    const dev = [doc(raw()), doc(raw()), doc()]; let now = T;
    for (let k = 0; k < 25; k++) {
      const d = dev[r(3)], ids = Object.keys(d.items); now += r(3);
      const op = r(8), id = ids[r(ids.length || 1)];
      if (op === 0) { const n = 'n' + round + 'x' + k; d.items[n] = S.stamp(null, raw({ id: n, created: now }), now); }
      else if (op === 1 && id) { d.deleted[id] = Math.max(now, S.latest(d.items[id]) + 1); delete d.items[id]; }
      else if (op === 2) { const o = dev[r(3)], m = S.merge(d, o, now); d.items = m.items; d.deleted = m.deleted; }
      else if (id) d.items[id] = edit(d.items[id], now, (i) => {
        if (op === 3) i.title = 'T' + r(5); if (op === 4) i.steps.push({ t: 'S' + r(5), done: false, min: 0, end: 0 });
        if (op === 5 && i.steps.length) i.steps.splice(r(i.steps.length), 1); if (op === 6 && i.steps.length) i.steps[r(i.steps.length)].done = !!r(2);
        if (op === 7) i.log.push({ ts: now, text: 'L' + r(9), note: true });
      });
    }
    const [a, b, c] = dev, one = S.merge(S.merge(a, b, now), c, now), two = S.merge(c, S.merge(b, a, now), now);
    assert.equal(text(one), text(two));
    assert.equal(text(S.merge(one, one, now)), text(one));
    for (const d of dev) assert.equal(text(S.merge(d, one, now)), text(one));
  }
});

const REF = { ts: T, driveId: 'd', id: 'f' };
test('the family file says nothing about how a person sees a note', () => {
  const it = edit(raw(), T + 5, (i) => { i.hidden = true; i.collapsed = true; i.order = 3; i.title = 'New'; });
  it.shared = true; it.by = { id: 'x', name: 'Me' };
  const f = S.toFile(doc(it), 'family'), t = JSON.stringify(f);
  assert.ok(!/hidden|collapsed|order|shared/.test(t), t); assert.deepEqual(f.items[0].by, { id: 'x', name: 'Me' });
  assert.equal(JSON.stringify(S.toFile(S.merge(S.fromFile(f, 'family'), S.fromFile(f, 'family'), T + 6), 'family')), t);
});
test('without a family folder the personal file is the same as in v1.3', () => {
  const f = S.toFile({ ...doc(raw()), views: { a: { hidden: true, m: {} } }, family: null });
  assert.equal(f.schema, 1); assert.deepEqual(Object.keys(f), ['app', 'kind', 'schema', 'items', 'deleted']);
});
test('views and the family folder are merged, the newest wins per field', () => {
  const a = { ...doc(), family: REF, views: { q: { hidden: true, order: 1, m: { hidden: T + 5, order: T + 1 } } } };
  const b = { ...doc(), family: { ts: T + 1, none: true }, views: { q: { order: 2, m: { hidden: T + 2, order: T + 3 } } } };
  const x = S.merge(a, b, T + 9), y = S.merge(b, a, T + 9);
  assert.deepEqual(x.views.q, { m: { hidden: T + 5, order: T + 3 }, hidden: true, order: 2 }); assert.equal(x.family.none, true);
  assert.equal(text(x), text(y)); assert.equal(text(S.fromFile(JSON.parse(text(x)))), text(x));
});
test('a folder reference with strange characters is refused', () => {
  for (const id of ['../x', 'a/b', '', 'a b', 5]) assert.equal(S.cleanRef({ ts: 1, driveId: 'd', id }), null);
  assert.deepEqual(S.cleanRef({ ts: 1, driveId: 'b!aB-_9', id: 'ABC!123' }), { ts: 1, driveId: 'b!aB-_9', id: 'ABC!123' });
});
