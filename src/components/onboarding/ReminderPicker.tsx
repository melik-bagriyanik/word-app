import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { requestNotificationPermission, rescheduleReminders } from '@/services/notifications';
import { useSettingsStore } from '@/store/useSettingsStore';
import { spacing } from '@/theme/tokens';

export const REMINDER_PRESETS: readonly (string | null)[] = [null, '08:00', '12:30', '19:00', '21:30'];

/**
 * Reminder time, used by onboarding (screen 3) and Settings (screen 12).
 * Notification permission is asked at the moment a time is picked — the
 * one point where the learner knows why.
 */
export function ReminderPicker() {
  const reminderTime = useSettingsStore((s) => s.reminderTime);
  const update = useSettingsStore((s) => s.update);
  const [denied, setDenied] = useState(false);

  async function pick(time: string | null) {
    update({ reminderTime: time });
    if (time === null) {
      setDenied(false);
      await rescheduleReminders();
      return;
    }
    const permission = await requestNotificationPermission();
    setDenied(permission !== 'granted');
    await rescheduleReminders();
  }

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {REMINDER_PRESETS.map((time) => (
          <Chip
            key={time ?? 'off'}
            label={time ?? 'Kapalı'}
            tone="prose"
            selected={reminderTime === time}
            onPress={() => void pick(time)}
          />
        ))}
      </View>
      {denied && reminderTime !== null ? (
        <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="link">
          <Text variant="bodySm" color="learn">
            Bildirim izni kapalı, bu yüzden hatırlatma gelmeyecek. Açmak için dokun: Ayarlar › Bildirimler.
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[3] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
