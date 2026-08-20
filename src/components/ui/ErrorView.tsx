import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

type Props = {
  /** Already user-facing and in Turkish — see AppError in src/api/errors.ts. */
  message: string;
  onRetry?: () => void;
};

/**
 * Shown when a screen's data fails to load. Never renders a raw error string
 * or a status code; the cause goes to Sentry, the message goes here.
 */
export function ErrorView({ message, onRetry }: Props) {
  return (
    <View style={styles.root}>
      <Text variant="heading" center>
        Bir şeyler ters gitti
      </Text>
      <Text variant="bodySm" color="text2" center style={styles.message}>
        {message}
      </Text>
      {onRetry ? (
        <View style={styles.action}>
          <Button label="Tekrar dene" onPress={onRetry} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  message: { maxWidth: 300 },
  action: { marginTop: spacing[2] },
});
