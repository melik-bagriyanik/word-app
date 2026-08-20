import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import type { LucideIcon } from '@/components/ui/Icon';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  icon?: LucideIcon;
  title: string;
  /** Say what to do next, not that something is missing. */
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }: Props) {
  const { c } = useTheme();

  return (
    <View style={styles.root}>
      {Icon ? <Icon color={c.text3} size={32} strokeWidth={1.5} /> : null}
      <Text variant="heading" center>
        {title}
      </Text>
      {description ? (
        <Text variant="bodySm" color="text2" center style={styles.description}>
          {description}
        </Text>
      ) : null}
      {actionLabel ? (
        <View style={styles.action}>
          <Button label={actionLabel} onPress={onAction} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  description: { maxWidth: 300 },
  action: { marginTop: spacing[2] },
});
