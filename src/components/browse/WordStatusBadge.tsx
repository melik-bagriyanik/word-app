import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { formatDue } from '@/lib/format';
import { radius, spacing, type ColorToken } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { WordStatus } from '@/types/srs';

type Props = {
  /** Null for a word the learner has never touched. */
  status: WordStatus | null;
  dueAt: number | null;
  now: number;
  /**
   * `due` answers "when does it come back" (the saved list); `status` answers
   * "where is it in learning" (category and level lists).
   */
  show: 'due' | 'status';
};

const STATUS_LABEL: Record<WordStatus, string> = {
  new: 'yeni',
  learning: 'öğreniliyor',
  review: 'tekrarda',
  learned: 'öğrenildi',
  suspended: 'askıda',
};

type Look = { label: string; fill: ColorToken; ink: ColorToken };

function lookFor({ status, dueAt, now, show }: Props): Look {
  const s = status ?? 'new';
  if (s === 'learned') {
    return { label: STATUS_LABEL.learned, fill: 'surface2', ink: 'know' };
  }
  if (s === 'suspended' || s === 'new' || show === 'status') {
    return { label: STATUS_LABEL[s], fill: 'surface2', ink: s === 'new' ? 'text3' : 'text2' };
  }
  const label = formatDue(dueAt, now);
  return label === 'şimdi'
    ? { label: 'tekrar zamanı', fill: 'accent', ink: 'accentInk' }
    : { label, fill: 'surface2', ink: 'text2' };
}

/** A small pill saying where a word stands: "yarın", "tekrar zamanı", "öğrenildi". */
export function WordStatusBadge(props: Props) {
  const { c } = useTheme();
  const look = lookFor(props);

  return (
    <View style={[styles.pill, { backgroundColor: c[look.fill] }]}>
      <Text variant="caption" color={look.ink} numberOfLines={1}>
        {look.label}
      </Text>
    </View>
  );
}

/** The badge's words, for a row's accessibility label. */
export function statusBadgeLabel(props: Props): string {
  return lookFor(props).label;
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    flexShrink: 0,
  },
});
