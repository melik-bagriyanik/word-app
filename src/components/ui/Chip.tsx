import { StyleSheet } from 'react-native';

import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** CEFR levels and parts of speech use the label variant; categories read as prose. */
  tone?: 'label' | 'prose';
};

/** CEFR level, part of speech, category tags, filter pills. */
export function Chip({ label, selected = false, onPress, tone = 'label' }: Props) {
  const { c } = useTheme();
  const interactive = onPress !== undefined;

  return (
    <Pressable
      onPress={onPress}
      disabled={!interactive}
      scaleOnPress={interactive}
      accessibilityRole={interactive ? 'button' : 'text'}
      accessibilityState={{ selected }}
      style={[
        styles.base,
        {
          backgroundColor: selected ? c.accent : c.surface2,
          borderColor: selected ? c.accent : c.line,
        },
      ]}>
      <Text
        variant={tone === 'label' ? 'label' : 'caption'}
        color={selected ? 'accentInk' : 'text2'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 0,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
});
