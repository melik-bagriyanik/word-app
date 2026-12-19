import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import type { GroupProgress } from '@/lib/stats';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { CefrLevel } from '@/types/word';

export type LevelRow = GroupProgress & { level: CefrLevel };

function percent(part: number, whole: number): `${number}%` {
  return `${whole > 0 ? Math.min(100, (part / whole) * 100) : 0}%`;
}

/**
 * How far into each CEFR level the learner is (plan §6, screen 11): the pale
 * bar is words met, the solid one words learned, both against the level's
 * size in the corpus.
 */
export function LevelBars({ rows }: { rows: readonly LevelRow[] }) {
  const { c } = useTheme();

  return (
    <View style={styles.root}>
      {rows.map((r) => (
        <View
          key={r.level}
          style={styles.row}
          accessible
          accessibilityLabel={`${r.level}: ${r.total} kelimeden ${r.seen} tanesiyle karşılaştın, ${r.learned} tanesini öğrendin`}>
          <Text variant="label" color="text2" style={styles.level}>
            {r.level}
          </Text>
          <View style={[styles.track, { backgroundColor: c.surface2 }]}>
            <View style={[styles.fill, styles.seen, { width: percent(r.seen, r.total), backgroundColor: c.accent }]} />
            <View style={[styles.fill, { width: percent(r.learned, r.total), backgroundColor: c.know }]} />
          </View>
          <Text variant="caption" color="text2" style={styles.count}>
            {r.seen}/{r.total}
          </Text>
        </View>
      ))}

      <View style={styles.legend} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.key}>
          <View style={[styles.swatch, styles.seen, { backgroundColor: c.accent }]} />
          <Text variant="caption" color="text3">
            Karşılaşılan
          </Text>
        </View>
        <View style={styles.key}>
          <View style={[styles.swatch, { backgroundColor: c.know }]} />
          <Text variant="caption" color="text3">
            Öğrenilen
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  level: { width: spacing[6] },
  track: { flex: 1, height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill },
  seen: { opacity: 0.35 },
  count: { minWidth: spacing[8], textAlign: 'right' },
  legend: { flexDirection: 'row', gap: spacing[4], marginTop: spacing[1] },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  swatch: { width: 10, height: 10, borderRadius: radius.pill },
});
