import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Check } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { SpeakButton } from '@/components/ui/SpeakButton';
import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

type Props = {
  word: Word;
  /** Opens the word sheet. */
  onOpen: () => void;
  /** "Öğrendim" — takes the word out of the pool. */
  onLearned: () => void;
};

/** One word in the story pool: tap for detail, speaker to hear it, tick when learned. */
export function PoolWordRow({ word, onOpen, onLearned }: Props) {
  const { c } = useTheme();

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onOpen}
        scaleOnPress={false}
        accessibilityRole="button"
        accessibilityLabel={`${word.word}, ${word.meaningTr}`}
        accessibilityHint="Kelimenin ayrıntılarını açar"
        style={styles.main}>
        <Image
          source={{ uri: word.imageUrl }}
          recyclingKey={word.id}
          contentFit="cover"
          transition={150}
          style={[styles.thumb, { backgroundColor: c.surface2 }]}
        />
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={1}>
            {word.word}
          </Text>
          <Text variant="bodySm" color="text2" numberOfLines={1}>
            {word.meaningTr}
          </Text>
        </View>
      </Pressable>

      <SpeakButton
        size="sm"
        text={word.word}
        speechKey={`pool:${word.id}`}
        label={`${word.word} kelimesini dinle`}
      />
      <Pressable
        onPress={onLearned}
        haptic
        accessibilityRole="button"
        accessibilityLabel={`${word.word}: öğrendim, havuzdan çıkar`}
        style={[styles.learned, { borderColor: c.line }]}>
        <Check color={c.know} size={18} strokeWidth={2.25} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[2],
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  thumb: { width: 52, height: 52, borderRadius: radius.thumb },
  text: { flex: 1 },
  learned: {
    width: 36,
    height: 36,
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
