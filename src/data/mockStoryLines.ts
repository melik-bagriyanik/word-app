import type { StoryLevel, StoryParagraph } from '@/types/story';

/**
 * Raw material for the mock story generator. One continuous plot — Elif's
 * first months working in London — written so that any subset of the lines,
 * read in `order`, still tells a coherent story.
 *
 * Each line marks its target word with **double asterisks**, the same markup
 * the real generator is asked to produce.
 */

type Line = StoryParagraph & { order: number };

export const wordLines: Record<string, Line> = {
  journey: {
    order: 10,
    en: "The **journey** from Istanbul to London took almost five hours, but Elif didn't sleep for a minute.",
    tr: "İstanbul'dan Londra'ya yolculuk neredeyse beş saat sürdü ama Elif bir dakika bile uyumadı.",
  },
  afford: {
    order: 20,
    en: 'London was expensive, and at first she could only **afford** a tiny room above a bakery.',
    tr: 'Londra pahalıydı ve başta yalnızca bir fırının üstündeki minicik bir odaya parası yetiyordu.',
  },
  environment: {
    order: 30,
    en: 'Everything in her new **environment** felt different: the weather, the food, even the way people said hello.',
    tr: 'Yeni ortamındaki her şey farklı geliyordu: hava, yemekler, hatta insanların selam veriş şekli bile.',
  },
  curious: {
    order: 40,
    en: 'Her neighbour Tom, a **curious** old man with a big dog, asked her a hundred questions about Turkey.',
    tr: 'Komşusu Tom, kocaman köpeği olan meraklı yaşlı bir adam, ona Türkiye hakkında yüzlerce soru sordu.',
  },
  habit: {
    order: 50,
    en: 'She made it a **habit** to write five new English words in her notebook every morning.',
    tr: 'Her sabah defterine beş yeni İngilizce kelime yazmayı alışkanlık haline getirdi.',
  },
  borrow: {
    order: 60,
    en: 'On Saturdays she would **borrow** novels from the library and read them in the park.',
    tr: 'Cumartesileri kütüphaneden roman ödünç alır, onları parkta okurdu.',
  },
  challenge: {
    order: 70,
    en: 'Understanding fast conversations at work was her biggest **challenge**.',
    tr: 'İşteki hızlı konuşmaları anlamak onun en büyük zorluğuydu.',
  },
  deadline: {
    order: 80,
    en: 'When her first big **deadline** came, she stayed at the office until midnight.',
    tr: 'İlk büyük teslim tarihi geldiğinde ofiste gece yarısına kadar kaldı.',
  },
  convince: {
    order: 90,
    en: 'Her manager had to **convince** her to present the project herself.',
    tr: 'Müdürü, projeyi kendisinin sunması için onu ikna etmek zorunda kaldı.',
  },
  achieve: {
    order: 100,
    en: 'The presentation went well, and for the first time Elif felt she could **achieve** anything.',
    tr: 'Sunum iyi geçti ve Elif ilk kez her şeyi başarabileceğini hissetti.',
  },
};

/** Where a word without a hand-written line lands in the plot: after the routine, before the climax. */
export const FALLBACK_LINE_ORDER = 75;

/** The level changes the frame of the story, not the target-word lines. */
export const frames: Record<
  StoryLevel,
  { title: string; titleTr: string; intro: StoryParagraph; outro: StoryParagraph }
> = {
  A2: {
    title: 'A New Life in London',
    titleTr: "Londra'da Yeni Bir Hayat",
    intro: {
      en: 'Elif is twenty-four years old. She lives in Istanbul, but this year she is moving to London for a new job.',
      tr: "Elif yirmi dört yaşında. İstanbul'da yaşıyor ama bu yıl yeni bir iş için Londra'ya taşınıyor.",
    },
    outro: {
      en: 'After three months, Elif is happy. Her English is better, and London feels like home.',
      tr: 'Üç ay sonra Elif mutlu. İngilizcesi daha iyi ve Londra ona ev gibi geliyor.',
    },
  },
  B1: {
    title: "Elif's First Year Abroad",
    titleTr: "Elif'in Yurt Dışındaki İlk Yılı",
    intro: {
      en: 'When Elif got a job offer from a small design studio in London, she said yes before she could change her mind.',
      tr: "Elif, Londra'daki küçük bir tasarım stüdyosundan iş teklifi aldığında fikrini değiştirmeye fırsat bulmadan evet dedi.",
    },
    outro: {
      en: 'By the end of her first winter, Elif realised that every difficult day had taught her something new.',
      tr: 'İlk kışının sonunda Elif, her zor günün ona yeni bir şey öğrettiğini fark etti.',
    },
  },
  B2: {
    title: 'The City That Grew on Her',
    titleTr: 'Zamanla Sevdiği Şehir',
    intro: {
      en: 'Elif had always imagined that moving abroad would feel like the opening scene of a film; in reality, it began with a crowded airport and a suitcase that refused to close.',
      tr: 'Elif yurt dışına taşınmanın bir filmin açılış sahnesi gibi olacağını hep hayal etmişti; gerçekteyse her şey kalabalık bir havalimanı ve kapanmayı reddeden bir bavulla başladı.',
    },
    outro: {
      en: "Looking back months later, Elif understood that the city hadn't changed to welcome her — she had quietly grown into it.",
      tr: 'Aylar sonra geriye baktığında Elif, şehrin onu karşılamak için değişmediğini, onun sessizce şehre uyum sağladığını anladı.',
    },
  },
};
