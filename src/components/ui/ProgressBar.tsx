import { StyleSheet, View } from 'react-native';

import type { ColorToken } from '@/theme/tokens';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** 0–1. Values outside the range are clamped. */
  progress: number;
  tone?: Extract<ColorToken, 'accent' | 'know' | 'learn'>;
  /** Spoken by screen readers, e.g. "10 kartın 3'ü". */
  label?: string;
};

/** The linear sibling of ProgressRing: deck position, story-pool threshold. */
export function ProgressBar({ progress, tone = 'accent', label }: Props) {
  const { c } = useTheme();
  const clamped = Math.min(1, Math.max(0, progress));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { backgroundColor: c.surface2 }]}>
      <View style={[styles.fill, { width: `${clamped * 100}%`, backgroundColor: c[tone] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
