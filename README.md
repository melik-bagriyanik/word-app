# Lexio

Türkçe konuşanlar için görsel odaklı İngilizce kelime öğrenme uygulaması. Her kelime tam ekran bir kart: bir fotoğraf, kelimenin kendisi, Türkçe karşılığı, telaffuzu ve kullanımını gösteren bir örnek cümle. Altta sessizce çalışan bir aralıklı tekrar motoru hangi kelimenin ne zaman geri geleceğine karar verir.

> Durum: **geliştirme aşamasında.** 20 adımlık yol haritasının 1. adımı tamamlandı (proje iskeleti). Henüz özellik kodu yok.

## Ürün

- **Kelime destesi** — kartları kaydırarak cevapla: sağa "biliyorum", sola "bilmiyorum".
- **Aralıklı tekrar** — yanlış bilinen kelimeler artan aralıklarla geri döner (1, 2, 4, 8, 16, 35, 90 gün).
- **AI hikâye üreteci** — zorlandığın kelimelerden doğal, seviyene uygun kısa hikâyeler. Vurgulanan kelimelere dokunarak anlamını gör.
- **Günlük hedef ve seri** — abartılı oyunlaştırma yok; üç dürüst sayı: öğrenilen kelime, seri, seviye ilerlemesi.

Tam ürün konsepti, mimari, veritabanı şeması ve yol haritası: [`docs/lexio-plan.html`](docs/lexio-plan.html)

## Teknoloji

| Katman | Seçim |
| --- | --- |
| Uygulama | Expo SDK 57, React Native 0.86, React 19, TypeScript (strict) |
| Navigasyon | Expo Router (dosya tabanlı, tipli rotalar) |
| Animasyon | Reanimated 4 + Gesture Handler (kaydırma tamamen UI thread'de) |
| Yerel veri | expo-sqlite + Drizzle — kelime korpusu ve tüm ilerleme cihazda |
| Durum | Zustand (oturum) + TanStack Query (yalnızca uzak veri) |
| Backend | Supabase — Postgres + RLS, Auth, Storage, Edge Functions |
| AI | Claude (`claude-opus-5`), yalnızca Edge Functions üzerinden |

Mimarinin temel fikri: **içerik düzlemi ile kullanıcı düzlemini ayırmak.** Tanımlar, çeviriler, görseller ve sesler bir kez, çevrimdışı bir toplu iş hattında üretilir ve uygulamaya salt-okunur bir SQLite dosyası olarak gömülür. Çalışan uygulama kelime başına içerik veya görsel üretmez — bu yüzden hem çevrimdışı çalışır hem de maliyeti kullanıcı sayısıyla artmaz.

## Kurulum

```bash
npm install
npx expo start
```

Şu anki bağımlılıklar Expo Go ile uyumlu. 6. adımdan (expo-sqlite) sonra development build gerekir:

```bash
npx eas init
npx eas build --profile development --platform android
```

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm start` | Metro geliştirme sunucusu |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm run doctor` | `expo-doctor` — bağımlılık ve config denetimi |

## Yapı

```
src/
├─ app/              expo-router rotaları — yalnızca yönlendirme
│  ├─ (onboarding)/  welcome · level · goals · auth
│  ├─ (tabs)/        ana sayfa · öğren · hikâyeler · profil
│  ├─ word/[id]      story/[id]      review
│  └─ saved · categories · stats · settings
├─ components/ui/    tasarım sistemi ilkelleri
├─ theme/            renk, boşluk ve yarıçap token'ları
└─ hooks/
```

Adlandırma: rotalar küçük harf (birer URL oldukları için), bileşenler PascalCase. İş mantığı `app/` içine girmez — böylece navigasyon yapısı mantığa dokunmadan değiştirilebilir.

## Notlar

- `com.lexio.app` paket kimliği geçicidir; mağaza gönderiminden önce kesinleştirilmeli.
- Gizli anahtarlar yalnızca Supabase Edge Function secrets içinde tutulur. `EXPO_PUBLIC_*` ile başlayan her değişken JS paketine gömülür ve herkes tarafından okunabilir.
