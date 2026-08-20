import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { typography, type TypeVariant } from '@/theme/typography';
import type { ColorToken } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
  center?: boolean;
};

/**
 * The only way text enters the app. Takes a variant from the type scale and a
 * colour token — never a raw fontSize or hex.
 */
export function Text({
  variant = 'body',
  color = 'text',
  center = false,
  style,
  ...rest
}: TextProps) {
  const { c } = useTheme();

  return (
    <RNText
      style={[typography[variant], { color: c[color] }, center && { textAlign: 'center' }, style]}
      {...rest}
    />
  );
}
