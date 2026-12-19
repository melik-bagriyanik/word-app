import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

type Props = PropsWithChildren<{
  title: string;
  /** A small icon before the eyebrow, already coloured by the caller. */
  icon?: ReactNode;
}>;

/** One block of the word detail: an eyebrow label, then its content. */
export function DetailSection({ title, icon, children }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.head}>
        {icon}
        <Text variant="label" color="text3" accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[3] },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
});
