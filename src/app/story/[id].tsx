import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { StoryParagraphView } from '@/components/story/StoryParagraphView';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpen, Languages, Play, Square } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { WordSheet } from '@/components/word/WordSheet';
import { getWordsByIds } from '@/data/words';
import { stripMarkup } from '@/lib/storyMarkup';
import { stopSpeaking, toggleSpeech, useSpeechState } from '@/services/speech';
import { useStoryStore } from '@/store';
import { screenPadding, spacing } from '@/theme/tokens';
import type { Word } from '@/types/word';

/**
 * The story reader. Target words are highlighted and tappable; a tap opens
 * the word sheet over the story so the reader keeps their place.
 *
 * Read-aloud goes paragraph by paragraph, and the paragraph being read is
 * marked with a rule in the margin.
 */
export default function StoryReaderScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const story = useStoryStore((s) => s.stories.find((x) => x.id === id));

  const [showTranslation, setShowTranslation] = useState(false);
  const [sheetWord, setSheetWord] = useState<Word | null>(null);
  const speech = useSpeechState();

  // Leaving the reader ends the read-aloud.
  useEffect(() => () => stopSpeaking(), []);

  if (!story) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState
          icon={BookOpen}
          title="Hikâye bulunamadı"
          description="Bu hikâye silinmiş olabilir. Hikâyeler sekmesinden yenisini oluşturabilirsin."
          actionLabel="Hikâyelere dön"
          onAction={() => router.replace('/(tabs)/stories')}
        />
      </Screen>
    );
  }

  const words = getWordsByIds(story.wordIds);
  const speechKey = `story:${story.id}`;
  const reading = speech.key === speechKey;
  const readingIndex = reading ? speech.index : -1;

  function toggleReading() {
    if (!story) {
      return;
    }
    toggleSpeech(
      story.paragraphs.map((p) => stripMarkup(p.en)),
      speechKey,
    );
  }

  return (
    // Full-bleed so the scroll view spans the screen edge to edge: the
    // read-aloud rule sits in the gutter, and a ScrollView clips anything
    // outside its own bounds.
    <Screen bleed>
      <View style={styles.gutter}>
        <ScreenHeader />
      </View>

      <View style={[styles.gutter, styles.toolbar]}>
        <View style={styles.tool}>
          <Button
            label={reading ? 'Durdur' : 'Sesli Oku'}
            accessibilityLabel={reading ? 'Sesli okumayı durdur' : 'Hikâyeyi sesli oku'}
            icon={reading ? Square : Play}
            variant={reading ? 'primary' : 'secondary'}
            fullWidth
            onPress={toggleReading}
          />
        </View>
        <View style={styles.tool}>
          <Button
            label="Türkçesi"
            accessibilityLabel={showTranslation ? 'Türkçe çeviriyi gizle' : 'Türkçe çeviriyi göster'}
            selected={showTranslation}
            icon={Languages}
            variant={showTranslation ? 'primary' : 'secondary'}
            fullWidth
            onPress={() => setShowTranslation((v) => !v)}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.titleBlock}>
          <View style={styles.chips}>
            <Chip label={story.level} />
            <Chip label={`${words.length} kelime`} tone="prose" />
          </View>
          <Text variant="title">{story.title}</Text>
          {showTranslation && story.titleTr ? (
            <Text variant="bodySm" color="text2">
              {story.titleTr}
            </Text>
          ) : null}
          <Text variant="caption" color="text3">
            Renkli kelimelere dokunarak anlamlarını gör.
          </Text>
        </View>

        {story.paragraphs.map((paragraph, i) => (
          <StoryParagraphView
            key={i}
            paragraph={paragraph}
            words={words}
            showTranslation={showTranslation}
            active={i === readingIndex}
            onWordPress={setSheetWord}
          />
        ))}

        <Divider />

        <View style={styles.wordsBlock}>
          <Text variant="label" color="text3">
            Bu hikâyedeki kelimeler
          </Text>
          <View style={styles.wordChips}>
            {words.map((word) => (
              <Chip key={word.id} label={word.word} tone="prose" onPress={() => setSheetWord(word)} />
            ))}
          </View>
        </View>
      </ScrollView>

      <WordSheet word={sheetWord} onClose={() => setSheetWord(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: screenPadding },
  toolbar: { flexDirection: 'row', gap: spacing[3], paddingBottom: spacing[3] },
  tool: { flex: 1 },
  scroll: {
    gap: spacing[5],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[3],
    paddingBottom: spacing[7],
  },
  titleBlock: { gap: spacing[2] },
  chips: { flexDirection: 'row', gap: spacing[2] },
  wordsBlock: { gap: spacing[3] },
  wordChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
