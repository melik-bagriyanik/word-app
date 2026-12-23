# Lexio — Supabase arka ucu

Uygulama hesapsız ve çevrimdışı çalışır. Supabase yalnızca üç iş için var:

- ilerlemeyi cihazlar arasında eşitlemek,
- hikâye üretmek,
- hesap silmek.

## Neler var

| Dosya | Ne yapar |
|---|---|
| `migrations/20261219000000_lexio_init.sql` | Tablolar, satır düzeyi güvenlik (RLS) ve üç RPC. |
| `migrations/20261223000000_lexio_drills.sql` | `user_words` tablosuna 10 ve 5 günlük tekrar planlarının `drill` ve `drill_step` sütunlarını ekler, `push_progress()` fonksiyonunu bu sütunları da taşıyacak şekilde yeniler. Uygulamanın bu sürümü sütunları çeker; projeye bu dosya uygulanmadan eşitleme hata verir. |
| `functions/generate-story/index.ts` | Hikâye üreten Edge Function (Deno). |
| `functions/_shared/story.ts` | İstek doğrulama, önbellek anahtarı, istem ve çıktı denetimi. İçe aktarması yoktur; aynı dosya `npm test` ile de sınanır. |

### Tablolar

`profiles`, `user_words`, `review_events`, `daily_stats`, `word_reports`, `stories`, `ai_usage`.

Her kullanıcı yalnızca kendi satırlarını okur. Uygulama tablolara doğrudan yazamaz: bütün yazmalar `push_progress()` üzerinden geçer, birleştirme kuralları da oradadır.

### RPC'ler

| RPC | Ne yapar |
|---|---|
| `push_progress(p_words, p_events, p_days, p_reports)` | Cihazdaki değişen satırları yükler. Kurallar aşağıda. |
| `story_quota()` | Kullanıcının yerel gününe göre `{limit: 3, used, remaining, resets_at}` döner. |
| `delete_account()` | Kullanıcıyı ve bütün satırlarını siler. Hikâye önbelleği kalır, sahibi `null` olur. |

`push_progress` birleştirme kuralları:

- **Tekrar takvimi:** `updated_at` değeri yeni olan kazanır.
- **Kaydetme durumu:** ayrıca `saved_at` ile birleşir. Böylece kayıt da kaydı kaldırma da kaybolmaz.
- **Cevap olayları:** `id` başına bir kez eklenir.
- **Gün sayaçları:** büyük olan değer kalır.

### Değişiklikleri çekmek

Uygulama `rev > imleç` koşuluyla sorgu atar. `rev` değerini sunucu verir, cihaz saati karışmaz.

### Hikâye üretimi

`generate-story` işleri sırayla şöyle yapar:

1. İsteği doğrular.
2. Ortak önbelleğe bakar. Aynı kelimeler, seviye ve uzunluk daha önce istendiyse hikâye ücretsiz gelir.
3. Günlük kotaya bakar: hikâye ödevi ücretsiz kullanıcı için günde 3 hikâyedir.
4. `claude-opus-5-5` modelini çağırır.
5. Sonucu saklar.

Güvenlik sınıflandırıcısı isteği reddederse sunucu tarafı yedek model devreye girer. Reddetme yine de olursa uygulamaya `502 {error: 'refusal'}` döner.

## Kurulum (kendi hesabınla)

Anahtarları kimseye yapıştırma. Hepsi aşağıdaki dosyalarda ve kendi terminalinde kalır.

1. [supabase.com](https://supabase.com) üzerinde bir proje oluştur.
2. Supabase CLI'ı kur ve giriş yap (tarayıcı açılır):
   ```sh
   brew install supabase/tap/supabase
   supabase login
   ```
3. Depo kökünde projeyi bağla ve şemayı uygula:
   ```sh
   supabase init            # config.toml yoksa bir kez
   supabase link --project-ref <proje-ref>
   supabase db push
   ```
4. Panelde **Authentication → Sign In / Providers** sayfasını aç. **Allow anonymous sign-ins** ve **Email** seçeneklerini aç.
5. **Authentication → Emails** sayfasında **Magic Link**, **Confirm signup** ve **Change Email Address** şablonlarına `{{ .Token }}` ekle. Uygulama bağlantı yerine 6 haneli kod ister.
6. Claude API anahtarını [Claude Console](https://platform.claude.com) → API Keys sayfasından al.
   1. Anahtarı `supabase/functions/.env.local` dosyasına `ANTHROPIC_API_KEY=...` olarak yaz. Bu dosya `.gitignore` tarafından zaten dışarıda tutulur.
   2. Sonra şunu çalıştır:
      ```sh
      supabase secrets set --env-file supabase/functions/.env.local
      supabase functions deploy generate-story
      ```
7. Uygulamanın kökündeki `.env.local` dosyasına **Project Settings → API** sayfasındaki iki değeri yaz:
   ```sh
   EXPO_PUBLIC_SUPABASE_URL=https://<proje-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon/publishable anahtar>
   ```
   Bu ikisi tasarım gereği herkese açıktır; veriyi RLS korur. Hizmet rolü (`service_role`) anahtarı ya da Claude anahtarı hiçbir zaman `EXPO_PUBLIC_*` değişkenine konmaz.

## Sınama

- `npm test` komutu Docker gerektirmez:
  - Göç dosyasını PGlite (WASM'da çalışan Postgres) üzerinde, Supabase'in rolleriyle gerçekten çalıştırır.
  - RLS sınırlarını ve birleştirme kurallarını doğrular.
  - Hikâye fonksiyonunun saf kısmını sınar.
- İstersen fonksiyonu yerelde de deneyebilirsin. Bu Docker ister:
  ```sh
  supabase start
  supabase functions serve generate-story --env-file supabase/functions/.env.local
  ```

## Bilinen sınırlar

- **Kota yarışı:** Aynı anda gelen iki istek kotayı birlikte geçebilir. Bu, en fazla bir hikâyelik bir aşım demektir.
- **Hesap silme:** `delete_account()` doğrudan `auth.users` satırını siler. Projen buna izin vermezse aynı işi sunucuda Admin API ile (`auth.admin.deleteUser`) yap.
