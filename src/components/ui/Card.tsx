import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { shadows } from '@/theme/shadows';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = PropsWithChildren<{
  /** Only the deck's front card is elevated. Lists use the flat variant. */
  elevated?: boolean;
  padded?: boolean;
  style?: ViewStyle;
}>;

export function Card({ children, elevated = false, padded = true, style }: Props) {
  const { c } = useTheme();

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: c.surface,
          borderColor: c.line,
          padding: padded ? spacing[5] : 0,
        },
        elevated ? shadows.card : null,
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
