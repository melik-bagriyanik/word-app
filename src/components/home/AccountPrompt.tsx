import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cloud } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useLive } from '@/db';
import { DAY_MS } from '@/lib/date';
import { accountKind, useAuth } from '@/services/auth';
import { isBackendConfigured } from '@/services/supabase';
import { useSettingsStore } from '@/store';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** After "Şimdi değil", the card stays away this long (plan §8: it returns on day 3). */
const SNOOZE_MS = 3 * DAY_MS;

/**
 * "İlerlemeni kaydet" (plan §8). Never before the learner has finished a
 * first session, never for someone already signed in with an email, and
 * never in a build without a backend.
 */
export function AccountPrompt({ goalMetToday }: { goalMetToday: boolean }) {
  const { c } = useTheme();
  const auth = useAuth();
  const dismissedAt = useSettingsStore((s) => s.accountPromptDismissedAt);
  const update = useSettingsStore((s) => s.update);
  const everMetGoal = useLive(
    (sql) => (sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM daily_stats WHERE goal_met = 1`)?.n ?? 0) > 0,
    [],
  );

  const kind = accountKind(auth.session);
  const snoozed = dismissedAt !== null && Date.now() - dismissedAt < SNOOZE_MS;
  if (!isBackendConfigured || !auth.known || kind === 'email' || snoozed || !(goalMetToday || everMetGoal)) {
    return null;
  }

  return (
    <Card>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: c.surface2 }]}>
          <Cloud color={c.accent} size={20} />
        </View>
        <View style={styles.copy}>
          <Text variant="heading">İlerlemeni kaydet</Text>
          <Text variant="bodySm" color="text2">
            E-postanı ekle; telefon değişse de kelimelerin, tekrar takvimin ve serin seninle gelsin.
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label="E-postayla kaydet" onPress={() => router.push('/account')} />
        <Button label="Şimdi değil" variant="ghost" onPress={() => update({ accountPromptDismissedAt: Date.now() })} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: spacing[1] },
  actions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[4], flexWrap: 'wrap' },
});
