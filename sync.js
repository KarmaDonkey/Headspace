/*
  Headspace merge rules. No network and no page here, so they can be tested
  with "node --test". Every field has its own clock (m: when it was last
  changed), so changes made on two devices are combined field by field and
  step by step. The newest change to the same field wins. Removed things leave
  a time stamp for 180 days, so another device does not bring them back.

  There are two kinds of file. The personal one holds a person's private notes,
  and how that person sees the shared ones (views). The family one holds the
  shared notes, without anything about how someone sees them.
*/
(() => {
  const FIELDS = ['title', 'note', 'at', 'archived', 'kept', 'hidden', 'collapsed', 'order', 'ack', 'ring'];
  // How one person sees a note. Never in the family file. ack: alarms up to this time have been
  // answered with OK. ring: 'yes' or 'no', whether alarms on a shared note may sound for this person.
  const VIEW = ['hidden', 'collapsed', 'order', 'ack', 'ring'];
  const STEP_FIELDS = ['t', 'done', 'end'];
  const KEEP = 180 * 864e5;
  const ID = /^[a-z0-9]{1,40}$/i;
  const goodId = (v) => typeof v === 'string' && ID.test(v) && !(v in {});
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const str = (v) => (typeof v === 'string' ? v : '');
  const num = (v) => (Number.isFinite(v) && Math.abs(v) < 8.64e15 ? v : 0);
  const objects = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object');
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const text = (v) => JSON.stringify(v) || '';
  const byId = (list) => new Map(list.map((x) => [x.id, x]));
  const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // The same old text gets the same id on every device.
  function hash(s) {
    let h = 0xcbf29ce484222325n;
    for (const c of new TextEncoder().encode(s)) h = ((h ^ BigInt(c)) * 0x100000001b3n) & 0xffffffffffffffffn;
    return h.toString(36);
  }
  function clocks(v, names) {
    const out = {};
    if (v && typeof v === 'object') for (const k of names) if (num(v[k]) > 0) out[k] = v[k];
    return out;
  }
  function stamps(v) {
    const out = {};
    if (v && typeof v === 'object') for (const k of Object.keys(v).sort()) if (goodId(k) && num(v[k]) > 0) out[k] = v[k];
    return out;
  }
  // Steps and log lines from before v1.2 have no ids.
  function nameParts(it) {
    const used = new Set([...it.steps, ...it.log].map((x) => x.id).filter(goodId));
    const name = (prefix, s) => { let n = 0, id; do id = prefix + hash(s) + 'n' + n++; while (used.has(id)); used.add(id); return id; };
    let p = -1;
    it.steps.forEach((s, i) => {
      if (!goodId(s.id)) s.id = name('s', s.t);
      if (!Number.isFinite(s.p)) {
        // A step put between two others gets a place between theirs, close to the one above:
        // then many steps written one after the other also fit.
        const next = it.steps.slice(i + 1).find((x) => Number.isFinite(x.p));
        s.p = !next ? p + 1 : !i ? next.p - 1 : it.steps[i - 1].p + (next.p - it.steps[i - 1].p) / 8;
      }
      p = Math.max(p, s.p);
      s.m = s.m || {};
    });
    for (const e of it.log) if (!goodId(e.id)) e.id = name('e', e.ts + (e.note ? 'n' : 'l') + e.text);
  }

  // Photos: { id, ts }. The picture is a file of its own. A photo is added or removed, never changed.
  function cleanPhotos(v) {
    const seen = new Set();
    return objects(v).filter((p) => goodId(p.id) && num(p.ts) > 0 && !seen.has(p.id) && seen.add(p.id)).map((p) => ({ id: p.id, ts: p.ts }));
  }

  // Places that were looked up: { id, ts, q (what was searched for), name, address, phone, hours, web, src }.
  const PLACE = { q: 100, name: 120, address: 200, phone: 40, hours: 600, web: 500, src: 500 };
  function cleanPlaces(v) {
    const seen = new Set();
    return objects(v).filter((p) => goodId(p.id) && num(p.ts) > 0 && str(p.name).trim() && !seen.has(p.id) && seen.add(p.id)).map((p) => {
      const o = { id: p.id, ts: p.ts }; if (num(p.at) > 0) o.at = p.at; // at: when the details were found, if they came from another note
      for (const [k, n] of Object.entries(PLACE)) { const s = str(p[k]).trim().slice(0, n); if (s && (!/^(web|src)$/.test(k) || /^https?:\/\/[^\s"<>]+$/i.test(s))) o[k] = s; }
      return o;
    });
  }
  // Where the person lives, for looking up places: { ts, town }. An empty town when it was taken away.
  const cleanHome = (v) => (v && typeof v === 'object' && num(v.ts) > 0 ? { ts: v.ts, town: str(v.town).trim().slice(0, 80) } : null);

  // The connection to Shoppinglist: { ts, url, key, code }, or { ts, none }. Checked in shopping.js before it is used.
  function cleanShop(v) {
    if (!v || typeof v !== 'object' || !(num(v.ts) > 0)) return null;
    if (v.none === true) return { ts: v.ts, none: true };
    return str(v.url) && str(v.key) && str(v.code) ? { ts: v.ts, url: v.url.slice(0, 200), key: v.key.slice(0, 1000), code: v.code.slice(0, 200) } : null;
  }

  // A whole, safe item from saved or imported data. null when it cannot be one.
  function clean(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const title = str(p.title).trim();
    if (!title) return null;
    const it = {
      id: goodId(p.id) ? p.id : uid(), created: num(p.created) || Date.now(), title, note: str(p.note),
      steps: objects(p.steps).filter((s) => str(s.t)).map((s) => ({
        id: s.id, p: s.p, t: s.t, done: s.done === true, min: Math.max(0, num(s.min)), end: num(s.end),
        rang: s.rang === true, m: clocks(s.m, ['born', ...STEP_FIELDS])
      })),
      at: num(p.at), rang: p.rang === true,
      log: objects(p.log).map((e) => {
        const o = { id: e.id, ts: num(e.ts), text: str(e.text) };
        if (e.note === true) o.note = true;
        if (num(e.u) > 0) o.u = e.u;
        return o;
      }),
      m: clocks(p.m, ['born', ...FIELDS]), gone: stamps(p.gone)
    };
    const photos = cleanPhotos(p.photos); if (photos.length) it.photos = photos;
    const places = cleanPlaces(p.places); if (places.length) it.places = places;
    if (num(p.archived) > 0) it.archived = p.archived;
    if (num(p.kept) > 0) it.kept = p.kept;
    if (p.hidden === true) it.hidden = true;
    if (p.collapsed === true) it.collapsed = true;
    if (Number.isFinite(p.order)) it.order = p.order;
    if (num(p.ack) > 0) it.ack = p.ack;
    if (p.ring === 'yes' || p.ring === 'no') it.ring = p.ring;
    if (p.shared === true) it.shared = true;
    if (p.by && typeof p.by === 'object' && str(p.by.id)) it.by = { id: p.by.id.slice(0, 100), name: str(p.by.name).slice(0, 80) };
    nameParts(it);
    return it;
  }

  const latestStep = (s) => Math.max(0, ...Object.values(s.m || {}));
  // Answering an alarm is not a change to the note, so it never brings back a deleted one.
  const latest = (it) => Math.max(it.created || 0, ...Object.entries(it.m || {}).filter(([k]) => k !== 'ack' && k !== 'ring').map(([, v]) => v), ...Object.values(it.gone || {}),
    ...it.steps.map(latestStep), ...(it.log || []).map((e) => Math.max(e.ts || 0, e.u || 0)), ...(it.photos || []).map((p) => p.ts), ...(it.places || []).map((p) => p.ts));

  // Marks what changed since prev (the item as it was last saved).
  function stamp(prev, it, now) {
    it.m = it.m || {}; it.gone = it.gone || {}; it.log = it.log || [];
    const tick = (m, k) => { m[k] = Math.max(now, (m[k] || 0) + 1); };
    if (!prev) { nameParts(it); it.m.born = now; return it; }
    const oldSteps = byId(prev.steps), oldLog = byId(prev.log || []);
    for (const s of it.steps) if (!s.id) { s.id = uid(); s.m = { born: now }; }
    for (const e of it.log) if (!e.id) e.id = uid();
    nameParts(it);
    for (const f of FIELDS) if (text(prev[f]) !== text(it[f])) tick(it.m, f);
    for (const s of it.steps) {
      const o = oldSteps.get(s.id);
      if (o) for (const f of STEP_FIELDS) if (text(o[f]) !== text(s[f])) tick(s.m, f);
    }
    for (const e of it.log) { const o = oldLog.get(e.id); if (o && o.text !== e.text) tick(e, 'u'); }
    const here = new Set([...it.steps, ...it.log].map((x) => x.id));
    for (const o of prev.steps) if (!here.has(o.id)) it.gone[o.id] = Math.max(now, latestStep(o) + 1);
    for (const o of prev.log || []) if (!here.has(o.id)) it.gone[o.id] = Math.max(now, (o.u || o.ts || 0) + 1);
    for (const k of ['photos', 'places']) {
      const left = new Set((it[k] || []).map((p) => p.id));
      for (const o of prev[k] || []) if (!left.has(o.id)) it.gone[o.id] = Math.max(now, o.ts + 1);
      if (it[k] && !it[k].length) delete it[k];
    }
    return it;
  }

  // Newest wins; equal clocks are settled the same way on every device.
  function pick(a, b, f) {
    const x = (a.m || {})[f] || 0, y = (b.m || {})[f] || 0;
    if (x !== y) return x > y ? a : b;
    return text(a[f]) >= text(b[f]) ? a : b;
  }
  function join(a, b) {
    const out = {};
    for (const k of [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].sort()) out[k] = Math.max((a || {})[k] || 0, (b || {})[k] || 0);
    return out;
  }
  const recent = (map, now) => Object.fromEntries(Object.entries(map).filter(([, ts]) => ts > now - KEEP));

  function mergeStep(a, b) {
    const w = pick(a, b, 't'), min = a.t === b.t ? Math.max(a.min, b.min) : w.min;
    return { id: a.id, p: Math.min(a.p, b.p), t: w.t, done: pick(a, b, 'done').done, min, end: pick(a, b, 'end').end, m: join(a.m, b.m) };
  }
  function mergeEntry(a, b) {
    const w = (a.u || 0) !== (b.u || 0) ? ((a.u || 0) > (b.u || 0) ? a : b) : (text(a.text) >= text(b.text) ? a : b);
    return w;
  }
  function union(a, b, both) {
    const out = byId(a);
    for (const x of b) out.set(x.id, out.has(x.id) ? both(out.get(x.id), x) : x);
    return [...out.values()];
  }
  function mergeItem(a, b, now) {
    const out = { id: a.id, created: Math.min(a.created, b.created) };
    for (const f of FIELDS) { const v = pick(a, b, f)[f]; if (v !== undefined) out[f] = v; }
    const gone = join(a.gone, b.gone);
    out.steps = union(a.steps, b.steps, mergeStep).filter((s) => !(gone[s.id] >= latestStep(s) && gone[s.id]));
    out.log = union(a.log || [], b.log || [], mergeEntry).filter((e) => !(gone[e.id] >= (e.u || e.ts)));
    const photos = union(a.photos || [], b.photos || [], (x, y) => (x.ts >= y.ts ? x : y)).filter((p) => !(gone[p.id] >= p.ts));
    if (photos.length) out.photos = photos;
    const places = union(a.places || [], b.places || [], (x, y) => (x.ts !== y.ts ? (x.ts > y.ts ? x : y) : text(x) >= text(y) ? x : y)).filter((p) => !(gone[p.id] >= p.ts));
    if (places.length) out.places = places;
    out.m = join(a.m, b.m); out.gone = recent(gone, now);
    const by = [a.by, b.by].filter(Boolean).sort((x, y) => order(text(x), text(y)))[0];
    if (by) out.by = by;
    return out;
  }

  // One fixed form, without what belongs to a single device (whether an alarm has rung).
  function plain(it, family) {
    const out = { id: it.id, created: it.created };
    for (const f of FIELDS) if (it[f] !== undefined && it[f] !== false && !(family && VIEW.includes(f))) out[f] = it[f];
    out.steps = it.steps.map((s) => ({ id: s.id, p: s.p, t: s.t, done: s.done, min: s.min, end: s.end, m: join(s.m) })).sort((x, y) => x.p - y.p || order(x.id, y.id));
    out.log = (it.log || []).map((e) => Object.assign({ id: e.id, ts: e.ts, text: e.text }, e.note && { note: true }, e.u && { u: e.u })).sort((x, y) => x.ts - y.ts || order(x.id, y.id));
    if ((it.photos || []).length) out.photos = it.photos.map((p) => ({ id: p.id, ts: p.ts })).sort((x, y) => x.ts - y.ts || order(x.id, y.id));
    if ((it.places || []).length) out.places = cleanPlaces(it.places).sort((x, y) => order(x.id, y.id));
    out.m = join(it.m); out.gone = join(it.gone);
    if (family) { for (const f of VIEW) delete out.m[f]; if (it.by) out.by = { id: it.by.id, name: it.by.name }; }
    return out;
  }

  // How this person sees one shared note: { hidden, collapsed, order, m }.
  function viewOf(it) {
    const out = { m: clocks(it.m, VIEW) };
    if (it.hidden === true) out.hidden = true;
    if (it.collapsed === true) out.collapsed = true;
    if (Number.isFinite(it.order)) out.order = it.order;
    if (num(it.ack) > 0) out.ack = it.ack;
    if (it.ring === 'yes' || it.ring === 'no') out.ring = it.ring;
    return out;
  }
  function mergeViews(a, b) {
    const out = {};
    for (const id of [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].sort()) {
      const x = (a || {})[id] || (b || {})[id], y = (b || {})[id] || x, v = {};
      for (const f of VIEW) { const w = pick(x, y, f)[f]; if (w !== undefined) v[f] = w; }
      v.m = join(x.m, y.m); out[id] = viewOf(v);
    }
    return out;
  }
  // Puts a view on a shared note, in place of the one it had.
  function look(it, view) {
    for (const f of VIEW) { delete it[f]; if (it.m) delete it.m[f]; }
    if (view) { const v = viewOf(view), m = v.m; delete v.m; Object.assign(it, v); it.m = Object.assign(it.m || {}, m); }
    return it;
  }
  // Which family folder a person uses: { ts, driveId, id }, or { ts, none } after leaving.
  const REF = /^[a-z0-9!_-]{1,200}$/i;
  function cleanRef(v) {
    if (!v || typeof v !== 'object' || !(num(v.ts) > 0)) return null;
    if (v.none === true) return { ts: v.ts, none: true };
    return REF.test(str(v.driveId)) && REF.test(str(v.id)) ? { ts: v.ts, driveId: v.driveId, id: v.id } : null;
  }
  // The Claude key that someone lets the family use: { ts, by, key }, or { ts, none } when turned off.
  function cleanClaude(v) {
    if (!v || typeof v !== 'object' || !(num(v.ts) > 0)) return null;
    if (v.none === true) return { ts: v.ts, none: true };
    return /^[\w-]{20,300}$/.test(str(v.key)) ? { ts: v.ts, by: str(v.by).slice(0, 100), key: v.key } : null;
  }
  function newest(a, b, tidy) {
    if (!a || !b) return a || b || null;
    if (a.ts !== b.ts) return a.ts > b.ts ? a : b;
    return text(tidy(a)) >= text(tidy(b)) ? a : b;
  }
  // When the note itself was last changed. How someone sees it does not count.
  function modified(it) {
    const own = Object.entries(it.m || {}).filter(([k]) => k !== 'born' && !VIEW.includes(k)).map(([, v]) => v);
    const log = (it.log || []).filter((e) => e.note || !/^(Hidden|Shown again)$/.test(e.text)).map((e) => Math.max(e.ts || 0, e.u || 0));
    return Math.max(it.created || 0, ...own, ...Object.values(it.gone || {}), ...it.steps.map(latestStep), ...(it.photos || []).map((p) => p.ts), ...(it.places || []).map((p) => p.ts), ...log);
  }

  // a and b: { items: {id: item}, deleted: {id: time} }. Returns new objects.
  function merge(a, b, now) {
    const deleted = recent(join(a.deleted, b.deleted), now), items = {};
    for (const id of [...new Set([...Object.keys(a.items), ...Object.keys(b.items)])].sort()) {
      const x = a.items[id], y = b.items[id];
      const it = mergeItem(x || y, y || x, now);
      if (deleted[id] && deleted[id] >= latest(it)) continue;
      delete deleted[id];
      // The whole item, also when it came from the family file.
      items[id] = copy(plain(it));
      if (it.by) items[id].by = copy(it.by);
    }
    return { items, deleted, views: mergeViews(a.views, b.views), family: newest(a.family, b.family, cleanRef), claude: newest(a.claude, b.claude, cleanClaude), home: newest(a.home, b.home, cleanHome), shop: newest(a.shop, b.shop, cleanShop) };
  }

  // Schema 2: the personal file of someone with a family folder, or a family file with a shared Claude key.
  // Schema 3: there are photos. An older app would drop them, so it must not touch the file.
  // Schema 4: there are places that were looked up, for the same reason. Schema 5: there are notes in Memories.
  function toFile(doc, kind = 'personal') {
    const fam = kind === 'family', ref = fam ? null : cleanRef(doc.family), claude = fam ? cleanClaude(doc.claude) : null;
    const out = { app: 'headspace', kind, schema: ref || claude ? 2 : 1, items: Object.keys(doc.items).sort().map((id) => plain(doc.items[id], fam)), deleted: join(doc.deleted) };
    if (out.items.some((it) => it.photos)) out.schema = 3;
    if (out.items.some((it) => it.places)) out.schema = 4;
    if (out.items.some((it) => it.kept)) out.schema = 5;
    const home = fam ? null : cleanHome(doc.home); if (home) out.home = home;
    const shop = fam ? null : cleanShop(doc.shop); if (shop) out.shop = shop;
    if (ref) { out.views = mergeViews(doc.views); out.family = ref; }
    if (claude) out.claude = claude;
    return out;
  }
  const same = (a, b, kind) => text(toFile(a, kind)) === text(toFile(b, kind));

  // Refuses anything it does not fully understand, so it is never written over.
  function fromFile(data, kind = 'personal') {
    const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
    if (!data || data.app !== 'headspace' || data.kind !== kind || !Array.isArray(data.items)) fail('bad_file');
    if (![1, 2, 3, 4, 5].includes(data.schema)) fail('newer_file');
    const items = {}, views = {};
    for (const p of data.items) {
      const it = clean(p);
      if (!it || it.id !== p.id || items[it.id]) fail('bad_file');
      delete it.shared; if (kind === 'family') look(it, null); else delete it.by;
      items[it.id] = it;
    }
    const two = data.schema > 1, family = two && kind === 'personal' ? cleanRef(data.family) : null, claude = two && kind === 'family' ? cleanClaude(data.claude) : null;
    if (data.schema === 2 && !family && !claude) fail('bad_file');
    if (family && data.views && typeof data.views === 'object') for (const [id, v] of Object.entries(data.views)) if (goodId(id) && v && typeof v === 'object') views[id] = viewOf(v);
    return { items, deleted: stamps(data.deleted), views, family, claude, home: kind === 'personal' ? cleanHome(data.home) : null, shop: kind === 'personal' ? cleanShop(data.shop) : null };
  }

  // Puts back what this device knows about its own alarms (rang: nothing more to show).
  function keepRang(it, mine) {
    const old = byId(mine ? mine.steps : []);
    for (const s of it.steps) { const o = old.get(s.id); s.rang = !!o && o.end === s.end && o.rang === true; }
    it.rang = !!mine && mine.at === it.at && mine.rang === true;
    if (it.archived || it.kept || (it.steps.length && it.steps.every((s) => s.done))) it.rang = true;
    return it;
  }

  // Alarms and timers that have come due and that nobody has answered: [{ id, time, step }].
  function due(items, now) {
    const out = [];
    for (const it of Object.values(items)) {
      if (it.archived || it.kept || (it.shared && it.ring !== 'yes')) continue;
      const open = (time, rang) => time > (it.ack || 0) && time <= now && !rang;
      if (open(it.at, it.rang)) out.push({ id: it.id, time: it.at });
      for (const s of it.steps) if (!s.done && open(s.end, s.rang)) out.push({ id: it.id, time: s.end, step: s.id });
    }
    return out.sort((a, b) => a.time - b.time);
  }
  // What this device has already finished with (also before v1.4) counts as answered everywhere.
  function answered(it, now) {
    const past = [it.rang ? it.at : 0, ...it.steps.map((s) => (s.rang ? s.end : 0))].filter((t) => t > (it.ack || 0) && t <= now);
    if (past.length) it.ack = Math.max(...past);
    return it;
  }

  globalThis.HeadspaceSync = { clean, stamp, merge, mergeItem, toFile, fromFile, same, keepRang, latest, copy, hash, viewOf, look, cleanRef, cleanHome, cleanShop, due, answered, modified, cleanClaude };
})();
