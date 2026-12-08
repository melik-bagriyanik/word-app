# Lexio

Türkçe konuşanlar için görsel odaklı İngilizce kelime öğrenme uygulaması. Her kelime tam ekran bir kart: bir fotoğraf, kelimenin kendisi, Türkçe karşılığı, telaffuzu ve kullanımını gösteren bir örnek cümle. Altta sessizce çalışan bir aralıklı tekrar motoru hangi kelimenin ne zaman geri geleceğine karar verir.

> Durum: **MVP akışı çalışıyor.** Kelime kartı destesi → "Öğreneceğim" havuzu → seviyeye göre hikâye üretimi → vurgulu kelimeli, sesli okunabilen hikâye okuyucu. Kelimeler şimdilik `src/data/mockWords.ts` içindeki 10 B1 kelimesinden, hikâyeler (`EXPO_PUBLIC_STORY_API_URL` tanımlanana kadar) yerel bir örnek üreticiden geliyor.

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
├─ app/                expo-router rotaları — yalnızca yönlendirme
│  ├─ (tabs)/          index (kelime destesi) · stories (havuz + üretici) · profile
│  ├─ story/[id]       etkileşimli hikâye okuyucu
│  ├─ (onboarding)/    welcome · level · goals · auth            (yer tutucu)
│  └─ word/[id] · review · saved · categories · stats · settings (yer tutucu)
├─ components/
│  ├─ ui/              tasarım sistemi ilkelleri (+ SpeakButton, ProgressBar)
│  ├─ word/            WordCard · WordSheet (alttan açılan detay) · PoolWordRow
│  └─ story/           StoryParagraphView · LevelPicker · StoryRow
├─ store/              Zustand + AsyncStorage: useWordStore · useStoryStore · hidrasyon kapısı
├─ services/           storyGenerator (mock ↔ Edge Function) · speech (expo-speech sarmalayıcı)
├─ data/               mockWords · mockStoryLines · words (korpus erişimi)
├─ lib/                storyMarkup — **kelime** ayrıştırma ve çekimli eşleştirme
├─ types/ · constants/
├─ theme/              renk, boşluk, yarıçap ve tipografi token'ları
└─ hooks/
```

## Hikâye üretici

`src/services/storyGenerator.ts` iki arka uçla çalışır. `EXPO_PUBLIC_STORY_API_URL` boşsa yerel örnek üretici kullanılır; doluysa bu adrese `POST` atılır. İstek/yanıt sözleşmesi dosyanın başında yazılı. Gemini, OpenAI ya da Claude çağrısı Edge Function içinde yapılır; model anahtarı uygulamaya hiç girmez. Değişkenler için [`.env.example`](.env.example).

`expo-speech` ve AsyncStorage native modül içerir. Development build kullanıyorsan bu paketler eklendikten sonra `npx expo run:android` ile yeniden derle. iOS'ta cihaz sessiz moddayken `expo-speech` ses çıkarmaz.

Adlandırma: rotalar küçük harf (birer URL oldukları için), bileşenler PascalCase. İş mantığı `app/` içine girmez — böylece navigasyon yapısı mantığa dokunmadan değiştirilebilir.

## Notlar

- `com.lexio.app` paket kimliği geçicidir; mağaza gönderiminden önce kesinleştirilmeli.
- Gizli anahtarlar yalnızca Supabase Edge Function secrets içinde tutulur. `EXPO_PUBLIC_*` ile başlayan her değişken JS paketine gömülür ve herkes tarafından okunabilir.
