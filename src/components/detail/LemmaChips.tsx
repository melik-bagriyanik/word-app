import { StyleSheet, View } from 'react-native';

import { ChevronRight } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { findWordByLemma } from '@/data/words';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  lemmas: readonly string[];
  /** The word on screen: a synonym that folds to itself is not a link. */
  selfId: string;
  onOpen: (wordId: string) => void;
};

/**
 * Synonyms or antonyms. A lemma the corpus has is a link to its card (plan
 * §6: "tappable → that word"); one it doesn't have stays plain text, muted,
 * so nothing that looks tappable leads nowhere.
 *
 * English words, so they never use the upper-casing `label` variant.
 */
export function LemmaChips({ lemmas, selfId, onOpen }: Props) {
  const { c } = useTheme();

  return (
    <View style={styles.row}>
      {lemmas.map((lemma, i) => {
        const target = findWordByLemma(lemma);
        if (target && target.id !== selfId) {
          return (
            <Pressable
              key={`${lemma}-${i}`}
              onPress={() => onOpen(target.id)}
              accessibilityRole="link"
              accessibilityLabel={`${lemma}: kelimeyi aç`}
              style={[styles.chip, { backgroundColor: c.surface2, borderColor: c.accent }]}>
              <Text variant="bodySm" color="accent">
                {lemma}
              </Text>
              <ChevronRight color={c.accent} size={14} strokeWidth={2} />
            </Pressable>
          );
        }
        return (
          <View
            key={`${lemma}-${i}`}
            accessible
            accessibilityLabel={`${lemma}, sözlükte henüz yok`}
            style={[styles.chip, { borderColor: c.line }]}>
            <Text variant="bodySm" color="text3">
              {lemma}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: {
    // The Pressable's 44pt floor is met by its hitSlop; visually, a chip.
    minHeight: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
});
