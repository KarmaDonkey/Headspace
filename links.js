/*
  Headspace: finds web addresses, e-mail addresses, phone numbers, street addresses, dates and
  names of places in a text. Each one is { kind, text, index, href, label }, where kind is 'web', 'mail',
  'phone', 'place', 'date' or 'find'. A date also has start, end (ms) and allDay. Nothing is looked up:
  it is only the way a thing is written that decides, so now and then it misses one or takes one too many.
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
  // ---- Maps ----
  // On Apple devices the address opens the Maps app, elsewhere Google Maps.
  const apple = /iPhone|iPad|iPod|Macintosh/.test((globalThis.navigator && navigator.userAgent) || '');
  const map = (q) => (apple ? 'https://maps.apple.com/?q=' : 'https://www.google.com/maps/search/?api=1&query=') + encodeURIComponent(q);
  const CITY = '\\p{Lu}[\\p{L}-]+(?: \\p{Lu}[\\p{L}-]+)?';
  // Storgatan 12 B, 113 45 Stockholm. Not "cykelvägen 3 km".
  const STREET = new RegExp('(?<![\\p{L}\\d])(?:(?:Norra|Södra|Östra|Västra|Stora|Lilla|Gamla|Nya|Övre|Nedre|Sankt|S:t|S:ta|\\p{Lu}[\\p{L}-]+s) )?\\p{L}{2,}(?:gatan|vägen|gränden|gränd|torget|allén|stigen|esplanaden|kajen|leden|backen|väg|gata) \\d{1,4}(?: ?[A-Za-z](?![\\p{L}\\d]))?(?![\\d:.]\\d| ?(?:km|m|min|h|st|kr|tim|timmar|steg)(?!\\p{L}))(?:,? \\d{3} ?\\d{2}(?!\\d)(?: ' + CITY + ')?|, ' + CITY + '| i ' + CITY + ')?', 'gu');
  const ROAD = new RegExp("(?<![\\p{L}\\d])\\d{1,5}(?:/\\d{1,4})?[A-Za-z]? (?:\\p{Lu}[\\p{L}\\d'’.-]* ){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Boulevard|Blvd|Square|Highway|Hwy|Terrace|Parkway)(?!\\p{L})(?:, " + CITY + '){0,2}', 'gu');
  const SOI = new RegExp("(?<![\\p{L}\\d])(?:\\d{1,5}(?:/\\d{1,4})? )?(?:\\p{Lu}\\p{L}+ ){0,2}Soi (?:\\d+|\\p{Lu}\\p{L}+(?: \\d+)?)(?:/\\d+)?(?:, " + CITY + '){0,2}', 'gu');
  // A place with a name: "på Kenny's Gelato", "at Clas Ohlson", "på ICA".
  const WORD = "\\p{Lu}[\\p{L}\\d'’&.-]*[\\p{L}\\d]", CHAIN = "ICA|Coop|Willys|Hemköp|Lidl|IKEA|Ikea|Systembolaget|Apoteket|Biltema|Jula|Elgiganten|Bauhaus|Hornbach|Rusta|McDonald[’']s|Starbucks|7-Eleven";
  const NAMED = new RegExp("(?<=(?<![\\p{L}\\d])(?:[Pp]å|[Tt]ill|[Ff]rån|[Vv]id|[Aa]t|[Ff]rom) )(?!Christmas|Easter|New Year|Svt |SVT )(?:" + WORD + "(?: (?:(?:&|de|la|of) )?" + WORD + ")+|" + WORD + "['’]s|(?:" + CHAIN + ")(?![\\p{L}\\d]))", 'gu');

  // "Restaurang Bombay Taj", also without a word such as "från" before it.
  const VENUE = new RegExp("(?<![\\p{L}\\d])(?:[Rr]estaurang|[Rr]estaurant|[Cc]af[ée]|[Kk]af[ée]|[Pp]izzeria|[Hh]otell?|[Bb]istro|[Kk]onditori)(?: " + WORD + "){1,4}", 'gu');
  // What may be a place, for the search field only: more is accepted, as the person sees it before anything is sent.
  const NEAR = /(?<![\p{L}\d])(?:på|till|från|vid|hos|at|from) ((?:[\p{L}\d][\p{L}\d'’´`&.-]*)(?: [\p{L}\d&][\p{L}\d'’´`&.-]*){0,7})/giu;
  const NOTNAME = /^(?:jobbet|skolan|mamma|pappa|mormor|morfar|farmor|farfar|hemma|mig|dig|oss|er|honom|henne|dem|alla|en|ett|den|det|de|min|mitt|mina|din|ditt|vår|vårt|the|a|an|my|me|you|us|him|her|them|home|work|school|mom|dad|både|måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag|morgonen|kvällen|lunch|middag|stan|\d.*)$/i;
  const STOP = /^(?:kl|klockan|idag|ikväll|imorgon|imorron|i|och|för|med|när|innan|efter|som|om|till|från|på|vid|hos|at|from|to|on|in|and|for|with|when|before|after|today|tonight|tomorrow|är|ska|måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag|\d+)$/i;
  function guess(line) {
    const out = [];
    for (const m of line.matchAll(NEAR)) {
      const w = m[1].split(' '), end = w.findIndex((x) => STOP.test(x)), name = (end < 0 ? w : w.slice(0, end)).slice(0, 4).join(' ').replace(/[.'’&-]+$/, '').trim();
      if (name.length > 1 && !NOTNAME.test(name.split(' ')[0])) out.push(name);
    }
    return out;
  }

  // A kind of place: "ring vårdcentralen", "från veterinären", "Ersboda vårdcentral", "Vårdcentralen Ålidhem".
  const SERVICE = '(?:[Vv]årdcentral|[Tt]andläkare|[Vv]eterinär|[Dd]jursjukhus|[Dd]jurklinik|[Ss]jukhus|[Aa]potek|[Oo]ptiker|[Bb]ilverkstad|[Ff]risör|[Bb]ibliotek|[Åå]tervinningscentral)(?:en|et|n)?(?!\\p{L})';
  const KIND = new RegExp('(?<![\\p{L}\\d])(?!(?:Ring|Ringa|Boka|Till|Från|Hos|Kontakta|Min|Mitt|En|Ett|Ny|Nytt|Byt|Byta) )\\p{Lu}[\\p{L}-]+s? ' + SERVICE + '|(?<!\\p{L})' + SERVICE + '(?: (?:i )?' + CITY + ')|(?<=(?<!\\p{L})(?:på|till|från|vid|hos|[Rr]ing|[Rr]inga|[Kk]ontakta) )' + SERVICE, 'gu');

  // ---- Dates ----
  const MONTHS = [['jan', 'januari', 'january'], ['feb', 'februari', 'february'], ['mar', 'mars', 'march'], ['apr', 'april'], ['maj', 'may'], ['jun', 'juni', 'june'], ['jul', 'juli', 'july'], ['aug', 'augusti', 'august'], ['sep', 'sept', 'september'], ['okt', 'oktober', 'oct', 'october'], ['nov', 'november'], ['dec', 'december']];
  const NAMES = MONTHS.flat().sort((a, b) => b.length - a.length).join('|');
  const DATE = new RegExp('(?<![\\p{L}\\d/.-])(?:(?<iy>20\\d\\d)-(?<im>\\d\\d)-(?<id>\\d\\d)|(?<d>\\d{1,2})(?:st|nd|rd|th|:e)? (?:of )?(?<m>' + NAMES + ')\\.?(?:,? (?<y>20\\d\\d))?|(?<m2>' + NAMES + ')\\.? (?<d2>\\d{1,2})(?:st|nd|rd|th)?(?:,? (?<y2>20\\d\\d))?)(?![\\p{L}\\d/-])', 'giu');
  const CLOCK = /(?<![\p{L}\d])(?:(?:kl\.?|klockan|at|@) ?(\d{1,2})(?:[.:](\d{2}))?(?: ?([ap])\.?m\.?(?!\p{L}))?|(\d{1,2}):(\d{2}))(?![\d:])/giu;
  function clock(s) {
    const all = [...s.matchAll(CLOCK)]; if (all.length !== 1) return null;
    const m = all[0]; let h = +(m[1] || m[4]); const min = +(m[2] || m[5] || 0);
    if (m[3]) { if (h < 1 || h > 12) return null; h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); }
    return h < 24 && min < 60 ? [h, min] : null;
  }
  const two = (n) => String(n).padStart(2, '0');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // One hour, or the whole day when no time is given.
  function event(start, allDay) {
    const d = new Date(start), end = allDay ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : new Date(start + 36e5);
    return { kind: 'date', start, end: end.getTime(), allDay, href: 'date:' + start + (allDay ? 'd' : ''),
      label: d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()) + (allDay ? '' : ' ' + two(d.getHours()) + ':' + two(d.getMinutes())) };
  }
  // A date without a year is the first one after the note was written (since).
  function dated(g, line, since) {
    const day = +(g.id || g.d || g.d2), name = (g.m || g.m2 || '').toLowerCase(), month = g.im ? +g.im - 1 : MONTHS.findIndex((l) => l.includes(name)), from = new Date(since);
    let year = +(g.iy || g.y || g.y2 || 0);
    if (!year) { year = from.getFullYear(); if (new Date(year, month, day) < new Date(year, from.getMonth(), from.getDate())) year++; }
    const time = clock(line), d = new Date(year, month, day, ...(time || [0, 0]));
    return d.getMonth() === month && d.getDate() === day ? event(d.getTime(), !time) : null;
  }

  function find(text, since = Date.now()) {
    text = String(text || ''); const out = []; let left = text;
    for (const m of text.matchAll(LINK)) {
      const mail = m.groups.mail, t = mail || trim(m[0]), x = mail ? { kind: 'mail', href: 'mailto:' + encodeURI(t), label: t } : web(t);
      if (!x) continue;
      out.push(Object.assign(x, { text: t, index: m.index }));
      left = left.slice(0, m.index) + 'x'.repeat(t.length) + left.slice(m.index + t.length);
    }
    const take = (t, index, x) => { out.push(Object.assign(x, { text: t, index })); left = left.slice(0, index) + 'x'.repeat(t.length) + left.slice(index + t.length); };
    for (const m of left.matchAll(DATE)) {
      const a = left.lastIndexOf('\n', m.index) + 1, b = left.indexOf('\n', m.index), x = dated(m.groups, left.slice(a, b < 0 ? undefined : b), since);
      if (x) take(m[0], m.index, x);
    }
    for (const r of [STREET, ROAD, SOI]) for (const m of left.matchAll(r)) take(m[0], m.index, { kind: 'place', href: map(m[0]), label: m[0] });
    for (const m of left.matchAll(PHONE)) {
      const n = m[0].replace(/\D/g, '').length; if (n < 7 || n > 15) continue;
      out.push({ kind: 'phone', text: m[0], index: m.index, href: 'tel:' + m[0].replace(/[^+\d]/g, ''), label: m[0] });
    }
    for (const m of left.matchAll(KIND)) take(m[0], m.index, { kind: 'find', href: map(m[0]), label: m[0] });
    for (const m of left.matchAll(NAMED)) if (!/^x+$/i.test(m[0])) take(m[0], m.index, { kind: 'find', href: map(m[0]), label: m[0] });
    for (const m of left.matchAll(VENUE)) take(m[0], m.index, { kind: 'find', href: map(m[0]), label: m[0] });
    return out.sort((a, b) => a.index - b.index);
  }
  // Every address once, in the order they stand.
  const unique = (list) => list.filter((x, i) => list.findIndex((y) => y.href === x.href) === i);

  // ---- Names that were written before ----
  // Kenny's, Kennys and Kenny are the same word. Kenneth is only close.
  const words = (t) => [...String(t || '').matchAll(/[\p{L}\p{N}]+(?:['’´`]\p{L}+)*/gu)].map((m) => { const w = m[0].replace(/['’´`]/g, '').toLowerCase(); return { w: w.length > 3 ? w.replace(/s$/, '') : w, at: m.index, end: m.index + m[0].length, big: /^[\p{Lu}\p{N}]/u.test(m[0]) }; });
  function apart(a, b) { // letters to change, at most 2
    if (Math.abs(a.length - b.length) > 1) return 2;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i); return x === y ? 0 : x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) ? 1 : 2;
  }
  const close = (a, b) => (a === b ? 2 : a.length > 3 && b.length > 3 && a.length + b.length > 8 && (apart(a, b) < 2 || a.length > 4 && b.length > 4 && a.slice(0, 4) === b.slice(0, 4)) ? 1 : 0);
  // Where name stands in text: { text, index, sure } or null. Not sure: at least one word is the same, and the others are close.
  // short: the text is only a name, so the first word of the name is enough ("Kennys").
  function named(text, name, short) {
    const t = words(text), n = words(name); let best = null; if (!n.length || !t.length) return null;
    for (let i = 0; i + n.length <= t.length; i++) {
      const hits = n.map((x, k) => close(t[i + k].w, x.w)), sure = hits.every((h) => h === 2);
      if (n.length === 1 ? !sure || !(t[i].big || short) || n[0].w.length < 3 : !sure && (hits.includes(0) || !hits.includes(2))) continue;
      const x = { text: text.slice(t[i].at, t[i + n.length - 1].end), index: t[i].at, sure }; if (!best || sure && !best.sure) best = x;
    }
    if (!best && short && t.length === 1 && n.length > 1 && t[0].w.length > 3 && t[0].w === n[0].w) best = { text, index: 0, sure: false };
    return best;
  }
  const plain = (t) => words(t).map((x) => x.w).join(' ');

  // ---- Calendar ----
  const stamp = (ms, allDay) => { const d = new Date(ms), day = d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); return allDay ? day : day + 'T' + two(d.getHours()) + two(d.getMinutes()) + '00'; };
  const dash = (ms, allDay) => { const s = stamp(ms, allDay); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) + (allDay ? '' : 'T' + s.slice(9, 11) + ':' + s.slice(11, 13) + ':00'); };
  // A calendar file. The times are the clock where the person is. Lines are at most 75 bytes.
  function ics(e, id, now = Date.now()) {
    const esc = (s) => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), type = e.allDay ? ';VALUE=DATE:' : ':', bytes = (s) => new TextEncoder().encode(s).length;
    const fold = (l) => { let row = '', out = ''; for (const c of l) { if (bytes(row + c) > 74) { out += row + '\r\n'; row = ' '; } row += c; } return out + row; };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Headspace//EN', 'BEGIN:VEVENT', 'UID:' + id + '-' + e.start + '@headspace',
      'DTSTAMP:' + new Date(now).toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART' + type + stamp(e.start, e.allDay), 'DTEND' + type + stamp(e.end, e.allDay),
      'SUMMARY:' + esc(e.title), ...(e.where ? ['LOCATION:' + esc(e.where)] : []), 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }
  const google = (e) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: stamp(e.start, e.allDay) + '/' + stamp(e.end, e.allDay), ...(e.where && { location: e.where }) });
  const outlook = (e) => 'https://outlook.live.com/calendar/0/deeplink/compose?' + new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: e.title, startdt: dash(e.start, e.allDay), enddt: dash(e.end, e.allDay), ...(e.allDay && { allday: 'true' }), ...(e.where && { location: e.where }) });
  globalThis.HeadspaceLinks = { map, find, guess, unique, named, plain, event, ics, google, outlook };
})();
