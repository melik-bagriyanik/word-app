import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** A hairline. The app's default separator — see the note in theme/shadows.ts. */
export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();

  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: inset }} />;
}
