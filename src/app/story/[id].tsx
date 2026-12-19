import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { StoryParagraphView } from '@/components/story/StoryParagraphView';
import { genreLabel, STORY_LENGTHS } from '@/components/story/storyOptions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpen, ChevronRight, Info, Languages, Play, Repeat, Square, Trash2 } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import { WordSheet } from '@/components/word/WordSheet';
import { getWordsByIds } from '@/data/words';
import { db } from '@/db';
import { stripMarkup } from '@/lib/storyMarkup';
import { stopSpeaking, toggleSpeech, useSpeechState } from '@/services/speech';
import { useSettingsStore, useStoryStore } from '@/store';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Story } from '@/types/story';
import type { Word } from '@/types/word';

/** A− / A+ steps for the reading text, as multiples of the reading style. */
const READER_SCALES = [0.85, 1, 1.15, 1.3, 1.4] as const;

/** The step closest to a stored value, so an odd value still moves by whole steps. */
function scaleIndex(value: number): number {
  let best = 0;
  READER_SCALES.forEach((step, i) => {
    if (Math.abs(step - value) < Math.abs((READER_SCALES[best] ?? 1) - value)) {
      best = i;
    }
  });
  return best;
}

function sampleNote(story: Story): string | null {
  if (story.source !== 'mock') {
    return null;
  }
  return story.sampleReason === 'not-written'
    ? 'Yapay zekâ bu kez hikâyeyi yazamadı; bu, kelimelerinle kurulmuş örnek bir hikâye. Günlük hakkından düşmedi.'
    : 'Örnek hikâye: bu sürüm hikâyeleri cihazda, hazır metinlerden kurar.';
}

/**
 * The story reader (plan screen 10). Target words are highlighted; a tap
 * opens the word over the story, so the reader keeps their place, and counts
 * as a recall miss: the word comes back in review sooner. Read-aloud goes
 * paragraph by paragraph and marks the one being read. Stories live on the
 * device, so a saved one reads offline.
 */
export default function StoryReaderScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const story = useStoryStore((s) => s.stories.find((x) => x.id === id));
  const removeStory = useStoryStore((s) => s.removeStory);
  const readerScale = useSettingsStore((s) => s.readerScale);
  const update = useSettingsStore((s) => s.update);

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
          onAction={() => router.dismissTo('/stories')}
        />
      </Screen>
    );
  }

  const current = story;
  const words = getWordsByIds(current.wordIds);
  const speechKey = `story:${current.id}`;
  const reading = speech.key === speechKey;
  const readingIndex = reading ? speech.index : -1;
  const step = scaleIndex(readerScale);
  const scale = READER_SCALES[step] ?? 1;
  const note = sampleNote(current);
  const lengthLabel = STORY_LENGTHS.find((l) => l.value === current.length)?.short;
  const genre = genreLabel(current.genre);

  function toggleReading() {
    toggleSpeech(
      current.paragraphs.map((p) => stripMarkup(p.en)),
      speechKey,
    );
  }

  function resize(delta: -1 | 1) {
    const next = READER_SCALES[Math.min(READER_SCALES.length - 1, Math.max(0, step + delta))];
    if (next !== undefined) {
      update({ readerScale: next });
    }
  }

  function openWord(word: Word) {
    // Only the first tap per word per story counts (src/db/progress.ts).
    db.storyTap(current.id, word.id);
    setSheetWord(word);
  }

  function confirmDelete() {
    Alert.alert('Hikâyeyi sil', 'Bu hikâye bu cihazdan silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          stopSpeaking();
          router.back();
          removeStory(current.id);
        },
      },
    ]);
  }

  return (
    // Full-bleed so the scroll view spans the screen edge to edge: the
    // read-aloud rule sits in the gutter, and a ScrollView clips anything
    // outside its own bounds.
    <Screen bleed>
      <View style={styles.gutter}>
        <ScreenHeader
          right={
            <Pressable
              onPress={confirmDelete}
              accessibilityRole="button"
              accessibilityLabel="Hikâyeyi sil"
              style={styles.iconButton}>
              <Trash2 color={c.text2} size={22} strokeWidth={1.75} />
            </Pressable>
          }
        />
      </View>

      <View style={[styles.gutter, styles.toolbar]}>
        <View style={styles.tool}>
          <Button
            label={reading ? 'Durdur' : 'Sesli oku'}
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
        <View style={styles.sizes}>
          <Pressable
            onPress={() => resize(-1)}
            disabled={step === 0}
            accessibilityRole="button"
            accessibilityLabel="Yazıyı küçült"
            accessibilityState={{ disabled: step === 0 }}
            style={[styles.sizeButton, { borderColor: c.line }, step === 0 && styles.dim]}>
            <Text variant="bodySm" color="text2">
              A−
            </Text>
          </Pressable>
          <Pressable
            onPress={() => resize(1)}
            disabled={step === READER_SCALES.length - 1}
            accessibilityRole="button"
            accessibilityLabel="Yazıyı büyüt"
            accessibilityState={{ disabled: step === READER_SCALES.length - 1 }}
            style={[
              styles.sizeButton,
              { borderColor: c.line },
              step === READER_SCALES.length - 1 && styles.dim,
            ]}>
            <Text variant="heading" color="text2">
              A+
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {note ? (
          <View style={[styles.note, { backgroundColor: c.surface2 }]}>
            <Info color={c.text3} size={18} strokeWidth={1.75} />
            <Text variant="caption" color="text2" style={styles.grow}>
              {note}
            </Text>
          </View>
        ) : null}

        <View style={styles.titleBlock}>
          <View style={styles.chips}>
            <Chip label={current.level} />
            {lengthLabel ? <Chip label={lengthLabel} tone="prose" /> : null}
            {genre ? <Chip label={genre} tone="prose" /> : null}
            <Chip label={`${words.length} kelime`} tone="prose" />
          </View>
          <Text variant="title">{current.title}</Text>
          {showTranslation && current.titleTr ? (
            <Text variant="bodySm" color="text2">
              {current.titleTr}
            </Text>
          ) : null}
          <Text variant="caption" color="text3">
            Renkli kelimelere dokun: anlamı açılır ve kelime tekrarında öne alınır.
          </Text>
        </View>

        {current.paragraphs.map((paragraph, i) => (
          <StoryParagraphView
            key={i}
            paragraph={paragraph}
            words={words}
            showTranslation={showTranslation}
            active={i === readingIndex}
            scale={scale}
            onWordPress={openWord}
          />
        ))}

        {words.length > 0 ? (
          <>
            <Divider />
            <View style={styles.wordsBlock}>
              <Text variant="heading">Bu hikâyedeki kelimeler</Text>
              <Card padded={false}>
                {words.map((word, i) => (
                  <Fragment key={word.id}>
                    {i > 0 ? <Divider inset={spacing[4] + 44 + spacing[3]} /> : null}
                    <Pressable
                      onPress={() => router.push({ pathname: '/word/[id]', params: { id: word.id } })}
                      scaleOnPress={false}
                      accessibilityRole="button"
                      accessibilityLabel={`${word.word}, ${word.meaningTr}`}
                      accessibilityHint="Kelimenin ayrıntılarını açar"
                      style={styles.wordRow}>
                      <WordImage word={word} variant="thumb" style={styles.thumb} />
                      <View style={styles.grow}>
                        <Text variant="heading" numberOfLines={1}>
                          {word.word}
                        </Text>
                        <Text variant="bodySm" color="text2" numberOfLines={1}>
                          {word.meaningTr}
                        </Text>
                      </View>
                      <ChevronRight color={c.text3} size={20} strokeWidth={1.75} />
                    </Pressable>
                  </Fragment>
                ))}
              </Card>
              <Button
                label="Bu kelimeleri tekrar et"
                icon={Repeat}
                size="lg"
                fullWidth
                onPress={() =>
                  router.push({ pathname: '/review', params: { ids: words.map((w) => w.id).join(',') } })
                }
              />
            </View>
          </>
        ) : null}
      </ScrollView>

      <WordSheet word={sheetWord} onClose={() => setSheetWord(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: screenPadding },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingBottom: spacing[3] },
  tool: { flex: 1 },
  sizes: { flexDirection: 'row', gap: spacing[1] },
  sizeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.4 },
  iconButton: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  scroll: {
    gap: spacing[5],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[3],
    paddingBottom: spacing[7],
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.control,
  },
  titleBlock: { gap: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  wordsBlock: { gap: spacing[3] },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  thumb: { width: 44, height: 44, borderRadius: radius.thumb },
  grow: { flex: 1 },
});
