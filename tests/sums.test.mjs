import test from 'node:test';
import assert from 'node:assert/strict';
import '../sums.js';
const { find, prose, amount, write } = globalThis.HeadspaceSums, ans = (s) => find(s).map((x) => x.show + ' = ' + x.answer);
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

const fill = (s, m) => { const x = prose(s, [], m); return x && (x.right ? 'right' : s.slice(0, x.from) + x.put + s.slice(x.to)); };
test('amounts in ordinary text', () => {
  for (const [s, want] of [['Glass 50kr, öl 10kr blir', 'Glass 50kr, öl 10kr blir 60 kr'], ['Kostnaden blev 10kr glas, 55kr gummi', 'Kostnaden blev 10kr glas, 55kr gummi = 65 kr'], ['Köpte glass 50 och öl 10.', 'Köpte glass 50 och öl 10 = 60'], ['Betalade 1 500 kr hotell och 250 kr mat', 'Betalade 1 500 kr hotell och 250 kr mat = 1750 kr'],
    ['Coffee $4.50, cake $3', 'Coffee $4.50, cake $3 = 7.50 $'], ['Köpte glass 50 och öl 10 kr, taxi 80 kr', 'Köpte glass 50 och öl 10 kr, taxi 80 kr = 140 kr'], ['Glass 50 kr, öl 10 kr, taxi blir 30 kr', 'Glass 50 kr, öl 10 kr, taxi blir 30 kr = 90 kr'],
    ['Glass 50kr, öl 20kr blir 60 kr', 'Glass 50kr, öl 20kr blir 70 kr'], ['10kr glas, 55kr gummi = 65 kr, 20kr öl', '10kr glas, 55kr gummi = 85 kr, 20kr öl'], ['Glass 50 kr, öl 10 kr, totalt 60 kr', 'right'], ['Glass 50kr, öl 10kr blir 60 kr', 'right'], ['10kr glas, 55kr gummi = 65 kr', 'right']]) assert.equal(fill(s), want, s);
  assert.equal(fill('glass 50, öl 10', true), 'glass 50, öl 10 = 60'); assert.equal(prose('Glass 50kr, öl 10kr blir').show, '50 + 10'); assert.equal(amount('Glass 50kr, öl 10kr').value, 60);
});
test('amounts that are not to be added up', () => {
  for (const s of ['Det kostar 90-100 kr', 'mellan 90 kr – 100 kr', 'gick från 100 kr till 80 kr', 'betalade 100 kr och fick tillbaka 20 kr', 'glass 50 kr, öl 100 baht', 'glass 50, öl 10', 'Köpte 20 ägg och 10 bananer', 'Köpte glass 50 kl 9', 'Betalade 100 kr kl 14:30 den 3', '10 kr/st och 20 kr per kilo', 'Köpte 2 liter mjölk, sov 10 min', 'Glass 50 kr', '50 kr + 10 kr', 'Betalade den 5 och den 7', 'Vi var 4, köpte glass 50 kr']) assert.equal(fill(s), null, s);
});
