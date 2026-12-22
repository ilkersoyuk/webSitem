# İlker Ahmet Söyük – Kişisel Site

Yayın adresi: https://ilkersoyuk.github.io/webSitem/

Derleme veya paket kurulumu gerektirmeyen statik site. Yerelde denemek için klasörde `python -m http.server` çalıştırıp `http://localhost:8000` adresini açın.

## Yapı

- `index.html`: tanıtım, öne çıkan projeler, teknolojiler, ilgi alanları.
- `html/projeler.html` ve `html/proje-*.html`: proje listesi (kategori filtreli) ve proje sayfaları.
- `html/`: özgeçmiş, ilgi alanları, Kastamonu, Fenerbahçe, iletişim.
- `en.html`: İngilizce özet. `404.html`, `sitemap.xml`.
- `css/site.css`: tüm stiller.
- `html/script.js`: menü, galeri, filtre, iletişim formu.
- `html/effects.js`: ana sayfa canlı arka planı. `html/gather.js`: toplanan kartlar ve 3D cisimler. `html/media.js`: videolar.
- `jpg/`, `video/`: görseller ve sıkıştırılmış videolar.

## Dış bağımlılıklar

- 3D cisimler için three.js 0.170.0 jsDelivr üzerinden yüklenir. WebGL yoksa indirilmez, düz arka plan kalır.
- İletişim formu, anahtar tanımlıysa Web3Forms hizmetine gönderir.

## İletişim formunu etkinleştirme

1. https://web3forms.com adresinde e-posta adresinizle ücretsiz bir Access Key alın.
2. `html/iletisim.html` içinde `data-key=""` kısmına yapıştırın.

Anahtar boşken form yalnızca e-posta taslağı hazırlar ve hiçbir yere veri göndermez. Access Key herkese açık olacak şekilde tasarlanmıştır; parola değildir.

## Hareket tercihi

"Hareketi durdur" / "Videoları durdur" seçimi tarayıcıda (`localStorage`, `motionPaused`) saklanır.

## Video ve görsel kaynakları

- Videolar Pexels'ten alınmıştır; bazıları temsilî olabilir.
- Dışarıya yayımlamadan önce kulüp ve spor görsellerinin kullanım izinlerini kontrol edin.

## Fenerbahçe sayfası kaynakları

- Kuruluş yılı: [Fenerbahçe Spor Kulübü tüzüğü](https://media.fenerbahce.org/getmedia/f2279e20-35af-4e5a-a333-49d52711511d/FenerbahceTuzuk.pdf.aspx#page=15)
- 2016–17 EuroLeague: [basın bülteni](https://mediacentre.euroleague.net/uploads/communication/print_server/19438.pdf#page=1)
- 2011–12 CEV Şampiyonlar Ligi: [arşiv](https://championsleague.cev.eu/en/history)

## Diğer klasörler

- `en/`: İngilizce proje, özgeçmiş ve iletişim sayfaları (ana sayfası `en.html`).
- `cv/`: indirilebilir özgeçmiş PDF'leri (telefon ve adres içermez). Özgeçmiş değişirse yeniden üretin.
- `jpg/proje/`: proje ekran görüntüleri ve `-sema.svg` akış şemaları. `jpg/foto/`: özgür lisanslı fotoğraflar (kaynaklar sayfa altlarında). `jpg/paylasim/`: sosyal medya paylaşım görselleri.

## Ev Defteri (`ev/`)

Ev arkadaşları için ortak hesap ve temizlik takibi. Yayın adresi: https://ilkersoyuk.github.io/webSitem/ev/

Kurulum (bir kez):

1. https://supabase.com adresinde ücretsiz proje açın.
2. SQL Editor'a `ev/kurulum.sql` içeriğini yapıştırıp çalıştırın.
3. Project Settings > API Keys sayfasındaki proje adresini ve **publishable** anahtarı `ev/config.js` dosyasına yazın. `secret` / `service_role` anahtarını asla yazmayın.
4. Yayımlayın, siteyi açıp evi kurun, Ev sekmesindeki davet bağlantısını paylaşın.

- Parola yoktur: ev kodunu bilen herkes kayıtları görebilir ve değiştirebilir.
- Hesap mantığı `ev/mantik.js`, testi `node ev/test.mjs`. Kuruş paylaşımı ve temizlik dağıtımı `ev/kurulum.sql` içindedir.
- Fiş toplamı, jsDelivr'den yüklenen Tesseract.js ile telefonda okunur. Fişin küçültülmüş kopyası veritabanında saklanır.
- Ücretsiz Supabase projesi bir hafta hiç kullanılmazsa durur; panelden yeniden başlatılır.
