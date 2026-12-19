import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { STORY_LEVELS } from '@/constants/story';
import { spacing } from '@/theme/tokens';
import type { StoryLevel } from '@/types/story';

const describe: Record<StoryLevel, string> = {
  A2: 'Kısa, basit cümleler ve günlük konular.',
  B1: 'Bağlaçlı cümleler, geçmiş zaman anlatımı.',
  B2: 'Daha uzun cümleler, zengin ve doğal anlatım.',
};

type Props = {
  value: StoryLevel;
  onChange: (level: StoryLevel) => void;
  disabled?: boolean;
};

export function LevelPicker({ value, onChange, disabled = false }: Props) {
  return (
    <View style={[styles.root, disabled && styles.disabled]}>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Hikâye seviyesi">
        {STORY_LEVELS.map((level) => (
          <Chip
            key={level}
            label={level}
            selected={level === value}
            onPress={disabled ? undefined : () => onChange(level)}
          />
        ))}
      </View>
      <Text variant="caption" color="text3">
        {describe[value]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[2] },
  disabled: { opacity: 0.45 },
});
