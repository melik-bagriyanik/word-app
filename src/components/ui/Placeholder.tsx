import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

type Props = {
  title: string;
  /** What this screen is for, in one line. */
  note: string;
  /** Build-order step from the plan that implements it. */
  step: number;
};

/**
 * Temporary screen stub. Every route in the plan exists from step 1 so
 * navigation, deep links and typed routes can be verified before any feature
 * work lands. Each stub names the step that replaces it.
 */
export function Placeholder({ title, note, step }: Props) {
  return (
    <Screen>
      <View style={styles.root}>
        <Text variant="title" center>
          {title}
        </Text>
        <Text variant="bodySm" color="text2" center style={styles.note}>
          {note}
        </Text>
        <Chip label={`Adım ${step}`} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  note: { maxWidth: 300 },
});
