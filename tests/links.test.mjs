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
