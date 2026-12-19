import { StyleSheet, View } from 'react-native';

import { Info, Square, SquareCheck } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

type Props = {
  word: Word;
  selected: boolean;
  /** True when the story already has its maximum and this word isn't in it. */
  locked: boolean;
  /** Why the word is offered: "zorlandın", "kaydettin". */
  reason: string;
  onToggle: () => void;
  /** Opens the word's meaning over the list. */
  onInfo: () => void;
};

/** One word in the story picker: the row toggles it, the info button shows its meaning. */
export function PoolWordRow({ word, selected, locked, reason, onToggle, onInfo }: Props) {
  const { c } = useTheme();
  const Box = selected ? SquareCheck : Square;

  return (
    <View style={styles.root}>
      <Pressable
        onPress={locked ? undefined : onToggle}
        scaleOnPress={false}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled: locked }}
        accessibilityLabel={`${word.word}, ${word.meaningTr}. ${reason}`}
        accessibilityHint={locked ? 'Hikâye en fazla sekiz kelime alır' : undefined}
        style={[styles.main, locked && styles.locked]}>
        <Box color={selected ? c.accent : c.text3} size={22} strokeWidth={selected ? 2.25 : 1.75} />
        <WordImage word={word} variant="thumb" style={styles.thumb} />
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={1}>
            {word.word}
          </Text>
          <Text variant="bodySm" color="text2" numberOfLines={1}>
            {word.meaningTr}
          </Text>
          <Text variant="caption" color="text3" numberOfLines={1}>
            {reason}
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={`${word.word}: anlamını göster`}
        style={styles.info}>
        <Info color={c.text3} size={20} strokeWidth={1.75} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[2],
    minHeight: 64,
  },
  locked: { opacity: 0.4 },
  thumb: { width: 48, height: 48, borderRadius: radius.thumb },
  text: { flex: 1 },
  info: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
