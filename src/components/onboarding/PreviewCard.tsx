import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { partOfSpeechTr } from '@/constants/story';
import { WordImage } from '@/components/word/WordImage';
import { shadows } from '@/theme/shadows';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

/**
 * A still, smaller copy of the deck card for the onboarding panels: the
 * product shown rather than described (plan §6, screen 1).
 */
export function PreviewCard({ word, stamp }: { word: Word; stamp?: 'know' | 'unknown' }) {
  const { c } = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, shadows.card]}
      accessible
      accessibilityLabel={`Örnek kart: ${word.word}, ${word.meaningTr}`}>
      <WordImage word={word} variant="card" style={styles.image} />
      <View style={styles.body}>
        <Text variant="label" color="text3">
          {`${word.level} · ${partOfSpeechTr[word.partOfSpeech]}`}
        </Text>
        <Text variant="display">{word.word}</Text>
        <Text variant="ipa" color="text2">
          {word.phonetic}
        </Text>
        <Text variant="body" style={styles.meaning}>
          {word.meaningTr}
        </Text>
        <Text variant="example" color="text2" numberOfLines={2}>
          {word.example}
        </Text>
      </View>
      {stamp ? (
        <View
          style={[
            styles.stamp,
            stamp === 'know' ? styles.stampLeft : styles.stampRight,
            { borderColor: stamp === 'know' ? c.know : c.unknown },
          ]}>
          <Text variant="label" color={stamp === 'know' ? 'know' : 'unknown'}>
            {stamp === 'know' ? 'Biliyorum' : 'Bilmiyorum'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 340,
    alignSelf: 'center',
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  image: { height: 150 },
  body: { padding: spacing[5], gap: spacing[1] },
  meaning: { marginTop: spacing[2] },
  stamp: {
    position: 'absolute',
    top: spacing[5],
    borderWidth: 2,
    borderRadius: radius.control,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  stampLeft: { left: spacing[5], transform: [{ rotate: '-10deg' }] },
  stampRight: { right: spacing[5], transform: [{ rotate: '10deg' }] },
});
