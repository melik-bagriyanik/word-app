import { useRouter } from 'expo-router';
import { Fragment, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { LevelPicker } from '@/components/story/LevelPicker';
import { StoryRow } from '@/components/story/StoryRow';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookmarkPlus, Sparkles } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { PoolWordRow } from '@/components/word/PoolWordRow';
import { WordSheet } from '@/components/word/WordSheet';
import { MAX_STORY_WORDS, MIN_STORY_WORDS } from '@/constants/story';
import { getWordsByIds } from '@/data/words';
import {
  generateStory,
  isRemoteGeneratorConfigured,
  StoryGenerationError,
} from '@/services/storyGenerator';
import { snapshotWordProgress, useStoryStore, useWordStore } from '@/store';
import { spacing } from '@/theme/tokens';
import type { StoryLevel } from '@/types/story';
import type { Word } from '@/types/word';

/**
 * Tab 2 — the story pool. Lists every "Öğreneceğim" word; once there are
 * MIN_STORY_WORDS of them, a level picker and the generate button unlock.
 */
export default function StoriesScreen() {
  const router = useRouter();
  const unknownIds = useWordStore((s) => s.unknownWords);
  const markKnown = useWordStore((s) => s.markKnown);
  const restore = useWordStore((s) => s.restore);
  const stories = useStoryStore((s) => s.stories);
  const addStory = useStoryStore((s) => s.addStory);

  const [level, setLevel] = useState<StoryLevel>('B1');
  const [generating, setGenerating] = useState(false);
  const [sheetWord, setSheetWord] = useState<Word | null>(null);

  // Newest first: the pool is a to-learn list, and the latest word is the most relevant.
  const pool = getWordsByIds(unknownIds).reverse();
  const storyWords = pool.slice(0, MAX_STORY_WORDS);
  const ready = pool.length >= MIN_STORY_WORDS;

  // Abort an in-flight request if this screen goes away.
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);

  async function createStory() {
    if (!ready || generating) {
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setGenerating(true);

    try {
      const story = await generateStory({ words: storyWords, level, signal: controller.signal });
      addStory(story);
      router.push({ pathname: '/story/[id]', params: { id: story.id } });
    } catch (error) {
      if (error instanceof StoryGenerationError) {
        if (error.kind !== 'cancelled') {
          showToast(error.message, { tone: 'error' });
        }
      } else {
        if (__DEV__) {
          console.error(error);
        }
        showToast('Hikâye oluşturulamadı. Tekrar dene.', { tone: 'error' });
      }
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
      }
      setGenerating(false);
    }
  }

  function markLearned(word: Word) {
    const before = snapshotWordProgress();
    markKnown(word.id);
    showToast(`“${word.word}” öğrenildi, havuzdan çıktı`, {
      actionLabel: 'Geri al',
      onAction: () => restore(before),
      duration: 3500,
    });
  }

  let poolNote: string;
  if (!ready) {
    const missing = MIN_STORY_WORDS - pool.length;
    poolNote = `Hikâye için ${missing} kelime daha ekle. Kelimeler sekmesinde “Öğreneceğim”e dokun.`;
  } else if (pool.length > MAX_STORY_WORDS) {
    poolNote = `Havuzuna en son eklediğin ${MAX_STORY_WORDS} kelime hikâyede kullanılacak.`;
  } else {
    poolNote = `Havuzdaki ${pool.length} kelimenin hepsi hikâyede geçecek.`;
  }

  return (
    <Screen edges="top">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text variant="title">Hikâyeler</Text>
          <Text variant="bodySm" color="text2">
            Öğreneceğin kelimelerden, seviyene göre yazılmış kısa hikâyeler.
          </Text>
        </View>

        <Card>
          <View style={styles.generator}>
            <View style={styles.progressHead}>
              <Text variant="label" color="text3">
                Hikâye havuzu
              </Text>
              <Text variant="numberSm" color={ready ? 'know' : 'text2'}>
                {Math.min(pool.length, MIN_STORY_WORDS)} / {MIN_STORY_WORDS}
              </Text>
            </View>
            <ProgressBar
              progress={pool.length / MIN_STORY_WORDS}
              tone={ready ? 'know' : 'learn'}
              label={`Hikâye için ${MIN_STORY_WORDS} kelimeden ${Math.min(pool.length, MIN_STORY_WORDS)} tanesi hazır`}
            />
            <Text variant="caption" color="text2">
              {poolNote}
            </Text>

            <View style={styles.levelBlock}>
              <Text variant="label" color="text3">
                Seviye seç
              </Text>
              <LevelPicker value={level} onChange={setLevel} disabled={!ready || generating} />
            </View>

            <Button
              label="Bu Kelimelerle Hikâye Oluştur"
              icon={Sparkles}
              size="lg"
              fullWidth
              disabled={!ready}
              loading={generating}
              onPress={createStory}
            />
            {__DEV__ && !isRemoteGeneratorConfigured() ? (
              <Text variant="caption" color="text3" center>
                Geliştirme: EXPO_PUBLIC_STORY_API_URL tanımlı değil, örnek üretici kullanılıyor.
              </Text>
            ) : null}
          </View>
        </Card>

        <View style={styles.section}>
          <Text variant="heading">Öğreneceğin kelimeler</Text>
          {pool.length === 0 ? (
            <EmptyState
              icon={BookmarkPlus}
              title="Havuzun boş"
              description="Kelimeler sekmesinde bilmediğin kelimelere “Öğreneceğim” de; hepsi burada toplanır."
              actionLabel="Kartlara git"
              onAction={() => router.navigate('/(tabs)')}
            />
          ) : (
            <View>
              {pool.map((word, i) => (
                <Fragment key={word.id}>
                  {i > 0 ? <Divider inset={52 + spacing[3]} /> : null}
                  <PoolWordRow
                    word={word}
                    onOpen={() => setSheetWord(word)}
                    onLearned={() => markLearned(word)}
                  />
                </Fragment>
              ))}
            </View>
          )}
        </View>

        {stories.length > 0 ? (
          <View style={styles.section}>
            <Text variant="heading">Hikâyelerin</Text>
            <View>
              {stories.map((story, i) => (
                <Fragment key={story.id}>
                  {i > 0 ? <Divider /> : null}
                  <StoryRow
                    story={story}
                    onPress={() => router.push({ pathname: '/story/[id]', params: { id: story.id } })}
                  />
                </Fragment>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <WordSheet word={sheetWord} onClose={() => setSheetWord(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[6], paddingTop: spacing[2], paddingBottom: spacing[7] },
  intro: { gap: spacing[1] },
  generator: { gap: spacing[3] },
  progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  levelBlock: { gap: spacing[2], marginTop: spacing[2], marginBottom: spacing[2] },
  section: { gap: spacing[2] },
});
