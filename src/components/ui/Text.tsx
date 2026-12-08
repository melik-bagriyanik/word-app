import { Children } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { typography, type TypeVariant } from '@/theme/typography';
import type { ColorToken } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
  center?: boolean;
};

/**
 * Turkish upper-casing: i → İ and ı → I, which `textTransform: 'uppercase'`
 * gets wrong — it upper-cases with English rules and turns "fiil" into
 * "FIIL" and "seviye" into "SEVIYE". The chrome is Turkish, so every
 * upper-case variant (the `label` eyebrows and chips) goes through this.
 * Done by hand rather than with toLocaleUpperCase('tr-TR') so it doesn't
 * depend on the JS engine's locale data.
 */
function toUpperTr(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/**
 * The only way text enters the app. Takes a variant from the type scale and a
 * colour token — never a raw fontSize or hex.
 */
export function Text({
  variant = 'body',
  color = 'text',
  center = false,
  style,
  children,
  ...rest
}: TextProps) {
  const { c } = useTheme();
  const variantStyle: TextStyle = typography[variant];

  // String children are upper-cased here with Turkish rules; the variant's own
  // textTransform stays as a fallback for anything else and is a no-op on
  // text that is already upper case.
  const content =
    variantStyle.textTransform === 'uppercase'
      ? Children.map(children, (child) => (typeof child === 'string' ? toUpperTr(child) : child))
      : children;

  return (
    <RNText
      style={[variantStyle, { color: c[color] }, center && { textAlign: 'center' }, style]}
      {...rest}>
      {content}
    </RNText>
  );
}
