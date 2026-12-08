import type { Word } from '@/types/word';

/**
 * Unsplash CDN URL for a photo id. 1080px wide is enough for a full-width card
 * on a 3x phone; `auto=format` serves WebP/AVIF where the client accepts it.
 */
function unsplash(photoId: string): string {
  return `https://images.unsplash.com/photo-${photoId}?w=1080&q=80&auto=format&fit=crop`;
}

/**
 * Ten B1 words — the MVP corpus until the bundled SQLite corpus replaces it.
 *
 * Every photo was opened and checked against its word, and each example
 * sentence is written to describe its photo, so the picture and the sentence
 * reinforce each other instead of competing.
 */
export const mockWords: readonly Word[] = [
  {
    id: 'achieve',
    word: 'achieve',
    phonetic: '/əˈtʃiːv/',
    partOfSpeech: 'verb',
    level: 'B1',
    meaningTr: 'başarmak, ulaşmak, elde etmek',
    imageUrl: unsplash('1519834785169-98be25ec3f84'),
    example: 'After months of training, she finally achieved her goal of climbing the mountain.',
    exampleTr: 'Aylarca süren antrenmanın ardından sonunda dağa tırmanma hedefine ulaştı.',
  },
  {
    id: 'afford',
    word: 'afford',
    phonetic: '/əˈfɔːrd/',
    partOfSpeech: 'verb',
    level: 'B1',
    meaningTr: '(parası) yetmek, karşılayabilmek',
    imageUrl: unsplash('1579621970563-ebec7560ff3e'),
    example: "We can't afford a new car yet, so we save a little money every month.",
    exampleTr: 'Henüz yeni bir arabaya paramız yetmiyor, bu yüzden her ay biraz para biriktiriyoruz.',
  },
  {
    id: 'borrow',
    word: 'borrow',
    phonetic: '/ˈbɑːroʊ/',
    partOfSpeech: 'verb',
    level: 'B1',
    meaningTr: 'ödünç almak',
    imageUrl: unsplash('1481627834876-b7833e8f5570'),
    example: 'I borrowed three books from the library last week.',
    exampleTr: 'Geçen hafta kütüphaneden üç kitap ödünç aldım.',
  },
  {
    id: 'challenge',
    word: 'challenge',
    phonetic: '/ˈtʃælɪndʒ/',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: 'zorluk, meydan okuma',
    imageUrl: unsplash('1522163182402-834f871fd851'),
    example: 'Learning to climb was a real challenge, but she never gave up.',
    exampleTr: 'Tırmanmayı öğrenmek gerçek bir zorluktu ama asla pes etmedi.',
  },
  {
    id: 'convince',
    word: 'convince',
    phonetic: '/kənˈvɪns/',
    partOfSpeech: 'verb',
    level: 'B1',
    meaningTr: 'ikna etmek',
    imageUrl: unsplash('1552664730-d307ca884978'),
    example: 'She convinced the whole team to try her new idea.',
    exampleTr: 'Bütün ekibi yeni fikrini denemeye ikna etti.',
  },
  {
    id: 'curious',
    word: 'curious',
    phonetic: '/ˈkjʊriəs/',
    partOfSpeech: 'adjective',
    level: 'B1',
    meaningTr: 'meraklı',
    imageUrl: unsplash('1516627145497-ae6968895b74'),
    example: 'Children are naturally curious about the world around them.',
    exampleTr: 'Çocuklar doğaları gereği etraflarındaki dünyaya karşı meraklıdır.',
  },
  {
    id: 'deadline',
    word: 'deadline',
    phonetic: '/ˈdedlaɪn/',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: 'son teslim tarihi',
    imageUrl: unsplash('1501139083538-0139583c060f'),
    example: "The deadline for the project is next Friday, so we don't have much time.",
    exampleTr: 'Projenin son teslim tarihi gelecek cuma, bu yüzden fazla vaktimiz yok.',
  },
  {
    id: 'environment',
    word: 'environment',
    phonetic: '/ɪnˈvaɪrənmənt/',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: 'çevre, ortam',
    imageUrl: unsplash('1542601906990-b4d3fb778b09'),
    example: 'We should all do more to protect the environment.',
    exampleTr: 'Çevreyi korumak için hepimiz daha fazlasını yapmalıyız.',
  },
  {
    id: 'habit',
    word: 'habit',
    phonetic: '/ˈhæbɪt/',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: 'alışkanlık',
    imageUrl: unsplash('1484480974693-6ca0a78fb36b'),
    example: 'Writing a to-do list every morning is a good habit.',
    exampleTr: 'Her sabah yapılacaklar listesi yazmak iyi bir alışkanlıktır.',
  },
  {
    id: 'journey',
    word: 'journey',
    phonetic: '/ˈdʒɜːrni/',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: 'yolculuk, seyahat',
    imageUrl: unsplash('1469854523086-cc02fe5d8800'),
    example: 'Our journey across the country took two weeks.',
    exampleTr: 'Ülkeyi baştan başa geçen yolculuğumuz iki hafta sürdü.',
  },
];
