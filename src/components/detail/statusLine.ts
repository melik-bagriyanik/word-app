import { formatDue } from '@/lib/format';
import { drillLength } from '@/srs/scheduler';
import type { UserWord, WordStatus } from '@/types/srs';

export const STATUS_LABELS: Record<WordStatus, string> = {
  new: 'Yeni',
  learning: 'Öğreniliyor',
  review: 'Tekrarda',
  learned: 'Öğrenildi',
  suspended: 'Askıda',
};

/**
 * Where a word stands, in one line under its tags: "Tekrarda · sonraki
 * tekrar: 4 gün sonra", or for a word in a drill "Öğreniliyor (10 günlük
 * tekrar) · …". A word with no row yet has never been answered.
 */
export function statusLine(
  row: (Pick<UserWord, 'status' | 'dueAt'> & { drill?: UserWord['drill'] }) | null,
  now: number,
): string {
  const status = row?.status ?? 'new';
  const label =
    status === 'learning' && row?.drill
      ? `${STATUS_LABELS.learning} (${drillLength(row.drill)} günlük tekrar)`
      : STATUS_LABELS[status];
  if (status === 'suspended') {
    return `${label} · tekrarlarda çıkmıyor`;
  }
  if ((status === 'learning' || status === 'review') && row?.dueAt != null) {
    const due = formatDue(row.dueAt, now);
    return due === 'şimdi' ? `${label} · tekrar zamanı geldi` : `${label} · sonraki tekrar: ${due}`;
  }
  return label;
}
