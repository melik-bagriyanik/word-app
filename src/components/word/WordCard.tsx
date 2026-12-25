import { openBrowserAsync } from 'expo-web-browser';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Card } from '@/components/ui/Card';
import { Divider } from '@/components/ui/Divider';
import { Bookmark, BookmarkCheck, EyeOff } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { SpeakButton } from '@/components/ui/SpeakButton';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import { partOfSpeechTr } from '@/constants/story';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

type Props = {
  word: Word;
  /** Tap anywhere but a button: the detail sheet. */
  onOpen?: () => void;
  saved?: boolean;
  onToggleSave?: () => void;
  /** "dokun: ayrıntı · kaydır: cevapla", on the first few cards only. */
  showHint?: boolean;
  /** The Turkish translation of the example. */
  showTranslation?: boolean;
  /**
   * Review mode before the reveal: the Turkish meaning and translation are
   * hidden so the learner has to recall them.
   */
  hideAnswer?: boolean;
  /** "Bir daha sorma", on the review screen: the word is marked learned and leaves the reviews. */
  onRetire?: () => void;
};

/**
 * The card is the product (plan §6). Photo on top with the level, part of
 * speech and save control on it; below, the word, its sound, its Turkish
 * meaning and one sentence that proves how it is used — all visible without
 * a tap. No flip, no hidden answer: recognition first.
 *
 * The text half scrolls on its own so that on a small phone a long example
 * never pushes the answer buttons off screen.
 *
 * A word from the learner's notebook has only what they wrote: "Defterim"
 * takes the place of the level line, and the IPA, the example and its
 * translation are left out when empty. Their note shows with the answer.
 */
export function WordCard({
  word,
  onOpen,
  saved = false,
  onToggleSave,
  showHint = false,
  showTranslation = true,
  hideAnswer = false,
  onRetire,
}: Props) {
  const { c } = useTheme();
  const mine = word.source === 'notebook';
  const meta = mine ? 'Defterim' : `${word.level} · ${partOfSpeechTr[word.partOfSpeech]}`;
  const note = mine && !hideAnswer && word.note ? word.note : null;

  return (
    <Card elevated padded={false} style={styles.card}>
      <View style={styles.image}>
        <Pressable
          scaleOnPress={false}
          onPress={onOpen}
          disabled={!onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${word.word}: ayrıntıları aç`}
          style={StyleSheet.absoluteFill}>
          <WordImage word={word} style={StyleSheet.absoluteFill} />
          <Scrim />
        </Pressable>

        <View style={styles.meta} pointerEvents="none">
          <Text variant="label" style={styles.metaText}>
            {meta}
          </Text>
        </View>

        {onToggleSave ? (
          <Pressable
            haptic
            onPress={onToggleSave}
            accessibilityRole="button"
            accessibilityState={{ selected: saved }}
            accessibilityLabel={saved ? 'Kaydedilenlerden çıkar' : 'Kaydet'}
            style={styles.save}>
            {saved ? (
              <BookmarkCheck color={c.accent} size={22} strokeWidth={2} />
            ) : (
              <Bookmark color="#fff" size={22} strokeWidth={2} />
            )}
          </Pressable>
        ) : null}

        {onRetire ? (
          <Pressable
            haptic
            onPress={onRetire}
            accessibilityRole="button"
            accessibilityLabel="Bu kelimeyi bir daha sorma"
            accessibilityHint="Öğrenildi olarak işaretlenir ve tekrarlarda çıkmaz"
            style={styles.retire}>
            <EyeOff color="#fff" size={18} strokeWidth={2} />
            <Text variant="button" style={styles.retireText}>
              Bir daha sorma
            </Text>
          </Pressable>
        ) : null}

        {word.imageUrl && word.imageCredit ? (
          <Pressable
            scaleOnPress={false}
            accessibilityRole="link"
            accessibilityLabel={`Fotoğraf: ${word.imageCredit.name}, Unsplash. Profili aç`}
            onPress={() => void openBrowserAsync(word.imageCredit!.url)}
            style={styles.credit}>
            <Text variant="caption" style={styles.creditText} numberOfLines={1}>
              {word.imageCredit.name} · Unsplash
            </Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
        <Pressable
          scaleOnPress={false}
          onPress={onOpen}
          disabled={!onOpen}
          accessible={false}
          style={styles.content}>
          <View style={styles.headRow}>
            <View style={styles.grow}>
              <Text variant="display" numberOfLines={1} adjustsFontSizeToFit>
                {word.word}
              </Text>
              {word.phonetic ? (
                <Text variant="ipa" color="text3">
                  {word.phonetic}
                </Text>
              ) : null}
            </View>
            <SpeakButton
              text={word.word}
              speechKey={`word:${word.id}`}
              label={`${word.word} kelimesinin telaffuzunu dinle`}
            />
          </View>

          {hideAnswer ? (
            <View style={[styles.hidden, { backgroundColor: c.surface2 }]}>
              <Text variant="bodySm" color="text3">
                Anlamını hatırlamaya çalış
              </Text>
            </View>
          ) : (
            <Text variant="body">{word.meaningTr}</Text>
          )}

          {word.example || note ? <Divider /> : null}

          {word.example ? (
            <View style={styles.exampleRow}>
              <Text variant="example" style={styles.grow}>
                “{word.example}”
              </Text>
              <SpeakButton
                size="sm"
                text={word.example}
                speechKey={`example:${word.id}`}
                label="Örnek cümleyi dinle"
              />
            </View>
          ) : null}
          {showTranslation && !hideAnswer && word.exampleTr ? (
            <Text variant="bodySm" color="text2">
              {word.exampleTr}
            </Text>
          ) : null}
          {note ? (
            <Text variant="bodySm" color="text2">
              {`Notun: ${note}`}
            </Text>
          ) : null}

          {showHint ? (
            <Text variant="caption" color="text3" center style={styles.hint}>
              dokun: ayrıntı · kaydır: cevapla
            </Text>
          ) : null}
        </Pressable>
      </ScrollView>
    </Card>
  );
}

/** Bottom fade on the photo so the level line stays legible on any image. */
function Scrim() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="card-scrim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <Stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#card-scrim)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  // A fixed share of the card, not a flex ratio: flex let the photo take
  // ~80% on a tall phone and pushed the meaning below the fold. At 40% the
  // word, meaning and example all fit on a mid-size phone without scrolling.
  image: { width: '100%', height: '40%' },
  meta: { position: 'absolute', left: spacing[4], bottom: spacing[3] },
  metaText: {
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  save: {
    position: 'absolute',
    top: spacing[3],
    right: spacing[3],
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  // Opposite the save button, on the same dark glass so it reads on any photo.
  retire: {
    position: 'absolute',
    top: spacing[3],
    left: spacing[3],
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  retireText: { color: '#fff' },
  // Bottom-right corner of the photo, small enough not to compete with it.
  credit: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    padding: spacing[2],
    maxWidth: '55%',
  },
  creditText: {
    color: '#fff',
    fontSize: 11,
    lineHeight: 14,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  body: { flex: 1 },
  content: { padding: spacing[5], gap: spacing[3], justifyContent: 'flex-start' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  exampleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  hidden: { borderRadius: radius.thumb, paddingVertical: spacing[3], paddingHorizontal: spacing[4] },
  hint: { marginTop: spacing[2] },
  grow: { flex: 1 },
});
