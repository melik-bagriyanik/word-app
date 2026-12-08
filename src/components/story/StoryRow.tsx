import { StyleSheet, View } from 'react-native';

import { ChevronRight } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Story } from '@/types/story';

type Props = { story: Story; onPress: () => void };

const dateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });

/** An entry in "Hikâyelerin": title, level, word count, date. */
export function StoryRow({ story, onPress }: Props) {
  const { c } = useTheme();
  const meta = `${story.level} · ${story.wordIds.length} kelime · ${dateFormat.format(story.createdAt)}`;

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
        <Text variant="caption" color="text3">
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
