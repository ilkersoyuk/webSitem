import assert from 'node:assert/strict';
import { aktarimlar, ayOzeti, bakiyeler, fisToplami, kurusYap } from './mantik.js';

for (const [yazi, kurus] of [
  ['1000', 100000], ['1.000', 100000], ['1.250,50', 125050], ['1250.5', 125050], ['12,05 ₺', 1205],
  ['', null], ['-5', null], ['1,2,3', null], ['abc', null],
]) assert.equal(kurusYap(yazi), kurus, yazi);

const uyeler = [1, 2, 3, 4, 5].map((id) => ({ id }));
const durum = {
  uyeler,
  harcamalar: [
    // 1000 TL'yi 1 ödedi, 5 evde yok: kalan dörde 250'şer.
    { tarih: '2026-12-05', tutar: 100000, odeyen: 1, paylar: { 1: 25000, 2: 25000, 3: 25000, 4: 25000 } },
    { tarih: '2026-11-30', tutar: 10000, odeyen: 5, paylar: { 2: 5000, 5: 5000 } },
    { tarih: '2026-12-06', tutar: 99900, odeyen: 2, paylar: { 3: 99900 }, silen: 2 },
  ],
  odemeler: [{ gonderen: 3, alan: 1, tutar: 25000 }],
};
const b = bakiyeler(durum);
assert.deepEqual(b, { 1: 50000, 2: -30000, 3: 0, 4: -25000, 5: 5000 });
assert.deepEqual(ayOzeti(durum, '2026-12').ozet[5], { odedi: 0, pay: 0 });
assert.equal(ayOzeti(durum, '2026-12').toplam, 100000);

const liste = aktarimlar(b);
for (const a of liste) { b[a.gonderen] += a.tutar; b[a.alan] -= a.tutar; }
assert.ok(Object.values(b).every((x) => x === 0) && liste.length <= 4);

assert.equal(fisToplami('TARİH 12.05.2026\nEKMEK 15,00\nARA TOPLAM 900,00\nTOPKDV *90,91\nTOPLAM *1.000,00\nNAKİT 2.000,00'), 100000);
assert.equal(fisToplami('TOPLAM KDV 9,00\nGenel Toplam\n245,50 TL'), 24550);
assert.equal(fisToplami('KREDİ KARTI 87,25'), 8725);
assert.equal(fisToplami('EKMEK 15,00\nSÜT 40,00'), null);
console.log('tamam');
