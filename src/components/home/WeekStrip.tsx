import { StyleSheet, View } from 'react-native';

import { Check } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useLive } from '@/db';
import { listDays } from '@/db/progress';
import { dayKey, parseDayKey, recentDays } from '@/lib/date';
import { weekdayShort } from '@/lib/format';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * The last seven days (plan §6, screen 4): a filled dot where the goal was
 * met, a ring where there was some practice, nothing where there wasn't.
 * Today is outlined in the accent.
 */
export function WeekStrip() {
  const { c } = useTheme();
  const days = useLive((sql) => {
    const today = dayKey(Date.now());
    const keys = recentDays(7, today);
    const stats = new Map(listDays(sql, keys[0]!, today).map((d) => [d.day, d]));
    return keys.map((key) => ({
      key,
      isToday: key === today,
      cards: stats.get(key)?.cards ?? 0,
      goalMet: stats.get(key)?.goalMet ?? false,
    }));
  }, []);

  return (
    <View style={styles.row} accessibilityRole="summary" accessibilityLabel="Son yedi gün">
      {days.map((d) => (
        <View
          key={d.key}
          style={styles.day}
          accessible
          accessibilityLabel={`${weekdayShort(parseDayKey(d.key))}: ${
            d.goalMet ? 'hedef tamam' : d.cards > 0 ? `${d.cards} kart` : 'çalışılmadı'
          }`}>
          <Text variant="caption" color={d.isToday ? 'text' : 'text3'}>
            {weekdayShort(parseDayKey(d.key))}
          </Text>
          <View
            style={[
              styles.dot,
              {
                backgroundColor: d.goalMet ? c.know : 'transparent',
                borderColor: d.goalMet ? c.know : d.cards > 0 ? c.text2 : c.line,
              },
              d.isToday && !d.goalMet && { borderColor: c.accent, borderWidth: 2 },
            ]}>
            {d.goalMet ? <Check color={c.accentInk} size={14} strokeWidth={3} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing[2], minWidth: 36 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
