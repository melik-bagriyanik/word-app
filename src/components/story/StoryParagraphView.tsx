import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { matchTargetWord, parseMarkup } from '@/lib/storyMarkup';
import { family } from '@/theme/fonts';
import { spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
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
  /** The reader's text size, as a multiple of the reading style (A− / A+). */
  scale?: number;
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
  scale = 1,
  onWordPress,
}: Props) {
  const { c } = useTheme();
  const segments = parseMarkup(paragraph.en);
  // Derived from the type scale, never a free-standing size.
  const sized = {
    fontSize: typography.reading.fontSize * scale,
    lineHeight: Math.round(typography.reading.lineHeight * scale),
  };
  const sizedTr = {
    fontSize: typography.bodySm.fontSize * scale,
    lineHeight: Math.round(typography.bodySm.lineHeight * scale),
  };

  return (
    <View style={[styles.root, { borderLeftColor: active ? c.accent : 'transparent' }]}>
      <Text variant="reading" style={sized}>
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
              style={[styles.target, sized]}
              onPress={word ? () => onWordPress(word) : undefined}
              accessibilityRole={word ? 'link' : undefined}
              accessibilityHint={word ? 'Kelimenin anlamını açar' : undefined}>
              {segment.text}
            </Text>
          );
        })}
      </Text>

      {showTranslation && paragraph.tr ? (
        <Text variant="bodySm" color="text2" style={[styles.translation, sizedTr]}>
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
