import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChevronLeft } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  title?: string;
  showBack?: boolean;
  /** Right-hand slot: a save button, a filter, an overflow menu. */
  right?: ReactNode;
};

export function ScreenHeader({ title, showBack = true, right }: Props) {
  const { c } = useTheme();
  const router = useRouter();

  return (
    <View style={styles.root}>
      <View style={styles.side}>
        {showBack ? (
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Geri"
            style={styles.back}>
            <ChevronLeft color={c.text} size={26} strokeWidth={1.75} />
          </Pressable>
        ) : null}
      </View>

      {title ? (
        <Text variant="heading" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
      ) : (
        <View style={styles.title} />
      )}

      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[2],
    gap: spacing[2],
  },
  side: { minWidth: 44 },
  right: { alignItems: 'flex-end' },
  back: { width: 44, alignItems: 'flex-start' },
  title: { flex: 1, textAlign: 'center' },
});
