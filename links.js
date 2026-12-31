/*
  Headspace: finds web addresses, e-mail addresses and phone numbers in a text.
  Each one is { kind: 'web' | 'mail' | 'phone', text, index, href, label }.
*/
(function () {
  'use strict';
  // Without https:// or www only common endings count, so that a missing space after a full stop seldom makes a link.
  const ENDINGS = 'com|org|net|edu|gov|info|app|dev|io|ai|eu|se|nu|no|dk|fi|de|fr|nl|uk|ch|th';
  const PLACE = '(?::\\d{2,5})?(?:[/?#][^\\s<>"]*)?';
  const LINK = new RegExp([
    '(?<web>https?://[^\\s<>"]+)',
    '(?<mail>(?<![\\p{L}\\d._+-])[\\p{L}\\d_+-][\\p{L}\\d._+-]*@(?:[\\p{L}\\d-]+\\.)+\\p{L}{2,})',
    '(?<www>(?<![\\p{L}\\d@._/-])www\\.(?:[\\p{L}\\d-]+\\.)+\\p{L}{2,}' + PLACE + ')',
    '(?<bare>(?<![\\p{L}\\d@._/-])(?:[\\p{L}\\d][\\p{L}\\d-]*\\.)+(?:' + ENDINGS + ')(?![\\p{L}\\d@_-]|\\.[\\p{L}\\d])' + PLACE + ')'
  ].join('|'), 'giu');
  const PHONE = /(?<![\w-])(?:\+\d{1,3}|0)[\d ()-]{5,16}\d(?![\w-])/g;

  // A full stop, comma or bracket after an address belongs to the sentence.
  function trim(t) {
    for (;;) {
      const c = t.slice(-1);
      if (/[.,;:!?'"»”’*]/.test(c)) t = t.slice(0, -1);
      else if ((c === ')' && t.split(')').length > t.split('(').length) || (c === ']' && t.split(']').length > t.split('[').length)) t = t.slice(0, -1);
      else return t;
    }
  }
  function web(t) {
    let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname) return null;
    // The label always starts with the real site, whatever the rest of the address looks like.
    const rest = u.pathname + u.search === '/' ? '' : u.pathname + u.search;
    return { kind: 'web', href: u.href, label: u.host.replace(/^www\./, '') + (rest.length > 24 ? rest.slice(0, 23) + '…' : rest) };
  }
  function find(text) {
    text = String(text || ''); const out = []; let left = text;
    for (const m of text.matchAll(LINK)) {
      const mail = m.groups.mail, t = mail || trim(m[0]), x = mail ? { kind: 'mail', href: 'mailto:' + encodeURI(t), label: t } : web(t);
      if (!x) continue;
      out.push(Object.assign(x, { text: t, index: m.index }));
      left = left.slice(0, m.index) + 'x'.repeat(t.length) + left.slice(m.index + t.length);
    }
    for (const m of left.matchAll(PHONE)) {
      const n = m[0].replace(/\D/g, '').length; if (n < 7 || n > 15) continue;
      out.push({ kind: 'phone', text: m[0], index: m.index, href: 'tel:' + m[0].replace(/[^+\d]/g, ''), label: m[0] });
    }
    return out.sort((a, b) => a.index - b.index);
  }
  // Every address once, in the order they stand.
  const unique = (list) => list.filter((x, i) => list.findIndex((y) => y.href === x.href) === i);
  globalThis.HeadspaceLinks = { find, unique };
})();
