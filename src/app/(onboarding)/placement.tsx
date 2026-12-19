import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SwipeDeck, type SwipeDeckHandle } from '@/components/deck/SwipeDeck';
import { Button } from '@/components/ui/Button';
import { Check, X } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { WordCard } from '@/components/word/WordCard';
import { placementWords } from '@/data/words';
import { db } from '@/db';
import { track } from '@/lib/analytics';
import { LEVEL_INFO, placementLevel, type PlacementAnswer } from '@/lib/placement';
import { useSettingsStore } from '@/store/useSettingsStore';
import { spacing } from '@/theme/tokens';
import type { CefrLevel } from '@/types/word';

/**
 * The 10-word placement swipe (plan §7): the first taste of the core
 * interaction, and nothing is wasted — every answer is a real one, so the
 * words missed here come back in the first session.
 */
export default function PlacementScreen() {
  const words = useMemo(() => placementWords(), []);
  const deck = useRef<SwipeDeckHandle>(null);
  const haptics = useSettingsStore((s) => s.haptics);
  const dailyGoal = useSettingsStore((s) => s.dailyGoal);
  const update = useSettingsStore((s) => s.update);

  const [position, setPosition] = useState(0);
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const shownAt = useRef(Date.now());

  const finished = position >= words.length;
  const level: CefrLevel = placementLevel(answers);
  const items = words.slice(position, position + 3).map((w, i) => ({ key: w.id, position: position + i }));

  function onCommit(direction: 1 | -1) {
    const word = words[position];
    if (!word) {
      return;
    }
    const known = direction === 1;
    db.answer({
      wordId: word.id,
      grade: known ? 2 : 0,
      source: 'placement',
      elapsedMs: Date.now() - shownAt.current,
      dailyGoal,
    });
    shownAt.current = Date.now();
    const next = [...answers, { level: word.level, known }];
    setAnswers(next);
    setPosition(position + 1);
    if (position + 1 >= words.length) {
      track('placement_completed', { level: placementLevel(next), known: next.filter((a) => a.known).length });
    }
  }

  function accept() {
    update({ level });
    router.push('/(onboarding)/goals');
  }

  if (words.length === 0) {
    // No corpus to test with: carry on with the level picked by hand.
    return (
      <Screen>
        <ScreenHeader />
        <View style={styles.result}>
          <Text variant="title" center>
            Test şu an hazır değil
          </Text>
          <Text variant="body" color="text2" center>
            Bir önceki ekranda seçtiğin seviyeyle devam edebilirsin.
          </Text>
          <Button label="Devam" size="lg" fullWidth onPress={() => router.push('/(onboarding)/goals')} />
        </View>
      </Screen>
    );
  }

  if (finished) {
    const info = LEVEL_INFO[level];
    const known = answers.filter((a) => a.known).length;
    return (
      <Screen>
        <ScreenHeader showBack={false} />
        <View style={styles.result}>
          <Text variant="label" color="text3" center>
            Önerilen seviye
          </Text>
          <Text variant="display" center>
            {level} · {info.name}
          </Text>
          <Text variant="body" color="text2" center>
            {words.length} kelimenin {known} tanesini bildin. {info.description}
          </Text>
          {known < words.length ? (
            <Text variant="bodySm" color="text3" center>
              Bilmediğin kelimeler ilk dersinde yeniden karşına çıkacak.
            </Text>
          ) : null}
          <View style={styles.resultActions}>
            <Button label={`${level} ile devam et`} size="lg" fullWidth onPress={accept} />
            <Button label="Seviyemi kendim seçeyim" variant="ghost" fullWidth onPress={() => router.back()} />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Seviye testi" />
      <View style={styles.progress}>
        <ProgressBar progress={position / words.length} label={`${words.length} kelimenin ${position + 1}. kelimesi`} />
        <Text variant="bodySm" color="text2">
          Kelimeyi biliyorsan sağa, bilmiyorsan sola kaydır. Tahmin etme; dürüst cevap en iyi başlangıcı verir.
        </Text>
      </View>
      <View style={styles.deck}>
        <SwipeDeck
          ref={deck}
          items={items}
          position={position}
          haptics={haptics}
          onCommit={onCommit}
          renderCard={(key) => {
            const word = words.find((w) => w.id === key);
            return word ? <WordCard word={word} hideAnswer showTranslation={false} /> : null;
          }}
        />
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Bilmiyorum" tone="unknown" icon={X} size="lg" fullWidth onPress={() => deck.current?.swipe(-1)} />
        </View>
        <View style={styles.action}>
          <Button label="Biliyorum" tone="know" icon={Check} size="lg" fullWidth onPress={() => deck.current?.swipe(1)} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { gap: spacing[3], marginBottom: spacing[4] },
  deck: { flex: 1 },
  actions: { flexDirection: 'row', gap: spacing[3], paddingVertical: spacing[4] },
  action: { flex: 1 },
  result: { flex: 1, justifyContent: 'center', gap: spacing[4] },
  resultActions: { gap: spacing[2], marginTop: spacing[4] },
});
