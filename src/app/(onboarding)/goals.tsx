import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ReminderPicker } from '@/components/onboarding/ReminderPicker';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { track } from '@/lib/analytics';
import { goalMinutes } from '@/lib/format';
import { rescheduleReminders } from '@/services/notifications';
import { DAILY_GOALS, REASON_LABELS, REASONS, type Reason, useSettingsStore } from '@/store/useSettingsStore';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const GOAL_NOTES: Record<number, string> = {
  5: 'Hafif',
  10: 'Önerilen',
  20: 'Ciddi',
  30: 'Yoğun',
};

/**
 * Goals (plan §6, screen 3): the daily goal framed in minutes, why the
 * learner is here, and when to remind them. Then straight into the deck —
 * no account wall (plan §7).
 */
export default function GoalsScreen() {
  const { c } = useTheme();
  const dailyGoal = useSettingsStore((s) => s.dailyGoal);
  const reasons = useSettingsStore((s) => s.reasons);
  const level = useSettingsStore((s) => s.level);
  const update = useSettingsStore((s) => s.update);

  function toggleReason(reason: Reason) {
    update({ reasons: reasons.includes(reason) ? reasons.filter((r) => r !== reason) : [...reasons, reason] });
  }

  function start() {
    update({ onboarded: true });
    track('onboarding_completed', { level, dailyGoal, reasons: reasons.join(',') });
    void rescheduleReminders();
    router.replace('/learn');
  }

  return (
    <Screen>
      <ScreenHeader />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text variant="title">Günde kaç kelime?</Text>
          <Text variant="body" color="text2">
            Az ama her gün, çok ama ara sıradan iyidir. Sonra değiştirebilirsin.
          </Text>
          <View style={styles.goals}>
            {DAILY_GOALS.map((goal) => {
              const selected = goal === dailyGoal;
              return (
                <Pressable
                  key={goal}
                  onPress={() => update({ dailyGoal: goal })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Günde ${goal} kelime, yaklaşık ${goalMinutes(goal)} dakika`}
                  style={[
                    styles.goal,
                    { backgroundColor: selected ? c.accent : c.surface, borderColor: selected ? c.accent : c.line },
                  ]}>
                  <Text variant="number" color={selected ? 'accentInk' : 'text'} center>
                    {goal}
                  </Text>
                  <Text variant="caption" color={selected ? 'accentInk' : 'text2'} center>
                    ~{goalMinutes(goal)} dk
                  </Text>
                  <Text variant="caption" color={selected ? 'accentInk' : 'text3'} center>
                    {GOAL_NOTES[goal]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="heading">Neden öğreniyorsun?</Text>
          <View style={styles.chips}>
            {REASONS.map((reason) => (
              <Chip
                key={reason}
                label={REASON_LABELS[reason]}
                tone="prose"
                selected={reasons.includes(reason)}
                onPress={() => toggleReason(reason)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="heading">Hatırlatma</Text>
          <Text variant="bodySm" color="text2">
            Seçtiğin saatte günde bir kez: tekrar bekleyen kelime varsa sayısıyla, yoksa günün yeni kelimeleriyle.
          </Text>
          <ReminderPicker />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Öğrenmeye başla" size="lg" fullWidth onPress={start} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingBottom: spacing[5] },
  section: { gap: spacing[3] },
  goals: { flexDirection: 'row', gap: spacing[2] },
  goal: {
    flex: 1,
    paddingVertical: spacing[4],
    borderRadius: radius.control,
    borderWidth: 1,
    gap: spacing[1],
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  footer: { paddingVertical: spacing[3] },
});
