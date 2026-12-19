import { DAY_MS, startOfDay } from '@/lib/date';
import { formatShortDate } from '@/lib/format';
import type { StoryQuota } from '@/services/storyCore';
import type { StoryLength, StoryLevel } from '@/types/story';
import type { CefrLevel } from '@/types/word';

/** Reading time as the plan frames it (screen 9): 1 / 3 / 5 minutes. */
export const STORY_LENGTHS: readonly { value: StoryLength; label: string; short: string }[] = [
  { value: 'short', label: 'Kısa · ~1 dk', short: '~1 dk' },
  { value: 'medium', label: 'Orta · ~3 dk', short: '~3 dk' },
  { value: 'long', label: 'Uzun · ~5 dk', short: '~5 dk' },
];

/**
 * Optional genres. The label is Turkish; the value goes into the model's
 * prompt as written, so it is English (generate-story allows 40 characters).
 */
export const STORY_GENRES: readonly { value: string; label: string }[] = [
  { value: 'everyday life', label: 'Günlük hayat' },
  { value: 'mystery', label: 'Gizem' },
  { value: 'adventure', label: 'Macera' },
  { value: 'comedy', label: 'Komedi' },
  { value: 'romance', label: 'Romantik' },
  { value: 'science fiction', label: 'Bilim kurgu' },
  { value: 'fairy tale', label: 'Masal' },
];

export function genreLabel(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return STORY_GENRES.find((g) => g.value === value)?.label ?? value;
}

/** Stories come in A2, B1 and B2: the learner's level, clamped into that range. */
export function storyLevelFor(level: CefrLevel): StoryLevel {
  if (level === 'A1' || level === 'A2') {
    return 'A2';
  }
  return level === 'B1' ? 'B1' : 'B2';
}

/** "yarın 00:00", "bugün 23:00", "21 Ara 00:00": when the day's stories come back. */
export function formatResetTime(resetsAt: number, now: number): string {
  const d = new Date(resetsAt);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const days = Math.round((startOfDay(resetsAt) - startOfDay(now)) / DAY_MS);
  if (days <= 0) {
    return `bugün ${time}`;
  }
  return days === 1 ? `yarın ${time}` : `${formatShortDate(resetsAt)} ${time}`;
}

/**
 * The quota line under the button (plan screen 9: "Bugün 2 hikâye kaldı"),
 * and whether the button should rest until the quota resets.
 */
export function describeQuota(input: {
  configured: boolean;
  checked: boolean;
  quota: StoryQuota | null;
  now: number;
}): { text: string; exhausted: boolean } {
  const { configured, checked, quota, now } = input;
  if (!configured) {
    return { text: 'Bu sürümde hikâyeler cihazda, hazır örnek metinlerden kurulur.', exhausted: false };
  }
  if (!checked) {
    return { text: 'Kalan hakkın kontrol ediliyor…', exhausted: false };
  }
  if (!quota) {
    return { text: 'Kalan hakkın şu an görünmüyor. Yeni hikâye için internet gerekir.', exhausted: false };
  }
  if (now >= quota.resetsAt) {
    // A new day began since the count was read; the next read corrects it.
    return { text: `Günde ${quota.limit} hikâye yazabilirsin.`, exhausted: false };
  }
  if (quota.remaining > 0) {
    return { text: `Bugün ${quota.remaining} hikâye kaldı`, exhausted: false };
  }
  return {
    text: `Bugünkü ${quota.limit} hikâyeni kullandın. Yenilenme: ${formatResetTime(quota.resetsAt, now)}.`,
    exhausted: true,
  };
}
