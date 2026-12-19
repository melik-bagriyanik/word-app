import type { CefrLevel } from '@/types/word';

/**
 * The 10-word placement swipe (plan §6, screen 2), scored.
 *
 * Bands are climbed from the bottom: a band counts when the learner knew
 * more than half of its words, and the climb stops at the first band that
 * doesn't, so a lucky guess on one hard word can't skip a weak band. Nothing
 * known places at A1. The corpus tops out at B2, so placement does too; C1
 * stays one tap away in Settings.
 */

export type PlacementAnswer = { level: CefrLevel; known: boolean };

const BANDS: readonly CefrLevel[] = ['A2', 'B1', 'B2'];

export function placementLevel(answers: readonly PlacementAnswer[]): CefrLevel {
  let level: CefrLevel = 'A1';
  for (const band of BANDS) {
    const inBand = answers.filter((a) => a.level === band);
    if (inBand.length === 0) {
      continue;
    }
    const known = inBand.filter((a) => a.known).length;
    if (known * 2 > inBand.length) {
      level = band;
    } else {
      break;
    }
  }
  return level;
}

export type LevelInfo = {
  level: CefrLevel;
  name: string;
  description: string;
  /** A real word at that level, so the choice is concrete (plan §6). */
  sample: { word: string; meaning: string };
};

export const LEVEL_INFO: Record<CefrLevel, LevelInfo> = {
  A1: {
    level: 'A1',
    name: 'Başlangıç',
    description: 'İngilizceye yeni başlıyorum; en temel kelimeler.',
    sample: { word: 'family', meaning: 'aile' },
  },
  A2: {
    level: 'A2',
    name: 'Temel',
    description: 'Günlük durumları ve basit cümleleri anlıyorum.',
    sample: { word: 'luggage', meaning: 'bagaj, bavullar' },
  },
  B1: {
    level: 'B1',
    name: 'Orta',
    description: 'Sohbet edebiliyor, metinleri genel olarak anlıyorum.',
    sample: { word: 'achieve', meaning: 'başarmak' },
  },
  B2: {
    level: 'B2',
    name: 'Orta üstü',
    description: 'Dizileri, haberleri ve iş yazışmalarını rahat takip ediyorum.',
    sample: { word: 'reluctant', meaning: 'isteksiz, gönülsüz' },
  },
  C1: {
    level: 'C1',
    name: 'İleri',
    description: 'İnce anlam farklarını ve akademik dili ayırt ediyorum.',
    sample: { word: 'meticulous', meaning: 'titiz, çok dikkatli' },
  },
  C2: {
    level: 'C2',
    name: 'Ustalık',
    description: 'Ana dil düzeyine yakın.',
    sample: { word: 'ubiquitous', meaning: 'her yerde bulunan' },
  },
};
