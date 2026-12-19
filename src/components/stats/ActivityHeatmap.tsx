import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { parseDayKey } from '@/lib/date';
import { formatShortDate } from '@/lib/format';
import type { HeatLevel, Heatmap } from '@/lib/stats';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** How strongly the accent shows through, per level. 4 is a met goal: full colour. */
const OPACITY: Record<HeatLevel, number> = { 0: 0, 1: 0.28, 2: 0.5, 3: 0.75, 4: 1 };
/** Every other weekday, as on most calendars: Monday, Wednesday, Friday, Sunday. */
const ROW_LABELS = ['Pt', '', 'Ça', '', 'Cu', '', 'Pz'];
const GAP = 3;

function summary(map: Heatmap): string {
  if (map.activeDays === 0) {
    return 'Son 12 haftada çalışma yok.';
  }
  return `Son 12 hafta: ${map.activeDays} gün çalıştın, ${map.goalDays} gün hedefini tamamladın, toplam ${map.cards} kart.`;
}

/**
 * Twelve weeks of practice (plan §6, screen 11): a column per week, Monday at
 * the top, each dot as full as that day's goal. Read as one image by screen
 * readers, with the totals spoken instead of 84 dots.
 */
export function ActivityHeatmap({ map }: { map: Heatmap }) {
  const { c } = useTheme();

  return (
    <View style={styles.root} accessible accessibilityRole="image" accessibilityLabel={summary(map)}>
      <View style={styles.grid}>
        <View style={styles.labels}>
          {ROW_LABELS.map((label, i) => (
            <View key={i} style={styles.label}>
              <Text variant="caption" color="text3">
                {label}
              </Text>
            </View>
          ))}
        </View>
        {map.weeks.map((week) => (
          <View key={week[0]?.day ?? 'week'} style={styles.column}>
            {week.map((cell) => (
              <View
                key={cell.day}
                style={[
                  styles.cell,
                  {
                    backgroundColor: cell.future ? 'transparent' : c.surface2,
                    borderColor: cell.day === map.last ? c.text2 : 'transparent',
                  },
                ]}>
                {cell.level > 0 ? (
                  <View style={[styles.fill, { backgroundColor: c.accent, opacity: OPACITY[cell.level] }]} />
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Text variant="caption" color="text3">
          {formatShortDate(parseDayKey(map.first))} – bugün
        </Text>
        <View style={styles.legend}>
          <Text variant="caption" color="text3">
            Az
          </Text>
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <View key={level} style={[styles.legendDot, { backgroundColor: c.surface2 }]}>
              {level > 0 ? (
                <View style={[styles.fill, { backgroundColor: c.accent, opacity: OPACITY[level] }]} />
              ) : null}
            </View>
          ))}
          <Text variant="caption" color="text3">
            Hedef
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[3] },
  grid: { flexDirection: 'row', gap: GAP, alignItems: 'stretch' },
  labels: { width: spacing[5], gap: GAP },
  // Stretches to the grid's height, so each label sits level with its row of dots.
  label: { flex: 1, justifyContent: 'center' },
  column: { flex: 1, gap: GAP },
  cell: {
    aspectRatio: 1,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  legendDot: { width: 12, height: 12, borderRadius: radius.pill, overflow: 'hidden' },
});
