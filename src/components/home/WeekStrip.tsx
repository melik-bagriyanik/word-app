import { StyleSheet, View } from 'react-native';

import { Check } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useLive } from '@/db';
import { listDays } from '@/db/progress';
import { dayKey, parseDayKey, weekOf } from '@/lib/date';
import { weekdayShort } from '@/lib/format';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * This week, Monday to Sunday (plan §6, screen 4), under the "Bu hafta"
 * heading: a filled dot where the goal was met, a ring where there was some
 * practice, nothing where there wasn't. Today is outlined in the accent; the
 * days still to come are faint. A calendar week rather than the last seven
 * days, so the days keep their places: a rolling window started on a
 * different weekday every day and put today at the end, which read backwards.
 */
export function WeekStrip() {
  const { c } = useTheme();
  const days = useLive((sql) => {
    const today = dayKey(Date.now());
    const keys = weekOf(today);
    const stats = new Map(listDays(sql, keys[0]!, today).map((d) => [d.day, d]));
    return keys.map((key) => ({
      key,
      isToday: key === today,
      future: key > today,
      cards: stats.get(key)?.cards ?? 0,
      goalMet: stats.get(key)?.goalMet ?? false,
    }));
  }, []);

  return (
    <View style={styles.row} accessibilityRole="summary" accessibilityLabel="Bu hafta">
      {days.map((d) => {
        const name = weekdayShort(parseDayKey(d.key));
        const state = d.future
          ? 'henüz gelmedi'
          : d.goalMet
            ? 'hedef tamam'
            : d.cards > 0
              ? `${d.cards} kart`
              : d.isToday
                ? 'bugün, henüz çalışılmadı'
                : 'çalışılmadı';
        return (
          <View
            key={d.key}
            style={[styles.day, d.future && styles.future]}
            accessible
            accessibilityLabel={`${name}${d.isToday ? ' (bugün)' : ''}: ${state}`}>
            <Text variant="caption" color={d.isToday ? 'text' : 'text3'}>
              {name}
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
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing[2], minWidth: 36 },
  future: { opacity: 0.45 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
