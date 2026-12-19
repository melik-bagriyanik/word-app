import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { getAllWords } from '@/data/words';
import { db, getSql, notifyDataChanged } from '@/db';
import { seedDemoHistory } from '@/db/devSeed';
import { useDeckStore } from '@/store/useDeckStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { spacing } from '@/theme/tokens';

/**
 * Development only: fills the database with a month of history played
 * through the real scheduler, for screenshots and for checking the screens
 * that need data (statistics, reviews, the story pool).
 */
export default function DevSeedScreen() {
  const update = useSettingsStore((s) => s.update);
  const goal = useSettingsStore((s) => s.dailyGoal);
  const level = useSettingsStore((s) => s.level);
  const [last, setLast] = useState<string | null>(null);
  // `/dev/seed?run=1` seeds on open, for scripted screenshots on a simulator nobody taps.
  const { run } = useLocalSearchParams<{ run?: string }>();
  const ran = useRef(false);

  useEffect(() => {
    if (__DEV__ && run === '1' && !ran.current) {
      ran.current = true;
      seed();
    }
    // Once per visit with ?run=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  if (!__DEV__) {
    return null;
  }

  function seed() {
    db.reset();
    const words = getAllWords();
    // The learner's level first, as the deck would serve them.
    const ordered = [...words.filter((w) => w.level === level), ...words.filter((w) => w.level !== level)];
    const result = seedDemoHistory(getSql(), {
      wordIds: ordered.map((w) => w.id),
      now: Date.now(),
      goal,
      newId: () => Crypto.randomUUID(),
    });
    notifyDataChanged();
    useDeckStore.getState().rebuild();
    setLast(`${result.days} gün, ${result.answers} cevap`);
    showToast('Örnek veri yüklendi');
  }

  return (
    <Screen>
      <ScreenHeader title="Örnek veri" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="body" color="text2">
          Mevcut ilerlemeyi silip son 30 günü gerçek zamanlayıcıyla oynatır: seri, ısı haritası, tekrar bekleyenler ve
          hikâye havuzu dolar.
        </Text>
        {last ? (
          <Text variant="bodySm" color="know">
            Son yükleme: {last}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button label="30 günlük örnek veri yükle" onPress={seed} fullWidth />
          <Button
            label="İlerlemeyi sıfırla"
            variant="secondary"
            fullWidth
            onPress={() => {
              db.reset();
              useDeckStore.getState().rebuild();
              setLast(null);
              showToast('Sıfırlandı');
            }}
          />
          <Button
            label="Onboarding'i baştan göster"
            variant="ghost"
            fullWidth
            onPress={() => {
              update({ onboarded: false });
              router.replace('/(onboarding)/welcome');
            }}
          />
          <Button
            label="Hesap kartını yeniden göster"
            variant="ghost"
            fullWidth
            onPress={() => update({ accountPromptDismissedAt: null })}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[4], paddingBottom: spacing[7] },
  actions: { gap: spacing[2] },
});
