import test from 'node:test';
import assert from 'node:assert/strict';
import '../links.js';
const { find, unique } = globalThis.HeadspaceLinks;
const f = (t) => find(t).map((x) => [x.kind, x.text, x.href, x.label]);

test('web addresses, with and without https and www', () => {
  assert.deepEqual(f('Www.cnn.com'), [['web', 'Www.cnn.com', 'https://www.cnn.com/', 'cnn.com']]);
  assert.deepEqual(f('En artikel på www.cnn.com idag'), [['web', 'www.cnn.com', 'https://www.cnn.com/', 'cnn.com']]);
  assert.deepEqual(f('Läs svt.se, eller (cnn.com/world).').map((x) => x[1]), ['svt.se', 'cnn.com/world']);
  assert.deepEqual(f('https://sv.wikipedia.org/wiki/Head_(film).').map((x) => x[1]), ['https://sv.wikipedia.org/wiki/Head_(film)']);
  assert.equal(f('http://192.168.1.1/')[0][2], 'http://192.168.1.1/');
});
test('the label shows the real site', () => {
  assert.equal(f('https://cnn.com@evil.example/login')[0][3], 'evil.example/login');
  assert.equal(f('https://example.com/' + 'a'.repeat(200))[0][3].length, 35);
});
test('e-mail addresses are not web addresses', () => {
  assert.deepEqual(f('Mejla åsa.berg+x@example.com.'), [['mail', 'åsa.berg+x@example.com', 'mailto:%C3%A5sa.berg+x@example.com', 'åsa.berg+x@example.com']]);
});
test('phone numbers as before, but not inside an address', () => {
  assert.deepEqual(f('Ring 08-123 45 67 eller +46 70 123 45 67'), [['phone', '08-123 45 67', 'tel:081234567', '08-123 45 67'], ['phone', '+46 70 123 45 67', 'tel:+46701234567', '+46 70 123 45 67']]);
  assert.deepEqual(f('https://example.com/ 0812').map((x) => x[0]), ['web']);
  assert.deepEqual(f('example.com/0812345678').map((x) => x[0]), ['web']);
});
test('ordinary text has no links', () => {
  for (const t of ['Köp mjölk. Ring sedan', 'kl 14.30', 'version 1.10', 'index.html', 'javascript:alert(1)', 'a.b', 'ca 3.5 h', 'www', 'https://', 'du@jobbet', 'mjölk.Sen bröd']) assert.deepEqual(f(t), [], t);
});
test('several, in order, each once', () => {
  assert.deepEqual(unique(find('08-123 45 67, a@b.se, www.tandis.se och https://www.tandis.se/')).map((x) => x.kind), ['phone', 'mail', 'web']);
});

const NOW = new Date(2026, 11, 30, 12).getTime(), all = (s) => globalThis.HeadspaceLinks.find(s, NOW), kinds = (s) => all(s).map((x) => x.kind + ':' + x.text);
test('street addresses open in maps', () => {
  for (const [s, want] of [['Storgatan 12, 113 45 Stockholm', 'Storgatan 12, 113 45 Stockholm'], ['Möte på Norra Storgatan 12 B i Umeå kl 9', 'Norra Storgatan 12 B i Umeå'], ['10 Downing Street, London.', '10 Downing Street, London'], ['Sukhumvit Soi 11, Bangkok', 'Sukhumvit Soi 11, Bangkok']]) assert.deepEqual(kinds(s), ['place:' + want]);
  assert.deepEqual(kinds('Götgatan 12 08-123 45 67'), ['place:Götgatan 12', 'phone:08-123 45 67']);
  assert.deepEqual(kinds('cykelvägen 3 km, 1/2 dl mjölk'), []);
  assert.match(all('Storgatan 12')[0].href, /^https:\/\/(maps\.apple\.com|www\.google\.com)\/.*Storgatan%2012$/);
});
test('places with a name can be found in maps', () => {
  assert.deepEqual(kinds("köp glass på Kenny's Gelato"), ["find:Kenny's Gelato"]);
  assert.deepEqual(kinds('på ICA Maxi och till Clas Ohlson'), ['find:ICA Maxi', 'find:Clas Ohlson']);
  for (const s of ['från Lisa', 'möte på Teams', 'at Christmas Eve', 'Ring Anna Berg']) assert.deepEqual(kinds(s), []);
});
test('dates, with and without year and time', () => {
  const at = (s) => { const [x] = all(s); return x && [new Date(x.start).toString().slice(4, 21), x.allDay]; };
  assert.deepEqual(at('Tandläkaren den 15 januari kl 9'), ['Jan 15 2027 09:00', false]);
  assert.deepEqual(at('kl 14.30 den 3 mars 2028'), ['Mar 03 2028 14:30', false]);
  assert.deepEqual(at('January 5th at 3pm'), ['Jan 05 2027 15:00', false]);
  assert.deepEqual(at('Betala senast 31 dec'), ['Dec 31 2026 00:00', true]);
  assert.deepEqual(at('30 dec'), ['Dec 30 2026 00:00', true]);
  assert.deepEqual(at('2027-02-28'), ['Feb 28 2027 00:00', true]);
  for (const s of ['2027-02-30', '45 januari', 'maj', 'kl 9']) assert.equal(at(s), undefined);
  assert.equal(all('1 mars kl 9\n2 mars kl 10').map((x) => new Date(x.start).getHours()).join(), '9,10');
});
test('the calendar file and the calendar links', () => {
  const L = globalThis.HeadspaceLinks, [x] = all('15 januari kl 9'), e = { ...x, title: 'Läkare; ta med ' + 'å'.repeat(60), where: 'Storgatan 1, Umeå' }, f = L.ics(e, 'a', NOW), whole = f.replace(/\r\n /g, '');
  assert.ok(whole.includes('DTSTART:20270115T090000\r\nDTEND:20270115T100000')); assert.ok(whole.includes('SUMMARY:Läkare\\; ta med')); assert.ok(whole.includes('LOCATION:Storgatan 1\\, Umeå'));
  assert.ok(f.endsWith('END:VCALENDAR\r\n')); for (const l of f.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75);
  const [d] = all('31 dec'), day = { ...d, title: 'x' }; assert.ok(L.ics(day, 'a').includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'));
  assert.ok(decodeURIComponent(L.google(day)).includes('dates=20261231/20270101')); assert.ok(decodeURIComponent(L.outlook(e)).includes('startdt=2027-01-15T09:00:00'));
});

test('kinds of places, such as a health centre', () => {
  for (const [s, want] of [['ring vårdcentralen imorgon', 'vårdcentralen'], ['råd från veterinären', 'veterinären'], ['Ersboda vårdcentral', 'Ersboda vårdcentral'], ['Vårdcentralen Ålidhem 090-123 45', 'Vårdcentralen Ålidhem'], ['boka tandläkare i Umeå', 'tandläkare i Umeå']]) assert.deepEqual(kinds(s).filter((k) => /^find/.test(k)), ['find:' + want]);
  for (const s of ['Tandläkaren den', 'veterinären sa vila', 'biblioteksbok']) assert.deepEqual(kinds(s), []);
  assert.deepEqual(kinds('Ring vårdcentralen'), ['find:vårdcentralen']);
});

test('a name that was written before: the same, only close, or something else', () => {
  const { named, plain } = globalThis.HeadspaceLinks, is = (t, n, short) => { const m = named(t, n, short); return m && [m.text, m.sure]; };
  for (const t of ['Kennys Gelato', "glass på Kenny's gelato idag", 'Kenny’s Gelato', 'kennys gelato']) assert.equal(is(t, "Kenny's Gelato")[1], true, t);
  assert.deepEqual(is('Möte på Kenneth Gelato kl 9', 'Kennys Gelato'), ['Kenneth Gelato', false]); assert.deepEqual(is('Kenys Gelato', 'Kennys Gelato'), ['Kenys Gelato', false]); assert.deepEqual(is('Kennys', "Kenny's Gelato", true), ['Kennys', false]); assert.deepEqual(is('Handla på ICA', 'ICA'), ['ICA', true]);
  for (const [t, n] of [['Kennys bil', 'Kennys Gelato'], ['Gelato', 'Kennys Gelato'], ['Umeå Bibliotek', 'Umeå Biltema'], ['Ersboda vårdcentral', 'Ersmarks vårdcentral'], ['stora huset', 'Stora Coop'], ['coopera', 'Coop'], ['en circle', 'Circle'], ['', 'X'], ['Kennys', "Kenny's Gelato"]]) assert.equal(is(t, n), null, t);
  assert.equal(plain("Kenny's Gelato"), 'kenny gelato');
});

test('a place at the start of a line, and what may be a place for the search field', () => {
  const { guess } = globalThis.HeadspaceLinks, names = (t) => find(t).filter((x) => x.kind === 'find').map((x) => x.text);
  for (const [t, n] of [['Från Bombay Taj', 'Bombay Taj'], ['från Bombay Taj', 'Bombay Taj'], ['Från Restaurang Bombay Taj', 'Restaurang Bombay Taj'], ['Boka Restaurang Bombay Taj', 'Restaurang Bombay Taj'], ["På Kenny's Gelato", "Kenny's Gelato"], ['Vid ICA', 'ICA'], ['Hotell Aurora i maj', 'Hotell Aurora']]) assert.deepEqual(names(t), [n], t);
  for (const t of ['Från Mamma', 'På Måndag', 'Till jobbet', 'Beställ nummer 4: alu chop', 'restaurang ikväll']) assert.deepEqual(names(t), [], t);
  assert.deepEqual(guess('mat från bombay taj ikväll kl 18'), ['bombay taj']); assert.deepEqual(guess('Från Taj'), ['Taj']);
  for (const t of ['ring till mamma', 'Från jobbet', 'på måndag', 'Beställ raita', 'vid 18']) assert.deepEqual(guess(t), [], t);
});
