import { StyleSheet, View } from 'react-native';

import { masteryColors } from '@/components/tree/masteryColors';
import { MASTERY_ORDER, type MasteryCounts } from '@/lib/wordTree';
import { useTheme } from '@/theme/useTheme';

const HEIGHT = 8;
/** The surface between two segments: neighbours one step apart read distinct by the gap, not a stroke. */
const GAP = 2;

/**
 * One topic's words split by how far along they are: a thin segmented bar,
 * no text on it. The row it sits in carries the figure, the screen's legend
 * the names. A part at zero draws nothing.
 */
export function MasteryBar({ counts }: { counts: MasteryCounts }) {
  const { c, scheme } = useTheme();
  const colors = masteryColors(c, scheme);
  const parts = MASTERY_ORDER.filter((m) => counts[m] > 0);

  return (
    <View style={styles.bar} importantForAccessibility="no-hide-descendants">
      {parts.length === 0 ? (
        <View style={[styles.part, { flex: 1, backgroundColor: c.line }]} />
      ) : (
        parts.map((m) => <View key={m} style={[styles.part, { flex: counts[m], backgroundColor: colors[m] }]} />)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: HEIGHT, gap: GAP },
  part: { height: HEIGHT, borderRadius: HEIGHT / 2, minWidth: HEIGHT / 2 },
});
