// Tarayıcıdan bağımsız hesaplar. Tutarlar kuruş cinsinden tam sayıdır. Test: node ev/test.mjs

const tlBicim = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const tl = (kurus) => `${tlBicim.format(kurus / 100)} ₺`;

/** "1.250,50", "1250.5", "1.000" gibi yazımları kuruşa çevirir; anlaşılmazsa null. */
export function kurusYap(yazi) {
  const s = String(yazi).replace(/\s|₺|TL/gi, '');
  const m = /^(\d+(?:[.,]\d{3})*)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** Kişi başına net durum: artı alacak, eksi borç. Silinen kayıtlar sayılmaz. */
export function bakiyeler({ uyeler, harcamalar, odemeler }) {
  const b = Object.fromEntries(uyeler.map((u) => [u.id, 0]));
  for (const h of harcamalar) {
    if (h.silen) continue;
    b[h.odeyen] += h.tutar;
    for (const [id, pay] of Object.entries(h.paylar)) b[id] -= pay;
  }
  for (const o of odemeler) {
    if (o.silen) continue;
    b[o.gonderen] += o.tutar;
    b[o.alan] -= o.tutar;
  }
  return b;
}

/** Bakiyeleri sıfırlayan, en fazla (kişi - 1) aktarımlık liste. */
export function aktarimlar(bakiye) {
  const kalan = Object.entries(bakiye).map(([id, tutar]) => ({ id: Number(id), tutar }));
  const sonuc = [];
  for (;;) {
    kalan.sort((a, b) => a.tutar - b.tutar);
    const borclu = kalan[0];
    const alacakli = kalan.at(-1);
    if (!borclu || borclu.tutar >= 0 || alacakli.tutar <= 0) return sonuc;
    const tutar = Math.min(-borclu.tutar, alacakli.tutar);
    sonuc.push({ gonderen: borclu.id, alan: alacakli.id, tutar });
    borclu.tutar += tutar;
    alacakli.tutar -= tutar;
  }
}

/** Seçilen ayda ("2026-12") kişi başına ödenen ve düşen pay. */
export function ayOzeti({ uyeler, harcamalar }, ay) {
  const ozet = Object.fromEntries(uyeler.map((u) => [u.id, { odedi: 0, pay: 0 }]));
  let toplam = 0;
  for (const h of harcamalar) {
    if (h.silen || !h.tarih.startsWith(ay)) continue;
    toplam += h.tutar;
    ozet[h.odeyen].odedi += h.tutar;
    for (const [id, pay] of Object.entries(h.paylar)) ozet[id].pay += pay;
  }
  return { toplam, ozet };
}

/** Fişten okunan metinde genel toplamı bulur; emin değilse null döner, tahmin etmez. */
export function fisToplami(metin) {
  const satirlar = metin.toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ö/g, 'O').split('\n');
  const tutarlar = (satir = '') =>
    [...satir.matchAll(/(?<![\d.,])(\d{1,3}(?:[., ]\d{3})+|\d+) ?[.,] ?(\d{2})(?![\d]|[.,]\d)/g)]
      .map((m) => Number(m[1].replace(/\D/g, '')) * 100 + Number(m[2]));
  const haric = /KDV|ARA ?T|INDIRIM|PUAN|ADET/;
  for (const anahtar of [/GENEL ?T[O0]P|ODENECEK/, /T[O0]P ?L[A4][MN]/, /(KREDI|BANKA) ?KART/]) {
    const bulunan = satirlar.flatMap((s, i) => {
      if (!anahtar.test(s) || haric.test(s)) return [];
      const ayni = tutarlar(s);
      return ayni.length ? ayni : tutarlar(satirlar[i + 1]);
    });
    if (bulunan.length) return Math.max(...bulunan) || null;
  }
  return null;
}
