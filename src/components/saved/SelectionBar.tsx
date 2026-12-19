import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Sparkles } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { STORY_MAX_WORDS, STORY_MIN_WORDS } from '@/lib/savedList';
import { screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  count: number;
  onStory: () => void;
};

function hint(count: number): string {
  if (count === 0) {
    return `Hikâyede geçecek ${STORY_MIN_WORDS}–${STORY_MAX_WORDS} kelime seç.`;
  }
  if (count < STORY_MIN_WORDS) {
    const left = STORY_MIN_WORDS - count;
    return `${count} kelime seçildi · ${left} kelime daha seç`;
  }
  return `${count} kelime seçildi`;
}

/**
 * The bridge from saved words into the story feature (plan §6, screen 7). The
 * button says why it is disabled instead of just greying out.
 */
export function SelectionBar({ count, onStory }: Props) {
  const { c } = useTheme();
  const ready = count >= STORY_MIN_WORDS;

  return (
    <View style={[styles.root, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Text variant="bodySm" color={ready ? 'text' : 'text2'} accessibilityLiveRegion="polite">
        {hint(count)}
      </Text>
      <Button
        label="Bu kelimelerle hikâye"
        icon={Sparkles}
        size="lg"
        fullWidth
        disabled={!ready}
        onPress={onStory}
        accessibilityHint={ready ? 'Seçtiğin kelimelerle hikâye oluşturma ekranını açar' : hint(count)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
