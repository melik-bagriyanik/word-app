# Lexio

Türkçe konuşanlar için görsel odaklı İngilizce kelime uygulaması. Her kelime tam ekran bir kart: fotoğraf (ya da kelimeden çizilen bir kapak), Türkçe karşılığı, telaffuzu ve örnek cümlesi. Arkada çalışan aralıklı tekrar motoru hangi kelimenin ne zaman geri geleceğine karar verir. Öğrendiğin kelimelerle seviyene uygun kısa hikâyeler de üretebilirsin.

> **Durum:** Plandaki ([`docs/lexio-plan.html`](docs/lexio-plan.html)) uygulama tarafı tamam: bütün ekranlar, cihazdaki veritabanı, aralıklı tekrar, eşitleme, bildirimler ve 200 kelimelik içerik. Supabase arka ucunun kodu ve testleri hazır, ama henüz bir projeye kurulmadı. Kurulmadan da uygulama hesapsız ve tamamen çevrimdışı çalışır. Senin hesaplarını ya da kararını bekleyen işler: [Yayından önce](#yayından-önce).

## Ne yapıyor

- **Bugün:** günün özeti ve sıradaki adım: tekrar bekleyen kelimeler, zorlandığın kelimeler, günlük hedef, seri. *Bu hafta* şeridi pazartesiden pazara gider; bugün halkayla işaretlidir, gelmemiş günler soluk durur. Sekmedeki sayı bugün tekrar bekleyen kelimelerin sayısıdır.
- **Öğren:** yeni kelime destesi, günlük hedefin kadar. Sağa kaydır "biliyorum", sola "bilmiyorum". Cevap verilen kelime destede bir daha çıkmaz: bildiğin kelime ertesi gün Tekrar'a gelir, bilmediğin kelime *Bilmediklerim* listesine girer ve 10 gün boyunca sorulur.
- **Tekrar:** kelimenin anlamı gizli gelir. Türkçe anlamını yazıp *Kontrol et*'e basarsın ya da *Cevabı göster*'i seçersin. Uygulama cevabın doğru, neredeyse doğru (küçük bir yazım hatası) ya da yanlış olduğunu söyler. Türkçe harfler, büyük-küçük harf ve noktalama önemsenmez; anlamlardan biri yeter, fiil "etmek/olmak" olmadan da kabul edilir. Sonra dört seçenek çıkar: Bilmiyorum · Zor · Biliyorum · Çok kolay. Her düğmenin altında kelimenin ne zaman döneceği yazar. Bir oturumda her kelime bir kez sorulur. Artık sorulmasını istemediğin kelimeyi kartın üstündeki *Bir daha sorma* ile çıkarırsın: kelime öğrenildi sayılır ve tekrarlara gelmez. *Geri al* kelimeyi planıyla birlikte geri getirir.
- **Bilmediklerim:** 10 ya da 5 günlük planı süren kelimeler ve her birinin sıradaki tekrar günü. *Bu kelimeleri çalış* vakti gelmeden pratik yaptırır.
- **Kelime defterim:** bir yerde gördüğün kelimeyi Türkçe anlamıyla not edersin; istersen nerede gördüğünü ve geçtiği cümleyi de yazarsın. Eklenen kelime 10 günlük plana girer: ertesi gün Tekrar'da sorulur, sonra 2., 4., 7. ve 10. günlerde. Aynı kelime defterde zaten varsa ikinci kez eklenmez, uygulama var olan kaydı açmayı önerir. Kelime sözlükte de varsa kartını gösterir; yine de kendi notunla ekleyebilirsin. *Defterimi çalış* yalnızca defterdeki kelimeleri sorar. Defter bu telefonda saklanır ([Bilinen sınırlar](#bilinen-sınırlar)).
- **Kelime ağacım:** kaç kelime bildiğin ve hangi konuda ne kadar bildiğin. Her dal bir konu, her yaprak bir kelime; yaprağın rengi kelimenin durumunu gösterir: öğrenildi, tekrarda, öğreniliyor, henüz değil. Tekrarda ya da öğrenilmiş kelimeler "bildiğin" sayılır. Bir dala dokununca o konunun sayıları çıkar, *Kelimeler* konunun listesini açar. Altta konular en iyi bildiğinden başlayarak sıralanır. Defterdeki kelimeler *Defterim* dalında durur.
- **Kelime detayı:** anlam, IPA ve sesli okuma, üç örnek cümle, eş ve zıt anlamlılar, "10 yaşındaymışım gibi anlat" açıklaması, kategoriler, kaydetme, hatalı içeriği bildirme, *Öğrendim* ve *Askıya al*. Bu iki düğmeye yeniden basmak değişikliği geri alır; kelime önceki planına döner.
- **Hikâyeler:** seçtiğin 3–8 kelimeyle, seviyene uygun bir hikâye. Vurgulu kelimeye dokununca anlamı açılır; hikâye sesli okunabilir. Günde 3 hikâye üretilebilir. Aynı kelimeler, seviye ve uzunlukla daha önce üretilmiş bir hikâye kotadan düşmez.
- **Profil:** kaydedilenler, kelime defteri, kelime ağacı, 12 konu kategorisi, istatistikler (seri, 12 haftalık ısı haritası, hatırlama oranı) ve ayarlar.
- **Başlangıç:** karşılama → seviye seçimi ya da kısa seviye testi → günlük hedef (5, 10, 20 ya da 30 kelime) ve hatırlatma saati.
- **Hesap:** uygulama hesapsız başlar. İstersen e-postana gelen 6 haneli kodla hesabını kaydedersin; ilerlemen cihazlar arasında eşitlenir.
- **Hatırlatma:** seçtiğin saatte günde bir yerel bildirim. Tekrar bekleyen kelime varsa sayısını, yoksa günün yeni kelimelerini söyler.

### Tekrar takvimi

| Cevap | Kelime planda değilse | Kelime plandaysa |
| --- | --- | --- |
| Bilmiyorum | 10 günlük plan başlar: 1., 2., 4., 7. ve 10. gün sorulur | Plan baştan başlar |
| Zor | 5 günlük plan başlar: 1., 3. ve 5. gün sorulur | Aynı aralık bir kez daha |
| Biliyorum | Merdivende bir kutu ileri | Planın sıradaki günü |
| Çok kolay | Merdivende iki kutu ileri | Planın bir günü atlanır |

- **Merdiven:** 1, 2, 4, 8, 16, 35 ve 90 gün. Aralık, kelimenin kolaylık katsayısıyla ölçeklenir ve ±%10 kaydırılır.
- **Plan bitince:** kelime merdivene en az 4 günlük kutudan döner.
- **Erken pratik:** vakti gelmeden verilen cevap planı kaydırmaz. Yalnızca Bilmiyorum planı baştan başlatır.

Kurallar [`src/srs/scheduler.ts`](src/srs/scheduler.ts), cevap kontrolü [`src/srs/answerCheck.ts`](src/srs/answerCheck.ts) dosyasında.

## Teknoloji

| Katman | Seçim |
| --- | --- |
| Uygulama | Expo SDK 57, React Native 0.86, React 19, TypeScript (strict) |
| Gezinme | Expo Router (dosya tabanlı, tipli rotalar) |
| Animasyon | Reanimated 4 + Gesture Handler; kaydırma UI iş parçacığında çalışır |
| Cihazdaki veri | expo-sqlite: ilerleme, tekrar takvimi, cevap geçmişi, günlük sayaçlar |
| Durum | Zustand: ayarlar, deste, hikâyeler |
| Arka uç | Supabase: Postgres + RLS, anonim ve e-posta girişi, Edge Functions |
| Yapay zekâ | Claude (`claude-opus-5-5`), yalnızca hikâye fonksiyonunda ve içerik betiğinde |
| Testler | `node:test`; Postgres testleri Docker gerektirmez, PGlite üzerinde çalışır |

Mimarinin ana fikri **içerik ile kullanıcı verisini ayırmak.** Kelime içeriği bir kez, bilgisayarda çalışan bir betikle hazırlanır ve uygulamaya gömülür. Uygulama çalışırken kelime başına hiçbir şey üretmez; bu yüzden çevrimdışı çalışır ve maliyeti kullanıcı sayısıyla artmaz. Kullanıcının ilerlemesi önce cihazdaki SQLite'a yazılır, ağ varsa arka planda eşitlenir.

## Çalıştırma

```bash
npm install
npx expo start --go      # Expo Go ile; iOS simülatörü için terminalde i'ye bas
```

Proje `expo-dev-client` içerdiği için `npx expo start` tek başına development build arar. Expo Go için `--go` gerekir.

Expo Go'da bildirimler sınırlıdır. Hatırlatmaları gerçekten denemek için development build kullan:

```bash
npm run ios              # ya da npm run android; Xcode / Android Studio gerekir
```

Proje EAS'a bağlı (`@melik90/lexio`). Development build'i bulutta derlemek için:

```bash
npx eas-cli@latest build --profile development --platform ios
```

**Örnek veri:** Geliştirme sürümünde *Ayarlar → Hakkında → Örnek veri (geliştirici)* 30 günlük bir geçmiş oluşturur. İstatistik ve tekrar ekranlarını dolu görmek için kullan.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npx expo start --go` | Metro + Expo Go |
| `npm run ios` / `npm run android` | Development build derler ve açar |
| `npm test` | Bütün testler |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm run doctor` | `expo-doctor`: bağımlılık ve yapılandırma denetimi |
| `npm run corpus` | İçerik dosyalarını denetler, `src/data/corpus.ts` dosyasını yeniden yazar |

## Ortam değişkenleri

[`.env.example`](.env.example) dosyasını `.env.local` adıyla kopyala. Bu dosya git'e girmez.

| Değişken | Kim okur | Ne zaman gerekir |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Uygulama | Hesap, eşitleme ve gerçek hikâye üretimi için. Boşsa uygulama çevrimdışı çalışır, hikâyeler yerel örnek üreticiden gelir. |
| `UNSPLASH_ACCESS_KEY` | İçerik betiği | Yalnızca `--photos` için. |
| `ANTHROPIC_API_KEY` | İçerik betiği | Yalnızca `--photos` ve `--enrich` için, `ant auth login` yapmadıysan. |

`EXPO_PUBLIC_` ile başlayan her değer uygulama paketine gömülür ve uygulamayı indiren herkes okuyabilir. Supabase'in URL'si ve anon anahtarı tasarım gereği herkese açıktır; veriyi RLS korur. Claude anahtarı ve Supabase `service_role` anahtarı hiçbir zaman `EXPO_PUBLIC_` değişkenine konmaz. Hikâye fonksiyonunun Claude anahtarı Supabase'in sırlarında (secrets) durur.

## Arka uç (Supabase)

Kurulum adım adım [`supabase/README.md`](supabase/README.md) dosyasında. Kısaca:

1. Bir Supabase projesi aç, `supabase db push` ile şemayı uygula.
2. Anonim girişi ve e-posta girişini aç. E-posta şablonlarına `{{ .Token }}` ekle: uygulama bağlantı değil, 6 haneli kod ister.
3. Claude anahtarını fonksiyonun sırlarına koy, `generate-story` fonksiyonunu yayınla.
4. Proje URL'sini ve anon anahtarını `.env.local` dosyasına yaz.

Eşitleme şöyle çalışır:

- Her değişiklik önce cihazdaki veritabanına yazılır ve gönderilecek diye işaretlenir.
- Eşitleme uygulama açılınca, öne gelince ve arka plana geçince çalışır. Değişen satırları `push_progress()` ile gönderir, sonra sunucuda değişenleri `rev > imleç` sorgusuyla çeker.
- Birleştirme kuralları sunucudadır: tekrar takviminde yeni olan kazanır, kaydetme durumu ayrıca birleşir, cevaplar bir kez eklenir, gün sayaçlarında büyük olan kalır.
- Cihazda başka bir hesaba geçilirse yereldeki her şey yeniden gönderilir ve iki taraf birleşir.

## Kelime içeriği

Uygulamada 200 kelime var:

- `src/data/mockWords.ts`: elle denetlenmiş, fotoğraflı 10 B1 kelimesi.
- `src/data/corpus.ts`: içerik betiğinin ürettiği 190 kelime (A2: 60, B1: 70, B2: 60).

Kaynak `scripts/pipeline/content/*.json` dosyalarıdır. Her kelimede Türkçe anlam, IPA, tanım, üç örnek cümle, eş ve zıt anlamlılar, "10 yaşındaymışım gibi anlat" açıklaması ve kategoriler bulunur. Betik her girdiyi denetler:

- kelime `seed.json` listesinde olmalı,
- sözcük türü ve seviye listeyle uyuşmalı,
- her örnek cümle kelimeyi ya da çekimli bir hâlini içermeli.

```bash
npm run corpus                         # denetle ve src/data/corpus.ts'i yaz; ağ gerekmez
npm run corpus -- --photos             # Unsplash'te ara, Claude her kelimeye uygun fotoğrafı seçsin
npm run corpus -- --enrich             # seed.json'da içeriği olmayan kelimeler için Claude taslak yazsın
npm run corpus -- --photos --limit 5   # önce birkaç kelimeyle dene
```

- **Giriş:** `--photos` ve `--enrich` için Claude'a giriş gerekir: `ant auth login` ya da `.env.local` içinde `ANTHROPIC_API_KEY`. `--photos` ayrıca `UNSPLASH_ACCESS_KEY` ister ([unsplash.com/oauth/applications](https://unsplash.com/oauth/applications)).
- **Çıktılar:** Seçilen fotoğraflar `content/photos.json` dosyasına yazılır. `--enrich` taslakları `content/generated.json` dosyasına yazar ve sonraki `npm run corpus` bu dosyayı da derlemeye katar. Commit etmeden önce oku.
- **Fotoğrafsız kelimeler:** Cihaz, kelimeden bir kapak çizer; içerik fotoğrafsız da eksiksizdir. Şu an 190 kelimenin hiçbirinde fotoğraf yok.
- **Unsplash kuralları:** Fotoğraflar Unsplash'in adresinden gösterilir. Seçilen her fotoğraf için indirme Unsplash'e bildirilir. Fotoğrafçının adı kartta ve detayda, profiline bağlantıyla yazılır.
- **İstek sınırı:** Unsplash'in deneme anahtarı saatte 50 istekle sınırlıdır. Limit dolunca betik bir saat bekleyip kaldığı yerden devam eder.
- **Denetim:** İçerik Claude'la yazıldı. Her `npm run corpus` çalışması `scripts/pipeline/.work/review.md` listesini yeniler. Yayından önce bu listeyi ana dili Türkçe olan biri okumalı.

## Yapı

```
src/
├─ app/                 rotalar (expo-router); iş mantığı burada değil
│  ├─ (onboarding)/     welcome · level · placement (seviye testi) · goals
│  ├─ (tabs)/           index (Bugün) · learn (Öğren) · stories (Hikâyeler) · profile (Profil)
│  ├─ word/[id]         kelime detayı (alttan açılan sayfa)
│  ├─ review            tekrar oturumu
│  ├─ story/[id]        hikâye okuyucu
│  ├─ category/[slug]   bir kategorinin kelimeleri
│  ├─ unknown           Bilmediklerim
│  ├─ tree              Kelime ağacım
│  ├─ notebook/         index (Kelime defterim) · edit (kelime ekleme ve düzenleme)
│  ├─ saved · categories · stats · settings · account
│  └─ dev/              tokens · seed (yalnızca geliştirme sürümünde)
├─ components/          ekran gruplarına göre: deck, word, detail, review, story, home,
│                       browse, saved, stats, settings, onboarding, tree; ui/ tasarım sistemi
├─ db/                  SQLite: şema, ilerleme yazma ve okuma, kelime defteri, eski veriyi
│                       içe aktarma, örnek veri
├─ srs/                 zamanlayıcı (SM-2 Lite + 10 ve 5 günlük planlar), cevap kontrolü,
│                       günlük kuyruk, oturumlar, seri
├─ sync/                eşitleme: gönderilecek satırlar, birleştirme, gönder ve çek motoru
├─ services/            supabase, giriş, hesap işlemleri, bildirimler, hikâye üretimi, sesli okuma
├─ store/               Zustand: ayarlar, deste, hikâyeler
├─ data/                corpus.ts (betik üretir) · mockWords · words (erişim)
├─ lib/                 saf yardımcılar: tarih, biçim, istatistik, seviye testi, kapak,
│                       kelime ağacının sayımı ve çizimi, …
└─ constants/ · types/ · theme/ · hooks/
supabase/               şema + RLS + RPC'ler, generate-story fonksiyonu, kurulum rehberi
scripts/pipeline/       içerik betiği, kelime listesi ve içerik dosyaları
tests/                  birim testleri ve veritabanı testleri
docs/lexio-plan.html    ürün ve mimari planı
```

Rotalar küçük harfle yazılır (birer URL oldukları için), bileşenler PascalCase. Navigasyon yapısı iş mantığına dokunmadan değiştirilebilsin diye mantık `app/` dışında durur.

## Plandan ayrılan kararlar

- **Kategoriler:** sınav listeleri yerine 12 konu kategorisi var (Günlük hayat, Ev, Yemek, Seyahat…).
- **Tekrar ekranı:** önce anlamı yazarsın; dört seçenek cevap kontrol edildikten sonra görünür. Takvimi uygulamanın kararı değil senin seçimin belirler, böylece eş anlamlı bir kelime yüzünden yanlış sayılan cevap kelimeyi geri atmaz.
- **Bilinmeyen kelime:** planda 10 dakika sonra aynı oturumda geri geliyordu. Şimdi ertesi günden başlayan 10 günlük bir plana girer, Zor da 5 günlük bir plan başlatır ([Tekrar takvimi](#tekrar-takvimi)). Bir oturumda her kelime bir kez sorulur.
- **Öğren destesi:** planda tekrarlar yeni kelimelerle karışıktı (üç tekrara bir yeni kelime). Şimdi destede yalnızca yeni kelimeler var; tekrarlar Tekrar ekranında.
- **Kaydetme:** tekrar takviminden ayrı, kendi zamanına (`saved_at`) göre birleşir. İki cihazda aynı anda kaydetme ve çalışma birbirini ezmez.
- **Seviyeler:** içerik A2–B2 aralığında. C2 seçeneği yok. C1 seçilebilir ama henüz C1 kelimesi yok; bu kullanıcıya en yakın seviyelerden kelime gelir. Seviye testi en çok B2 önerir.
- **Bildirimler:** sunucudan gelmez, cihazda planlanır. Uygulama her arka plana geçtiğinde önümüzdeki 7 gün yeniden kurulur.
- **Giriş:** yalnızca anonim başlangıç ve e-posta kodu var. Apple ve Google ile giriş yok.

## APK olarak yayınlama

`preview` profili, Play Store olmadan dağıtılabilen bir APK üretir. Uygulama kimliği `com.melikbagriyanik.lexio`. APK iki yoldan derlenebilir.

**GitHub Actions (ücretsiz):** `v` ile başlayan bir etiket itildiğinde [`android-apk.yml`](.github/workflows/android-apk.yml) çalışır. APK'yı GitHub'ın sunucusunda derler ve bir GitHub sürümüne (*Releases*) `lexio.apk` olarak ekler. EAS'ın yerel derleme modunu kullandığı için EAS kotasından düşmez. Depoda `EXPO_TOKEN` adlı bir gizli değişken (expo.dev erişim anahtarı) bulunmalı.

```bash
git tag v1.0.1 && git push origin v1.0.1
```

En yeni APK'nın kalıcı bağlantısı: `https://github.com/melik-bagriyanik/word-app/releases/latest/download/lexio.apk`

**EAS bulutu:** Ücretsiz planda aylık Android derleme hakkı sınırlıdır. Derleme bitince EAS bir sayfa bağlantısı verir; bağlantıyı bilen herkes uygulamayı oradan kurabilir.

```bash
npx eas-cli@latest build -p android --profile preview
```

İki yolda da:

- **Sürüm kodu:** EAS tutar ve her derlemede artırır. Yeni APK eskisinin üstüne kurulur, cihazdaki ilerleme kalır.
- **İmza anahtarı:** EAS'ta saklanır. Güncellemeler aynı anahtarla imzalanmazsa telefon kurmayı reddeder. Yedek için `eas credentials` → Android → preview → *Download credentials from EAS to credentials.json*. Bu dosyalar git'e girmez.
- **Supabase değerleri:** `.env.local` bulut derlemesine gitmez. Değerleri EAS'a ekle:
  ```bash
  eas env:set --name EXPO_PUBLIC_SUPABASE_URL --value https://<proje-ref>.supabase.co --environment preview --visibility plaintext
  eas env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-anahtar> --environment preview --visibility plaintext
  ```

## Yayından önce

Bunlar senin hesaplarını ya da kararını istiyor:

1. **Supabase projesi:** [`supabase/README.md`](supabase/README.md) adımları. Kurulana kadar hesap ekranı kapalı kalır, eşitleme çalışmaz, hikâyeler örnek üreticiden gelir.
2. **Fotoğraflar:** Unsplash anahtarıyla `npm run corpus -- --photos`.
3. **İçerik denetimi:** `scripts/pipeline/.work/review.md` listesini ana dili Türkçe olan biri okumalı. İçeriği yazarken şu kelimelerin karşılıkları özellikle kontrol edilmek üzere işaretlendi: memory, competition, interview, harvest, landscape, shelter, argue, gather, valuable, nervous, survive, wander, proud, fortune, workshop, assemble, genuine, vivid, isolated, consume, glimpse, commute, landmark, inherit, deliberate, cherish, market, warm, luggage, pack, deliver, rent, healthy, cross, carry.
4. **Mağaza:** Play Store ve App Store için Google Play ve Apple Developer hesapları gerekir. `production` profili Play Store'a yüklenecek AAB dosyasını üretir.
5. **Hata ve kullanım takibi:** Sentry ya da PostHog bağlı değil. Bağlantı noktaları hazır: [`setReporter`](src/lib/logger.ts) ve [`setAnalyticsSink`](src/lib/analytics.ts).
6. **Apple / Google ile giriş:** yapılmadı. Google ile giriş eklenirse App Store kuralları gereği Apple ile giriş (ya da eşdeğeri) de gerekir.

## Bilinen sınırlar

- **Hikâye kotası:** aynı anda gelen iki istek kotayı birlikte geçebilir; aşım en fazla bir hikâyedir.
- **Hesap silme:** `delete_account()` doğrudan `auth.users` satırını siler. Projen buna izin vermezse aynı işi sunucuda Admin API ile yap.
- **Sesli okuma:** iOS'ta cihaz sessiz moddayken ses çıkmaz.
- **Kelime defteri:** yalnızca bu telefonda saklanır. Hesaba eşitlenmez, başka bir cihaza geçmez. Hesaptan çıkmak, ilerlemeyi sıfırlamak ya da uygulamayı silmek defteri de siler; uygulama çıkış ve sıfırlama öncesinde bunu söyler.
- **Android'de kelime sayfası:** alttan açılan kelime sayfası açıkken kısa bildirimler (toast) sayfanın arkasında kalır, *Geri al* orada görünmez. *Öğrendim* ve *Askıya al* için aynı düğmeye yeniden basmak yeter.
