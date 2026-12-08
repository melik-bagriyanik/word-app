import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { matchTargetWord, parseMarkup } from '@/lib/storyMarkup';
import { family } from '@/theme/fonts';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { StoryParagraph } from '@/types/story';
import type { Word } from '@/types/word';

type Props = {
  paragraph: StoryParagraph;
  /** The story's target words — the only words a highlight can resolve to. */
  words: readonly Word[];
  showTranslation: boolean;
  /** True while this paragraph is being read aloud. */
  active: boolean;
  onWordPress: (word: Word) => void;
};

/**
 * One paragraph, with its target words tappable.
 *
 * The highlights are nested <Text onPress> rather than <Pressable>: a View
 * inside running text is laid out as an inline box, which sits off the
 * baseline and can't break with the line. A nested Text flows with the
 * paragraph like any other word and still receives the press. On Android,
 * the "link" role is what lets TalkBack reach a nested pressable span.
 *
 * A highlight that matches none of the target words still renders bold —
 * the model meant to emphasise it — but isn't pressable.
 */
export function StoryParagraphView({
  paragraph,
  words,
  showTranslation,
  active,
  onWordPress,
}: Props) {
  const { c } = useTheme();
  const segments = parseMarkup(paragraph.en);

  return (
    <View style={[styles.root, { borderLeftColor: active ? c.accent : 'transparent' }]}>
      <Text variant="reading">
        {segments.map((segment, i) => {
          if (segment.kind === 'text') {
            return <Fragment key={i}>{segment.text}</Fragment>;
          }

          const word = matchTargetWord(segment.text, words);
          return (
            <Text
              key={i}
              variant="reading"
              color={word ? 'accent' : 'text'}
              style={styles.target}
              onPress={word ? () => onWordPress(word) : undefined}
              accessibilityRole={word ? 'link' : undefined}
              accessibilityHint={word ? 'Kelimenin anlamını açar' : undefined}>
              {segment.text}
            </Text>
          );
        })}
      </Text>

      {showTranslation && paragraph.tr ? (
        <Text variant="bodySm" color="text2" style={styles.translation}>
          {paragraph.tr}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // The left rule marks the paragraph being read aloud. It is always present —
  // transparent when idle — so lighting it up doesn't shift the text. The
  // negative margin hangs it in the screen gutter, so the parent must be
  // full-bleed (see story/[id].tsx) or the scroll view will clip it.
  root: { borderLeftWidth: 3, paddingLeft: spacing[3], marginLeft: -spacing[3] - 3 },
  target: { fontFamily: family.semibold },
  translation: { marginTop: spacing[2] },
});
