import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { BookmarkPlus, Check, RotateCcw, Sparkles } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { WordCard } from '@/components/word/WordCard';
import { MIN_STORY_WORDS } from '@/constants/story';
import { getAllWords } from '@/data/words';
import { stopSpeaking } from '@/services/speech';
import { snapshotWordProgress, useWordStore } from '@/store';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { WordAnswer } from '@/types/word';

/**
 * Tab 1 — the deck. One card at a time, two answers:
 *   Biliyorum   → the word is done for this pass
 *   Öğreneceğim → the word joins the story pool
 * Every answer can be undone from the toast for a few seconds.
 */
export default function DeckScreen() {
  const router = useRouter();
  const answers = useWordStore((s) => s.answers);
  const poolSize = useWordStore((s) => s.unknownWords.length);
  const markKnown = useWordStore((s) => s.markKnown);
  const markUnknown = useWordStore((s) => s.markUnknown);
  const restore = useWordStore((s) => s.restore);
  const resetDeck = useWordStore((s) => s.resetDeck);

  const words = getAllWords();
  const remaining = words.filter((w) => answers[w.id] === undefined);
  const current = remaining[0];
  const answered = words.length - remaining.length;

  // Warm the next card's photo so it is already decoded when the card swaps.
  const nextImage = remaining[1]?.imageUrl;
  useEffect(() => {
    if (nextImage) {
      void Image.prefetch(nextImage);
    }
  }, [nextImage]);

  function answer(kind: WordAnswer) {
    if (!current) {
      return;
    }
    const before = snapshotWordProgress();

    // The card is leaving; its word shouldn't keep talking over the next one.
    stopSpeaking();
    if (kind === 'known') {
      markKnown(current.id);
    } else {
      markUnknown(current.id);
    }

    showToast(
      kind === 'known'
        ? `“${current.word}” bildiklerine eklendi`
        : `“${current.word}” hikâye havuzuna eklendi`,
      { actionLabel: 'Geri al', onAction: () => restore(before), duration: 3500 },
    );
  }

  return (
    <Screen edges="top">
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text variant="title">Kelimeler</Text>
          <Text variant="numberSm" color="text2" accessibilityLabel={`${words.length} kartın ${answered} tanesi tamamlandı`}>
            {answered} / {words.length}
          </Text>
        </View>
        <ProgressBar progress={words.length > 0 ? answered / words.length : 0} />
      </View>

      {current ? (
        <>
          <Animated.View key={current.id} entering={FadeIn.duration(220)} style={styles.cardSlot}>
            <WordCard word={current} />
          </Animated.View>

          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label="Öğreneceğim"
                tone="learn"
                icon={BookmarkPlus}
                size="lg"
                fullWidth
                accessibilityHint="Kelimeyi hikâye havuzuna ekler"
                onPress={() => answer('unknown')}
              />
            </View>
            <View style={styles.action}>
              <Button
                label="Biliyorum"
                tone="know"
                icon={Check}
                size="lg"
                fullWidth
                accessibilityHint="Sonraki karta geçer"
                onPress={() => answer('known')}
              />
            </View>
          </View>
        </>
      ) : (
        <DeckComplete
          poolSize={poolSize}
          onCreateStory={() => router.navigate('/(tabs)/stories')}
          onRestart={resetDeck}
        />
      )}
    </Screen>
  );
}

function DeckComplete({
  poolSize,
  onCreateStory,
  onRestart,
}: {
  poolSize: number;
  onCreateStory: () => void;
  onRestart: () => void;
}) {
  const { c } = useTheme();
  const canStory = poolSize >= MIN_STORY_WORDS;

  let description: string;
  if (canStory) {
    description = `Havuzunda ${poolSize} kelime var. Şimdi onlarla sana özel bir hikâye oluşturabilirsin.`;
  } else if (poolSize > 0) {
    description = `Havuzunda ${poolSize} kelime var; hikâye için ${MIN_STORY_WORDS} gerekiyor. Desteyi baştan başlatıp emin olmadığın kelimeleri de ekleyebilirsin.`;
  } else {
    description = 'Bu destedeki bütün kelimeleri biliyorsun. Desteyi baştan başlatıp tekrar edebilirsin.';
  }

  return (
    <View style={styles.complete}>
      <Sparkles color={c.accent} size={36} strokeWidth={1.5} />
      <Text variant="title" center>
        Desteyi bitirdin
      </Text>
      <Text variant="bodySm" color="text2" center style={styles.completeText}>
        {description}
      </Text>
      <View style={styles.completeActions}>
        {canStory ? (
          <Button label="Hikâye oluştur" icon={Sparkles} size="lg" fullWidth onPress={onCreateStory} />
        ) : null}
        <Button
          label="Desteyi baştan başlat"
          icon={RotateCcw}
          variant={canStory ? 'ghost' : 'secondary'}
          size="lg"
          fullWidth
          onPress={onRestart}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[4] },
  headerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cardSlot: { flex: 1 },
  actions: { flexDirection: 'row', gap: spacing[3], paddingVertical: spacing[4] },
  action: { flex: 1 },
  complete: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  completeText: { maxWidth: 320 },
  completeActions: { alignSelf: 'stretch', gap: spacing[3], marginTop: spacing[4] },
});
