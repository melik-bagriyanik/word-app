import { useColorScheme } from 'react-native';

import { palette, type ColorScheme, type Colors } from '@/theme/tokens';

/**
 * Resolves the active colour set. When the system scheme is unspecified we fall
 * back to dark rather than light — this is a dark-first product.
 */
export function useTheme(): { c: Colors; scheme: ColorScheme; isDark: boolean } {
  const system = useColorScheme();
  const scheme: ColorScheme = system === 'light' ? 'light' : 'dark';

  return { c: palette[scheme], scheme, isDark: scheme === 'dark' };
}
