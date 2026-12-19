import { StyleSheet, View } from 'react-native';

import { ChevronRight } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { STORY_LENGTHS } from '@/components/story/storyOptions';
import { formatShortDate } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Story } from '@/types/story';

type Props = { story: Story; onPress: () => void };

/** An entry in "Hikâyelerin": title, level, length, word count, date. */
export function StoryRow({ story, onPress }: Props) {
  const { c } = useTheme();
  const length = STORY_LENGTHS.find((l) => l.value === story.length);
  const meta = [
    story.level,
    length?.short,
    `${story.wordIds.length} kelime`,
    formatShortDate(story.createdAt),
    story.source === 'mock' ? 'örnek' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      scaleOnPress={false}
      accessibilityRole="button"
      accessibilityLabel={`${story.title}. ${meta}`}
      style={styles.root}>
      <View style={styles.text}>
        <Text variant="heading" numberOfLines={1}>
          {story.title}
        </Text>
        <Text variant="caption" color="text3" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <ChevronRight color={c.text3} size={20} strokeWidth={1.75} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[3] },
  text: { flex: 1, gap: spacing[1] },
});
