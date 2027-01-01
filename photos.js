/*
  Headspace: photos on this device. Each photo is its own file in OneDrive. Here is a copy
  (IndexedDB), so that a photo can be seen again without internet and waits here until it is uploaded.
  A record is { id, data, thumb, used }, with JPEG files as ArrayBuffers. data is null when only the
  small picture is left.
*/
(() => {
  const DB = 'headspace-photos', KEEP = 60;
  let opening = null;
  function open() {
    opening = opening || new Promise((done, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => { r.result.onclose = () => { opening = null; }; done(r.result); };
      r.onerror = () => { opening = null; no(r.error); };
    });
    return opening;
  }
  async function run(mode, work) {
    const db = await open();
    return new Promise((done, no) => {
      const t = db.transaction('photos', mode), r = work(t.objectStore('photos'));
      t.oncomplete = () => done(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error('photos'));
    });
  }
  // On a borrowed computer: only in the memory of the page. Returns the same functions.
  function forget() {
    const all = new Map();
    return Object.assign(globalThis.HeadspacePhotos, { get: async (id) => all.get(id), put: async (r) => { all.set(r.id, r); }, del: async (id) => { all.delete(id); }, trim: async () => {} });
  }

  const get = (id) => run('readonly', (s) => s.get(id));
  const put = (rec) => run('readwrite', (s) => s.put(rec));
  const del = (id) => run('readwrite', (s) => s.delete(id));
  // Keeps the large copies that were used last. needed: ids that are not uploaded yet, which always stay.
  function trim(needed) {
    return run('readwrite', (s) => {
      const all = s.getAll();
      all.onsuccess = () => all.result.filter((r) => r.data && !needed.includes(r.id)).sort((a, b) => b.used - a.used).slice(KEEP)
        .forEach((r) => s.put(Object.assign(r, { data: null })));
    });
  }

  // Draws the picture again as a JPEG. That also leaves out hidden data such as where it was taken.
  async function jpeg(source, longest, quality) {
    const k = Math.min(1, longest / Math.max(source.width, source.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(source.width * k)); c.height = Math.max(1, Math.round(source.height * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(source, 0, 0, c.width, c.height);
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', quality));
    c.width = c.height = 0;
    if (!blob || blob.type !== 'image/jpeg') throw new Error('image');
    return blob.arrayBuffer();
  }
  const MAX = 1.1e6;
  // Large enough for small print, about 1 MB at most.
  async function shrink(file) {
    const b = await createImageBitmap(file);
    try {
      let data;
      for (const [size, q] of [[2600, 0.82], [2600, 0.68], [2200, 0.62], [1800, 0.55]]) { data = await jpeg(b, size, q); if (data.byteLength <= MAX) break; }
      return { data, thumb: await jpeg(b, 180, 0.75) };
    } finally { b.close(); }
  }
  async function thumb(data) {
    const b = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
    try { return await jpeg(b, 180, 0.75); } finally { b.close(); }
  }
  globalThis.HeadspacePhotos = { get, put, del, trim, shrink, thumb, jpeg, forget };
})();
