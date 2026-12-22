import { SUPABASE_KEY, SUPABASE_URL } from './config.js';
import { aktarimlar, ayOzeti, bakiyeler, fisToplami, kurusYap, tl } from './mantik.js';

const $ = (secici) => document.querySelector(secici);
const pencere = $('#pencere');
const ISLER = { banyo: 'Banyo', silme: 'Silme', supurme: 'Süpürme' };
const SAAT_DILIMI = 'Europe/Istanbul';

const e = (yazi) => String(yazi).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
const bugun = () => new Intl.DateTimeFormat('en-CA', { timeZone: SAAT_DILIMI }).format(new Date());
const tarihYaz = (gun, bicim) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', ...bicim }).format(new Date(`${gun}T12:00:00Z`));

let kod = '';
let ben = 0;
let durum = null;
let sekme = 'hesap';
let ay = bugun().slice(0, 7);
let sonGun = bugun();

const uye = (id) => durum.uyeler.find((u) => u.id === id);
const ad = (id) => e(uye(id)?.ad ?? '?');
const aktifler = () => durum.uyeler.filter((u) => u.aktif);

// ---------- Sunucu ----------

async function rpc(fonksiyon, veri) {
  let yanit;
  try {
    yanit = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fonksiyon}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(veri),
    });
  } catch {
    throw new Error('Bağlantı kurulamadı. İnterneti kontrol edip tekrar deneyin.');
  }
  const metin = await yanit.text();
  if (yanit.ok) return metin ? JSON.parse(metin) : null;
  let mesaj;
  try { mesaj = JSON.parse(metin).message; } catch { /* gövde JSON değil */ }
  throw new Error(mesaj || `Sunucu hatası (${yanit.status}).`);
}

let istekNo = 0;
async function yukle() {
  const no = ++istekNo;
  const yeni = await rpc('ev_getir', { p_kod: kod });
  if (no !== istekNo) return; // daha yeni bir istek yolda
  durum = yeni;
  ciz();
}

let bildirimSayaci;
function bildir(mesaj) {
  const kutu = $('#bildirim');
  kutu.textContent = mesaj;
  // Yeniden açmak, bildirimi açık pencerenin de üstüne taşır.
  kutu.hidePopover();
  kutu.showPopover();
  clearTimeout(bildirimSayaci);
  bildirimSayaci = setTimeout(() => kutu.hidePopover(), 4000);
}

/** Düğmeyi kilitleyip işi yapar; hata olursa gösterir. */
async function calistir(dugme, is) {
  if (dugme) dugme.disabled = true;
  try {
    await is();
  } catch (hata) {
    bildir(hata.message);
  } finally {
    if (dugme) dugme.disabled = false;
  }
}

async function kaydet(fonksiyon, veri, mesaj) {
  await rpc(fonksiyon, { p_kod: kod, ...veri });
  pencere.close();
  bildir(mesaj);
  await yukle();
}

// ---------- Ekranlar ----------

function saatYaz() {
  $('#saat').textContent = new Intl.DateTimeFormat('tr-TR', {
    timeZone: SAAT_DILIMI, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  }).format(new Date());
}

function ciz() {
  $('#ev-adi').textContent = durum.ad;
  $('#ben').textContent = uye(ben)?.ad ?? '';
  $('#sekmeler').hidden = !ben;
  if (!ben) return cizKimsin();
  for (const d of document.querySelectorAll('#sekmeler button')) {
    if (d.dataset.deger === sekme) d.setAttribute('aria-current', 'page');
    else d.removeAttribute('aria-current');
  }
  const gorevim = durum.temizlik.filter((t) => t.tarih === bugun() && t.uye === ben && !t.yapan);
  const uyari = gorevim.length && sekme !== 'temizlik'
    ? `<div class="kart vurgu">Bugün temizlik sende: <strong>${gorevim.map((t) => ISLER[t.kategori]).join(', ')}</strong></div>` : '';
  $('#icerik').innerHTML = uyari + { hesap: cizHesap, temizlik: cizTemizlik, ev: cizEv }[sekme]();
}

const aySecici = () => `
  <div class="ay">
    <button data-is="ay" data-deger="-1" aria-label="Önceki ay">‹</button>
    <strong>${tarihYaz(`${ay}-01`, { month: 'long', year: 'numeric' })}</strong>
    <button data-is="ay" data-deger="1" aria-label="Sonraki ay">›</button>
  </div>`;

function cizHesap() {
  const bakiye = bakiyeler(durum);
  const liste = aktarimlar(bakiye);
  const { toplam, ozet } = ayOzeti(durum, ay);
  const net = bakiye[ben];
  const kisiler = durum.uyeler.filter((u) => u.aktif || ozet[u.id].odedi || ozet[u.id].pay);
  const kayitlar = [
    ...durum.harcamalar.map((h) => ({ ...h, tur: 'harcama' })),
    ...durum.odemeler.map((o) => ({ ...o, tur: 'odeme' })),
  ].filter((k) => k.tarih.startsWith(ay)).sort((a, b) => b.tarih.localeCompare(a.tarih));

  return `
    <section>
      <p class="kucuk">${net > 0 ? 'Alacağın' : net < 0 ? 'Borcun' : 'Hesabın'}</p>
      <p class="buyuk ${net > 0 ? 'arti' : net < 0 ? 'eksi' : ''}">${tl(Math.abs(net))}</p>
      <button class="ana" data-is="harcama-ac">Harcama / fiş ekle</button>
    </section>
    <section>
      <h2>Kim kime ödeyecek?</h2>
      ${liste.map((a) => `
        <div class="satir">
          <span>${ad(a.gonderen)} → ${ad(a.alan)}<strong class="kucuk">${tl(a.tutar)}</strong></span>
          <button data-is="odendi" data-gonderen="${a.gonderen}" data-alan="${a.alan}" data-tutar="${a.tutar}">Ödendi</button>
        </div>`).join('') || '<p class="bos">Borç yok, herkes ödeşmiş.</p>'}
      ${liste.length ? '<p class="kucuk">Bugüne kadarki tüm aylar dahildir; en az aktarımla kapanır.</p><br><button data-is="borc-paylas">Listeyi paylaş</button>' : ''}
    </section>
    ${aySecici()}
    <section>
      <h2>Ay özeti: ${tl(toplam)}</h2>
      <table>
        <thead><tr><th>Kişi</th><th>Ödedi</th><th>Payı</th><th>Fark</th></tr></thead>
        <tbody>${kisiler.map((u) => {
          const { odedi, pay } = ozet[u.id];
          const fark = odedi - pay;
          return `<tr><th scope="row">${e(u.ad)}</th><td>${tl(odedi)}</td><td>${tl(pay)}</td>
            <td class="${fark > 0 ? 'arti' : fark < 0 ? 'eksi' : ''}">${fark > 0 ? '+' : ''}${tl(fark)}</td></tr>`;
        }).join('')}</tbody>
      </table>
    </section>
    <section>
      <h2>Kayıtlar</h2>
      ${kayitlar.map((k) => `
        <button class="satir ${k.silen ? 'silindi' : ''}" data-is="${k.tur}-goster" data-id="${k.id}">
          <span>${k.tur === 'harcama' ? e(k.aciklama) : `${ad(k.gonderen)} → ${ad(k.alan)}`}
            <span class="kucuk">${tarihYaz(k.tarih, { day: 'numeric', month: 'short' })} ·
              ${k.tur === 'harcama' ? `${ad(k.odeyen)} ödedi · ${Object.keys(k.paylar).length} kişi${k.fis ? ' · fişli' : ''}` : 'aktarım'}${k.silen ? ' · silindi' : ''}</span>
          </span>
          <strong>${tl(k.tutar)}</strong>
        </button>`).join('') || '<p class="bos">Bu ay kayıt yok.</p>'}
    </section>`;
}

function cizTemizlik() {
  const gun = bugun();
  const siradaki = durum.temizlik.find((t) => t.tarih >= gun)?.tarih;
  const aylik = durum.temizlik.filter((t) => t.tarih.startsWith(ay));
  const gunler = [...new Set(aylik.map((t) => t.tarih))];
  const hucre = (t) => t ? `<button class="${t.uye === ben ? 'benim' : ''}" data-is="gorev" data-id="${t.id}">${t.yapan ? '✓ ' : ''}${ad(t.uye)}</button>` : '–';
  const say = (id, kosul) => aylik.filter((t) => t.uye === id && kosul(t)).length;
  const kisiler = durum.uyeler.filter((u) => u.aktif || say(u.id, () => true));

  return `
    ${siradaki ? `<section class="${siradaki === gun ? 'vurgu' : ''}">
      <h2>${siradaki === gun ? 'Bugün temizlik var' : `Sıradaki: ${tarihYaz(siradaki, { weekday: 'long', day: 'numeric', month: 'long' })}`}</h2>
      ${durum.temizlik.filter((t) => t.tarih === siradaki).map((t) => `
        <div class="satir"><span>${ISLER[t.kategori]}<strong class="kucuk">${ad(t.uye)}${t.uye === ben ? ' (sen)' : ''}</strong></span>
          ${t.yapan ? '<span class="arti">✓ Yapıldı</span>' : t.uye === ben && siradaki === gun
            ? `<button data-is="yapildi" data-id="${t.id}">Yaptım</button>` : ''}</div>`).join('')}
    </section>` : ''}
    ${aySecici()}
    <section>
      ${gunler.length ? `<table class="plan">
        <thead><tr><th>Gün</th>${Object.values(ISLER).map((i) => `<th>${i}</th>`).join('')}</tr></thead>
        <tbody>${gunler.map((g) => `<tr class="${g === gun ? 'bugun' : ''}">
          <th scope="row">${tarihYaz(g, { day: 'numeric', weekday: 'short' })}</th>
          ${Object.keys(ISLER).map((k) => `<td>${hucre(aylik.find((t) => t.tarih === g && t.kategori === k))}</td>`).join('')}
        </tr>`).join('')}</tbody>
      </table>
      <p class="kucuk">✓ yapıldı. İşaretlemek veya devretmek için isme dokun.</p>` : '<p class="bos">Bu ay için plan yok.</p>'}
    </section>
    ${gunler.length ? `<section>
      <h2>Ay dağılımı</h2>
      <table>
        <thead><tr><th>Kişi</th>${Object.values(ISLER).map((i) => `<th>${i}</th>`).join('')}<th>Yapılan</th></tr></thead>
        <tbody>${kisiler.map((u) => `<tr><th scope="row">${e(u.ad)}</th>
          ${Object.keys(ISLER).map((k) => `<td>${say(u.id, (t) => t.kategori === k)}</td>`).join('')}
          <td>${say(u.id, (t) => t.yapan)}/${say(u.id, () => true)}</td></tr>`).join('')}</tbody>
      </table>
    </section>` : ''}`;
}

function cizEv() {
  return `
    <section>
      <h2>Ev arkadaşları (${aktifler().length})</h2>
      ${aktifler().map((u) => `<div class="satir"><span>${e(u.ad)}${u.id === ben ? ' (sen)' : ''}</span>
        <button class="tehlike" data-is="uye-cikar" data-id="${u.id}">Çıkar</button></div>`).join('')}
    </section>
    <section>
      <h2>Davet</h2>
      <p class="kucuk">Bağlantıyı yalnızca ev arkadaşlarına gönder: kodu bilen herkes kayıtları görebilir ve değiştirebilir.</p>
      <p class="buyuk">${e(kod)}</p>
      <button class="ana" data-is="davet">Davet bağlantısını paylaş</button>
    </section>
    <section>
      <h2>Ana ekrana ekle</h2>
      <p class="kucuk"><strong>iPhone:</strong> Safari › Paylaş › Ana Ekrana Ekle.<br>
        <strong>Android:</strong> Chrome › ⋮ › Ana ekrana ekle.<br>
        Uygulama ilk açılışta kod sorarsa yukarıdaki kodu yaz.</p>
    </section>
    <button data-is="kisi-degistir">Ben ${ad(ben)} değilim</button>`;
}

function cizGiris() {
  $('#sekmeler').hidden = true;
  $('#icerik').innerHTML = `
    <section>
      <h2>Eve katıl</h2>
      <form data-form="katil">
        <label><span class="etiket">Ev kodu veya davet bağlantısı</span>
          <input name="kod" required autocomplete="off" autocapitalize="characters"></label>
        <button class="ana">Katıl</button>
      </form>
    </section>
    <section>
      <h2>Yeni ev kur</h2>
      <form data-form="kur">
        <label><span class="etiket">Evin adı</span><input name="ad" required maxlength="40" autocomplete="off"></label>
        <button>Evi kur</button>
      </form>
    </section>`;
}

function cizKimsin() {
  $('#icerik').innerHTML = `
    ${aktifler().length ? `<section>
      <h2>Sen kimsin?</h2>
      <div class="yigin">${aktifler().map((u) => `<button data-is="benim" data-id="${u.id}">${e(u.ad)}</button>`).join('')}</div>
    </section>` : ''}
    <section>
      <h2>${aktifler().length ? 'Listede yok musun?' : 'Adını yaz'}</h2>
      <form data-form="uye">
        <label><span class="etiket">Adın</span><input name="ad" required maxlength="30" autocomplete="given-name"></label>
        <button class="ana">Eve katıl</button>
      </form>
    </section>`;
}

// ---------- Pencereler ----------

function pencereAc(baslik, govde) {
  pencere.innerHTML = `
    <div class="pencere-ust"><h2 id="pencere-baslik">${baslik}</h2><button data-is="kapat">Kapat</button></div>${govde}`;
  if (!pencere.open) pencere.showModal();
}

const kisiSecenekleri = (tip, isim, secili) => `<div class="secenekler">${aktifler().map((u) => `
  <label><input type="${tip}" name="${isim}" value="${u.id}" ${secili(u) ? 'checked' : ''}><span>${e(u.ad)}</span></label>`).join('')}</div>`;

let yeniHarcama;
function harcamaAc() {
  yeniHarcama = { id: crypto.randomUUID(), fis: null };
  pencereAc('Harcama ekle', `
    <form data-form="harcama">
      <label class="dosya"><span id="fis-yazi">Fiş fotoğrafı ekle (isteğe bağlı)</span>
        <input type="file" name="foto" accept="image/*"></label>
      <div id="fis-onizleme"></div>
      <label><span class="etiket">Toplam tutar (₺)</span>
        <input name="tutar" class="buyuk" inputmode="decimal" required placeholder="0,00" autocomplete="off"></label>
      <label><span class="etiket">Ne alındı?</span>
        <input name="aciklama" required maxlength="80" placeholder="Market, fatura…" autocomplete="off"></label>
      <label><span class="etiket">Tarih</span><input type="date" name="tarih" required value="${bugun()}" max="${bugun()}"></label>
      <fieldset><legend>Kim ödedi?</legend>${kisiSecenekleri('radio', 'odeyen', (u) => u.id === ben)}</fieldset>
      <fieldset><legend>Kimler dahil?</legend>${kisiSecenekleri('checkbox', 'dahil', () => true)}</fieldset>
      <p id="pay-bilgi" class="kucuk" role="status"></p>
      <button class="ana">Kaydet</button>
    </form>`);
  payYaz();
}

function payYaz() {
  const form = pencere.querySelector('form');
  const n = new FormData(form).getAll('dahil').length;
  const tutar = kurusYap(form.elements.tutar.value);
  $('#pay-bilgi').textContent = !n ? 'En az bir kişi seç.' : tutar ? `${n} kişi · kişi başı ${tl(tutar / n)}` : `${n} kişi`;
}

function kucult(resim, enUzun) {
  const oran = Math.min(1, enUzun / Math.max(resim.width, resim.height));
  const tuval = document.createElement('canvas');
  tuval.width = Math.round(resim.width * oran);
  tuval.height = Math.round(resim.height * oran);
  tuval.getContext('2d').drawImage(resim, 0, 0, tuval.width, tuval.height);
  return tuval;
}

let okuyucu;
/** Fişi telefonda okur; fotoğraf okuma için hiçbir yere gönderilmez. */
async function fisOku(tuval) {
  okuyucu ??= import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js')
    .then((m) => m.default.createWorker('tur'));
  try {
    const { data } = await (await okuyucu).recognize(tuval);
    return fisToplami(data.text);
  } catch (hata) {
    okuyucu = undefined; // sonraki fişte yeniden denensin
    throw hata;
  }
}

async function fisSecildi(girdi) {
  const kayit = yeniHarcama;
  const form = girdi.form;
  const yazi = $('#fis-yazi');
  const dosya = girdi.files[0];
  if (!dosya) return;
  const sira = (kayit.sira = (kayit.sira ?? 0) + 1);
  const guncel = () => kayit === yeniHarcama && kayit.sira === sira && form.isConnected;
  kayit.fis = null;
  $('#fis-onizleme').innerHTML = '';
  let resim;
  try {
    resim = await createImageBitmap(dosya);
  } catch {
    if (guncel()) yazi.textContent = 'Bu dosya açılamadı. Başka bir fotoğraf seç.';
    return;
  }
  if (!guncel()) return;
  const saklanan = kucult(resim, 1100);
  let kalite = 0.6;
  do {
    kayit.fis = saklanan.toDataURL('image/jpeg', kalite);
    kalite -= 0.15;
  } while (kayit.fis.length > 600000 && kalite > 0);
  $('#fis-onizleme').innerHTML = `<img class="fis" alt="Seçilen fiş" src="${kayit.fis}">`;
  yazi.textContent = 'Fiş eklendi, toplam okunuyor… (beklemeden elle de yazabilirsin)';
  const toplam = await fisOku(kucult(resim, 2000)).catch(() => null);
  if (!guncel()) return;
  const alan = form.elements.tutar;
  if (toplam && !alan.value) {
    alan.value = tl(toplam).replace(' ₺', '');
    payYaz();
    yazi.textContent = 'Toplam fişten okundu. Doğru mu, kontrol et.';
  } else {
    yazi.textContent = toplam ? `Fişte okunan toplam: ${tl(toplam)}` : 'Toplam okunamadı, tutarı elle yaz.';
  }
}

async function harcamaGoster(id) {
  const h = durum.harcamalar.find((x) => x.id === id);
  pencereAc(e(h.aciklama), `
    <p class="buyuk">${tl(h.tutar)}</p>
    <p class="kucuk">${tarihYaz(h.tarih, { day: 'numeric', month: 'long', year: 'numeric' })} · ${ad(h.odeyen)} ödedi · ${ad(h.ekleyen)} ekledi${h.silen ? ` · ${ad(h.silen)} sildi` : ''}</p>
    ${Object.entries(h.paylar).map(([k, pay]) => `<div class="satir"><span>${ad(Number(k))}</span><strong>${tl(pay)}</strong></div>`).join('')}
    <div id="fis-alani" class="kucuk">${h.fis ? 'Fiş yükleniyor…' : ''}</div><br>
    ${h.silen ? '' : `<button class="tehlike" data-is="harcama-sil" data-id="${h.id}">Bu harcamayı sil</button>`}`);
  if (!h.fis) return;
  const alan = $('#fis-alani');
  const veri = await rpc('ev_fis_getir', { p_kod: kod, p_id: id }).catch(() => null);
  if (veri) alan.innerHTML = `<img class="fis" alt="Fiş fotoğrafı" src="${e(veri)}">`;
  else alan.textContent = 'Fiş yüklenemedi.';
}

function odemeGoster(id) {
  const o = durum.odemeler.find((x) => x.id === id);
  pencereAc('Aktarım', `
    <p class="buyuk">${tl(o.tutar)}</p>
    <p>${ad(o.gonderen)} → ${ad(o.alan)}</p>
    <p class="kucuk">${tarihYaz(o.tarih, { day: 'numeric', month: 'long', year: 'numeric' })} · ${ad(o.ekleyen)} ekledi${o.silen ? ` · ${ad(o.silen)} sildi` : ''}</p><br>
    ${o.silen ? '' : `<button class="tehlike" data-is="odeme-sil" data-id="${o.id}">Bu aktarımı sil</button>`}`);
}

function gorevAc(id) {
  const t = durum.temizlik.find((x) => x.id === id);
  const gun = bugun();
  pencereAc(`${ISLER[t.kategori]} · ${tarihYaz(t.tarih, { weekday: 'long', day: 'numeric', month: 'long' })}`, `
    <p>Sıra: <strong>${ad(t.uye)}</strong></p>
    ${t.yapan ? `<p class="arti">✓ ${ad(t.yapan)} yapıldı olarak işaretledi</p>` : ''}<br>
    <div class="yigin">
      ${t.tarih > gun ? '' : t.yapan
        ? `<button data-is="yapilmadi" data-id="${t.id}">İşareti kaldır</button>`
        : `<button class="ana" data-is="yapildi" data-id="${t.id}">Yapıldı</button>`}
      ${t.yapan || t.tarih < gun ? '' : `<p class="etiket">Görevi devret:</p>${aktifler().filter((u) => u.id !== t.uye)
        .map((u) => `<button data-is="devret" data-id="${t.id}" data-kisi="${u.id}">${e(u.ad)}</button>`).join('')}`}
    </div>`);
}

// ---------- Etkileşim ----------

async function paylas(metin, url) {
  if (navigator.share) {
    try { await navigator.share({ text: metin, url }); } catch { /* kullanıcı vazgeçti */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url ? `${metin} ${url}` : metin);
    bildir('Kopyalandı.');
  } catch {
    prompt('Kopyala:', url ?? metin);
  }
}

function benimSec(id) {
  ben = id;
  localStorage.setItem(`ev-uye-${kod}`, id);
}

async function eveGir(yeniKod) {
  kod = yeniKod.trim().toUpperCase();
  durum = null;
  const kayitli = Number(localStorage.getItem(`ev-uye-${kod}`));
  const yeni = await rpc('ev_getir', { p_kod: kod });
  istekNo++;
  durum = yeni;
  ben = uye(kayitli)?.aktif ? kayitli : 0;
  localStorage.setItem('ev-kod', kod);
  // Kod adreste kalır ki ana ekrana eklenen kısayol da evi bilsin.
  history.replaceState(null, '', `#ev=${kod}`);
  ciz();
}

const TIKLA = {
  sekme: (d) => { sekme = d.dataset.deger; ay = bugun().slice(0, 7); ciz(); scrollTo(0, 0); },
  ay: (d) => {
    const [yil, a] = ay.split('-').map(Number);
    ay = new Date(Date.UTC(yil, a - 1 + Number(d.dataset.deger))).toISOString().slice(0, 7);
    ciz();
  },
  kapat: () => pencere.close(),
  benim: (d) => { benimSec(Number(d.dataset.id)); ciz(); },
  'kisi-degistir': () => { benimSec(0); ciz(); },
  'harcama-ac': harcamaAc,
  'harcama-goster': (d) => { harcamaGoster(d.dataset.id); },
  'odeme-goster': (d) => odemeGoster(d.dataset.id),
  gorev: (d) => gorevAc(Number(d.dataset.id)),
  davet: () => paylas(`${durum.ad} evine katıl. Kod: ${kod}`, location.href),
  'borc-paylas': () => paylas([`${durum.ad} – kim kime ödeyecek?`, ...aktarimlar(bakiyeler(durum))
    .map((a) => `${uye(a.gonderen).ad} → ${uye(a.alan).ad}: ${tl(a.tutar)}`)].join('\n')),
  odendi: async (d) => {
    const { gonderen, alan, tutar } = d.dataset;
    if (!confirm(`${uye(Number(gonderen)).ad}, ${uye(Number(alan)).ad} kişisine ${tl(tutar)} gönderdi mi?`)) return;
    d.dataset.id ||= crypto.randomUUID();
    await kaydet('ev_odeme_ekle', {
      p_id: d.dataset.id, p_gonderen: Number(gonderen), p_alan: Number(alan), p_tutar: Number(tutar), p_ekleyen: ben,
    }, 'Aktarım kaydedildi.');
  },
  'harcama-sil': async (d) => {
    if (confirm('Harcama hesaptan çıkarılsın mı? Kayıtlarda "silindi" olarak görünür.')) {
      await kaydet('ev_harcama_sil', { p_id: d.dataset.id, p_uye: ben }, 'Harcama silindi.');
    }
  },
  'odeme-sil': async (d) => {
    if (confirm('Aktarım hesaptan çıkarılsın mı? Kayıtlarda "silindi" olarak görünür.')) {
      await kaydet('ev_odeme_sil', { p_id: d.dataset.id, p_uye: ben }, 'Aktarım silindi.');
    }
  },
  yapildi: (d) => kaydet('ev_temizlik_isaretle', { p_id: Number(d.dataset.id), p_yapan: ben }, 'Eline sağlık!'),
  yapilmadi: (d) => kaydet('ev_temizlik_isaretle', { p_id: Number(d.dataset.id), p_yapan: null }, 'İşaret kaldırıldı.'),
  devret: (d) => kaydet('ev_temizlik_devret', { p_id: Number(d.dataset.id), p_uye: Number(d.dataset.kisi) }, 'Görev devredildi.'),
  'uye-cikar': async (d) => {
    const id = Number(d.dataset.id);
    const net = bakiyeler(durum)[id];
    const uyari = net ? ` Kapanmamış hesabı var: ${tl(Math.abs(net))} ${net > 0 ? 'alacak' : 'borç'}. Bu tutar listede kalır.` : '';
    if (!confirm(`${uye(id).ad} evden çıkarılsın mı?${uyari} Kalan temizlik günleri yeniden dağıtılır.`)) return;
    if (id === ben) benimSec(0);
    await kaydet('ev_uye_cikar', { p_uye: id }, 'Kişi çıkarıldı.');
  },
};

const FORMLAR = {
  katil: (f) => eveGir(f.get('kod').split('#ev=').pop()),
  kur: async (f) => eveGir(await rpc('ev_kur', { p_ad: f.get('ad') })),
  uye: async (f) => {
    benimSec(await rpc('ev_uye_ekle', { p_kod: kod, p_ad: f.get('ad') }));
    await yukle();
  },
  harcama: async (f) => {
    const tutar = kurusYap(f.get('tutar'));
    const dahil = f.getAll('dahil').map(Number);
    if (!tutar) throw new Error('Tutarı 1.250,50 gibi yaz.');
    if (!f.get('odeyen')) throw new Error('Kimin ödediğini seç.');
    if (!dahil.length) throw new Error('En az bir kişi dahil olmalı.');
    ay = f.get('tarih').slice(0, 7);
    await kaydet('ev_harcama_ekle', {
      p_id: yeniHarcama.id, p_tarih: f.get('tarih'), p_aciklama: f.get('aciklama'), p_tutar: tutar,
      p_odeyen: Number(f.get('odeyen')), p_dahil: dahil, p_ekleyen: ben, p_fis: yeniHarcama.fis,
    }, 'Harcama kaydedildi.');
  },
};

document.addEventListener('click', (olay) => {
  const d = olay.target.closest('[data-is]');
  if (d) calistir(d, () => TIKLA[d.dataset.is](d));
});
document.addEventListener('submit', (olay) => {
  olay.preventDefault();
  const form = olay.target;
  calistir(form.querySelector('button:not([type=button])'), () => FORMLAR[form.dataset.form](new FormData(form)));
});
pencere.addEventListener('input', (olay) => {
  if (olay.target.name === 'foto') calistir(null, () => fisSecildi(olay.target));
  else if (olay.target.form?.dataset.form === 'harcama') payYaz();
});
addEventListener('hashchange', () => location.reload());

// Saat canlı; gün dönünce, uygulamaya dönünce ve dakikada bir veriler tazelenir.
function tazele() {
  if (document.hidden) return;
  saatYaz();
  if (sonGun !== bugun()) {
    if (ay === sonGun.slice(0, 7)) ay = bugun().slice(0, 7);
    sonGun = bugun();
  }
  if (durum && ben) yukle().catch(() => {}); // sessiz: sıradaki turda yine denenir
}
document.addEventListener('visibilitychange', tazele);
setInterval(saatYaz, 1000);
setInterval(tazele, 60000);
saatYaz();

const ilkKod = /#ev=(\w+)/.exec(location.hash)?.[1] ?? localStorage.getItem('ev-kod');
if (!SUPABASE_URL) {
  $('#icerik').innerHTML = '<section><h2>Kurulum bekliyor</h2><p class="kucuk">Veritabanı adresi henüz ev/config.js dosyasına yazılmadı.</p></section>';
} else if (!ilkKod) {
  cizGiris();
} else {
  calistir(null, async () => {
    try {
      await eveGir(ilkKod);
    } catch (hata) {
      cizGiris();
      throw hata;
    }
  });
}
