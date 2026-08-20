import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/useTheme';
import { screenPadding } from '@/theme/tokens';

type Props = PropsWithChildren<{
  /** Full-bleed screens (the deck, the story reader) opt out of horizontal padding. */
  bleed?: boolean;
  /** Screens inside the tab bar don't need bottom inset — the bar already covers it. */
  edges?: 'top' | 'both';
}>;

export function Screen({ children, bleed = false, edges = 'both' }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: c.bg,
          paddingTop: insets.top,
          paddingBottom: edges === 'both' ? insets.bottom : 0,
          paddingHorizontal: bleed ? 0 : screenPadding,
        },
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
