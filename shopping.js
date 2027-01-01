/*
  Headspace: puts things on the shared list ("Gemensam") in the app Shoppinglist, the way its other helpers do.
  The list is one row in the person's own Supabase project: { activeTrip: { stores: [{ id, name, items, phone }] }, archive, members, barcodes }.
  Everything in the row that is not ours is written back as it was. Shoppinglist works out the category itself.
*/
(() => {
  const fail = (code) => Object.assign(new Error(code), { code });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const tidy = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
  const low = (t) => tidy(t).toLowerCase();

  // What "Kopiera allt" in Shoppinglist gives. null when it is something else.
  function decode(text) {
    try {
      const body = String(text).trim().replace(/^shoppinglista-sync-v1:/, ''), d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))));
      return clean({ ts: 1, url: d.u, key: d.k, code: d.c });
    } catch (e) { return null; }
  }
  // { ts, url, key, code }, or { ts, none } after disconnecting.
  function clean(v) {
    if (!v || typeof v !== 'object' || !(v.ts > 0)) return null;
    if (v.none === true) return { ts: v.ts, none: true };
    const url = String(v.url || '').trim().replace(/\/+$/, ''), key = String(v.key || '').trim(), code = String(v.code || '').trim();
    return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && /^[\w.-]{20,1000}$/.test(key) && code && code.length <= 200 ? { ts: v.ts, url, key, code } : null;
  }

  async function call(c, query, o = {}) {
    let res;
    try {
      res = await fetch(c.url + '/rest/v1/lists?id=eq.' + encodeURIComponent(c.code) + query, Object.assign({ cache: 'no-store', signal: AbortSignal.timeout(20000) }, o,
        { headers: Object.assign({ apikey: c.key, Authorization: 'Bearer ' + c.key }, o.headers) }));
    } catch (e) { throw fail('network'); }
    if (res.status === 401 || res.status === 403) throw fail('refused');
    if (!res.ok) throw fail('answer_' + res.status);
    const rows = await res.json().catch(() => null);
    if (!Array.isArray(rows)) throw fail('answer');
    return rows;
  }
  async function read(c) {
    const [row] = await call(c, '&select=data,updated_at');
    if (!row) throw fail('no_list');
    if (!row.data || !row.data.activeTrip || !Array.isArray(row.data.activeTrip.stores)) throw fail('unknown_form');
    return row;
  }
  const storesOf = (data) => data.activeTrip.stores.filter((s) => s && typeof s.name === 'string').map((s) => ({ name: s.name, phone: typeof s.phone === 'string' ? s.phone.trim() : '', items: (Array.isArray(s.items) ? s.items : []).filter((i) => i && !i.d).map((i) => String(i.t || '')) }));

  // One number that Shoppinglist can call: it keeps only digits and +, so "+46 (0)8" has to lose its (0). '' when there is none.
  function number(text) {
    const t = String(text || '').replace(/\(0\)/g, '').split(/[,;/|\n]|\s(?:or|eller|och|and)\s/i).map((x) => x.replace(/[^\d+() -]/g, '').replace(/\s+/g, ' ').trim()).find((x) => { const n = x.replace(/\D/g, '').length; return n > 4 && n < 16; });
    return t || '';
  }
  // Puts the things in the data, and returns what was really added. The same thing twice is left out.
  // phone: saved for the shop only when it has none. Then .phone is true on what is returned.
  function put(data, store, things, by, phone) {
    const stores = data.activeTrip.stores; let s = stores.find((x) => x && low(x.name) === low(store));
    if (!s) { s = { id: uid(), name: tidy(store), items: [], catOrder: [] }; stores.push(s); }
    if (!Array.isArray(s.items)) s.items = [];
    const added = []; if (phone && !String(s.phone || '').trim()) { s.phone = phone; added.phone = true; }
    for (const t of things) {
      if (!tidy(t.t) || s.items.some((i) => i && !i.d && low(i.t) === low(t.t))) continue;
      const item = { id: uid(), t: tidy(t.t), qty: t.qty || null, by: by || null, d: false }, done = s.items.findIndex((i) => i && i.d);
      s.items.splice(done < 0 ? s.items.length : done, 0, item); added.push(item);
    }
    return added;
  }
  // The list is always saved whole. So it is written only if nobody changed it since it was read, or else read again.
  async function write(c, store, things, by, phone) {
    for (let i = 0; i < 5; i++) {
      const row = await read(c), added = put(row.data, store, things, by, phone);
      if (!added.length && !added.phone) return added;
      const saved = await call(c, '&updated_at=eq.' + encodeURIComponent(row.updated_at) + '&select=id', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ data: row.data, updated_at: new Date().toISOString() }) });
      if (saved.length) return added;
      await new Promise((r) => setTimeout(r, 200 + Math.random() * 400));
    }
    throw fail('busy');
  }
  // wait: a phone that was in the middle of a change can write over ours. So look once more after a moment.
  async function add(c, store, things, by, wait = 2500, phone = '') {
    const added = await write(c, store, things, by, phone);
    if (added.length || added.phone) {
      await new Promise((r) => setTimeout(r, wait));
      try {
        const stores = (await read(c)).data.activeTrip.stores, there = new Set(stores.flatMap((s) => (s && s.items) || []).map((i) => i && i.id));
        const lost = added.length > 0 && !added.some((i) => there.has(i.id)), mine = stores.find((s) => s && low(s.name) === low(store));
        if (lost || added.phone && !(mine && String(mine.phone || '').trim())) await write(c, store, lost ? things : [], by, added.phone ? phone : '');
      } catch (e) { /* it was saved; only the second look failed */ }
    }
    return Object.assign(added.map((i) => i.t), added.phone && { phone: true });
  }

  // ---- From a line in a note to a thing to buy ----
  const BUY = /^(?:(?:jag )?(?:ska|måste|behöver) )?(?:köpa|köp|handla|inhandla|buy|get|purchase)(?![\p{L}])[\s:]*/iu;
  const TITLE = /(?<!\p{L})(?:handla|handlingslista|handlelista|inköp\p{L}*|köpa|köp|shopping\p{L}*|shoppinglista|buy|groceries|grocery)(?!\p{L})/iu;
  // "2 dl grädde", "mjölk, 3" and "- 2 mjölk" have an amount.
  function thing(line) {
    let t = String(line || '').replace(/^\s*[-*•]+\s*/, '').replace(BUY, '').replace(/[.;,]+$/, '').trim(), qty = null, m;
    if ((m = /^(.+),\s*(\d+(?:[.,]\d+)?\s*[a-zåäö]*)$/i.exec(t))) { t = m[1]; qty = m[2]; }
    else if ((m = /^(\d+(?:[.,]\d+)?)\s*(st|x|kg|hg|g|gram|liter|l|dl|cl|ml|paket|pkt|burkar|burk|flaskor|flaska|påsar|påse|rullar|packs?|bottles?|cans?|bags?)?\s+(\p{L}.*)$/iu.exec(t))) { t = m[3]; qty = m[1] + (m[2] && !/^(x|st)$/i.test(m[2]) ? ' ' + m[2] : ''); }
    t = tidy(t);
    return t ? { t, qty } : null;
  }
  // "Köp mjölk på ICA": the shop is not a part of the thing.
  const without = (t, store) => { const cut = low(t).lastIndexOf(low(store)); return cut > 0 && cut + low(store).length === low(t).length && /\s(?:på|hos|från|i|at|from)\s$/i.test(t.slice(0, cut)) ? t.slice(0, cut).replace(/\s\S+\s$/, '') : t; };

  globalThis.HeadspaceShopping = { decode, clean, read, storesOf, number, put, add, thing, without, tidy, low, BUY, TITLE };
})();
