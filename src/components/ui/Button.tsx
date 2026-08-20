import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = 'primary' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
}: Props) {
  const { c } = useTheme();
  const inert = disabled || loading;

  const surface: Record<Variant, string> = {
    primary: c.accent,
    secondary: c.surface2,
    ghost: 'transparent',
  };
  const ink: Record<Variant, keyof typeof c> = {
    primary: 'accentInk',
    secondary: 'text',
    ghost: 'accent',
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={inert}
      haptic
      accessibilityRole="button"
      accessibilityState={{ disabled: inert, busy: loading }}
      style={[
        styles.base,
        {
          backgroundColor: surface[variant],
          paddingVertical: size === 'lg' ? spacing[4] : spacing[3],
          paddingHorizontal: size === 'lg' ? spacing[5] : spacing[4],
          borderColor: variant === 'ghost' ? c.line : 'transparent',
          borderWidth: variant === 'ghost' ? StyleSheet.hairlineWidth : 0,
          opacity: inert ? 0.45 : 1,
        },
        fullWidth && styles.fullWidth,
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={c[ink[variant]]} />
        ) : (
          <Text variant="button" color={ink[variant]}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.control, alignItems: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
});
