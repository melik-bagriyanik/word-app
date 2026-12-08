import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { SpeakButton } from '@/components/ui/SpeakButton';
import { Text } from '@/components/ui/Text';
import { partOfSpeechTr } from '@/constants/story';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

type Props = { word: Word };

/**
 * The deck's front card: photo on top, the word and its use below.
 *
 * The text half scrolls on its own so that on a small phone a long example
 * never pushes the answer buttons off screen.
 */
export function WordCard({ word }: Props) {
  const { c } = useTheme();

  return (
    <Card elevated padded={false} style={styles.card}>
      <Image
        source={{ uri: word.imageUrl }}
        recyclingKey={word.id}
        contentFit="cover"
        transition={200}
        accessibilityLabel={`${word.word} kelimesini anlatan fotoğraf`}
        style={[styles.image, { backgroundColor: c.surface2 }]}
      />

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.chips}>
          <Chip label={word.level} />
          <Chip label={partOfSpeechTr[word.partOfSpeech]} />
        </View>

        <View style={styles.headRow}>
          <View style={styles.grow}>
            <Text variant="display" numberOfLines={1} adjustsFontSizeToFit>
              {word.word}
            </Text>
            <Text variant="ipa" color="text3">
              {word.phonetic}
            </Text>
          </View>
          <SpeakButton
            text={word.word}
            speechKey={`word:${word.id}`}
            label={`${word.word} kelimesinin telaffuzunu dinle`}
          />
        </View>

        <Text variant="body">{word.meaningTr}</Text>

        <Divider />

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
        <Text variant="bodySm" color="text2">
          {word.exampleTr}
        </Text>
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  // A fixed share of the card, not a flex ratio: flex let the photo take
  // ~80% on a tall phone and pushed the meaning below the fold. At 40% the
  // word, meaning and example all fit on a mid-size phone without scrolling.
  image: { width: '100%', height: '40%' },
  body: { flex: 1 },
  content: { padding: spacing[5], gap: spacing[3] },
  chips: { flexDirection: 'row', gap: spacing[2] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  exampleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  grow: { flex: 1 },
});
