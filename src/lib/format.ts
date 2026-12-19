import { dayKey, daysBetween } from '@/lib/date';

/**
 * Turkish UI formatting, kept pure so it can be unit-tested.
 */

const MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const WEEKDAYS_SHORT = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];

/** "19 Aralık Cumartesi" */
export function formatLongDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${WEEKDAYS[d.getDay()]}`;
}

/** "19 Ara" */
export function formatShortDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${(MONTHS[d.getMonth()] ?? '').slice(0, 3)}`;
}

export function weekdayShort(ms: number): string {
  return WEEKDAYS_SHORT[new Date(ms).getDay()] ?? '';
}

/**
 * When a word comes back, relative to now: "şimdi", "bugün", "yarın",
 * "3 gün sonra", "2 hafta sonra", "3 ay sonra".
 */
export function formatDue(dueAt: number | null, now: number): string {
  if (dueAt === null) {
    return 'yeni';
  }
  if (dueAt <= now) {
    return 'şimdi';
  }
  const days = daysBetween(dayKey(now), dayKey(dueAt));
  if (days <= 0) {
    return 'bugün';
  }
  if (days === 1) {
    return 'yarın';
  }
  if (days < 14) {
    return `${days} gün sonra`;
  }
  if (days < 60) {
    return `${Math.round(days / 7)} hafta sonra`;
  }
  return `${Math.round(days / 30)} ay sonra`;
}

/** "%87" — Turkish puts the percent sign first. */
export function formatPercent(ratio: number): string {
  return `%${Math.round(ratio * 100)}`;
}

/** "4 dk", "1 sa 5 dk" */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} dk`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}

/** 'HH:MM' → minutes after midnight, or null when malformed. */
export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

/** Minutes a daily goal takes, roughly: about 25 seconds a card. */
export function goalMinutes(goal: number): number {
  return Math.max(1, Math.round((goal * 25) / 60));
}
