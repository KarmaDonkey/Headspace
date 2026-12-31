import test from 'node:test';
import assert from 'node:assert/strict';
import '../sums.js';
const { find, amount, write } = globalThis.HeadspaceSums, ans = (s) => find(s).map((x) => x.show + ' = ' + x.answer);
test('signs and words, in the right order', () => {
  for (const [s, want] of [['Utgifter idag 150 plus 75 plus 10', '150 + 75 + 10 = 235'], ['2 × 45 + 30', '2 × 45 + 30 = 120'], ['30+2*45', '30 + 2 × 45 = 120'], ['(150 + 75) / 2', '(150 + 75) ÷ 2 = 112,5'], ['200 minus 50 delat med 2', '200 − 50 ÷ 2 = 175'], ['200 - 50 - 25', '200 − 50 − 25 = 125'], ['3 gånger 4', '3 × 4 = 12'], ['100 divided by 3', '100 ÷ 3 = 33,33'], ['1 500 + 250', '1 500 + 250 = 1750'], ['1,500 + 12,50 kr', '1,500 + 12,50 = 1512,50 kr'], ['9.50 + 1', '9.50 + 1 = 10.50'], ['12 000 kr + 500 kr', '12 000 + 500 = 12 500 kr'], ['2x45', '2 × 45 = 90'], ['0,1 + 0,2', '0,1 + 0,2 = 0,3'], ['150 + 75 +', '150 + 75 = 225']]) assert.deepEqual(ans(s), [want]);
});
test('what is not a sum', () => {
  for (const s of ['090-12 34 56', '2026-12-31', 'öppet 11-19', 'öppet 11 - 19', 'kostar 90 - 100 kr', '1/2 dl', '24/7', '2 x 400 g mjölk', '10 plus 5 min', '9:00 - 17:00', 'v1.16 + 3a', 'ring +46 70 123', '5 / 0', 'mjölk 2', '150', 'x + 3', 'version 1.2.3 + 4']) assert.deepEqual(ans(s), [], s);
  assert.deepEqual(find('5 + 6', [[0, 1]]), []);
});
test('an answer that is there already', () => {
  assert.equal(find('150 + 75 = 225')[0].now.right, true); const [x] = find('a\n150 + 85 = 225 kr!'); assert.equal(x.now.right, false); assert.equal('a\n150 + 85 = 225 kr!'.slice(x.now.index, x.now.end), '225 kr');
  assert.equal(find('100 / 3 = 33,33')[0].now.right, true); assert.equal(find('150 + 75 =')[0].now, null);
});
test('amounts in a list', () => {
  assert.equal(amount('Mat 150').value, 150); assert.equal(amount('Buss: 75 kr').unit, 'kr'); assert.equal(amount('Taxi 100 + 50').value, 150);
  for (const s of ['2 mjölk', 'kl 9', 'Mjölk', '150', 'Köp 2 för 30', 'Hämta kl 9']) assert.equal(amount(s), null, s);
  assert.equal(write(12.5, { unit: 'kr' }), '12,50 kr');
});
